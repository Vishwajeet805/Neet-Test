export interface PdfOcrProgress {
  page: number;
  totalPages: number;
  stage: string;
  progress: number;
}
export interface PdfOcrResult { text: string; confidence: number; reportText?: string; }

const MAX_PDF_SIZE = 20 * 1024 * 1024;
const MAX_OCR_PAGES = 8;

function validatePdf(file: File) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error("Only PDF result files are supported.");
  if (file.size === 0 || file.size > MAX_PDF_SIZE) throw new Error("PDF must be non-empty and no larger than 20 MB.");
}

async function loadPdf(file: File) {
  validatePdf(file);
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  return pdf;
}

export async function extractTextFromPdf(file: File): Promise<string> {
  const pdf = await loadPdf(file);
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lineMap = new Map<number, string[]>();
    for (const item of content.items) {
      if (!("str" in item) || !("transform" in item)) continue;
      const y = Math.round(item.transform[5]);
      lineMap.set(y, [...(lineMap.get(y) ?? []), item.str]);
    }
    pages.push([...lineMap.entries()].sort(([a], [b]) => b - a).map(([, parts]) => parts.join(" ")).join("\n"));
  }
  await pdf.destroy();
  return pages.join("\n\n");
}

interface OcrWord { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
interface OcrData { text: string; confidence: number; words?: OcrWord[] }
interface TesseractWorker {
  recognize(image: HTMLCanvasElement): Promise<{ data: OcrData }>;
  terminate(): Promise<void>;
}
interface TesseractModule {
  createWorker(languages: string, oem: number, options: {
    workerPath: string; corePath: string; langPath: string;
    logger: (event: { status?: string; progress?: number }) => void;
  }): Promise<TesseractWorker>;
}

function cropPage(source: HTMLCanvasElement, x: number, y: number, width: number, height: number) {
  const crop = document.createElement("canvas");
  crop.width = Math.round(source.width * width); crop.height = Math.round(source.height * height);
  const context = crop.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the report layout for OCR.");
  context.drawImage(source, Math.round(source.width*x), Math.round(source.height*y), crop.width, crop.height, 0, 0, crop.width, crop.height);
  return crop;
}
function numericWord(word: OcrWord) { return /^-?\d+(?:[.,]\d+)?%?$/.test(word.text.trim()); }
function valueBelow(words: OcrWord[], label: RegExp, percent = false): string | null {
  const anchor = words.find(word => label.test(word.text.trim()));
  if (!anchor) return null;
  const center = (anchor.bbox.x0 + anchor.bbox.x1) / 2;
  const candidates = words.filter(word => {
    const dy = word.bbox.y0 - anchor.bbox.y0;
    const x = (word.bbox.x0 + word.bbox.x1) / 2;
    return dy >= 12 && dy <= 150 && Math.abs(x-center) <= 180 &&
      (percent ? /^\d+(?:[.,]\d+)?%$/.test(word.text.trim()) : numericWord(word));
  }).sort((a,b) => Math.abs((a.bbox.y0-anchor.bbox.y0)-55)-Math.abs((b.bbox.y0-anchor.bbox.y0)-55));
  return candidates[0]?.text.replace(",", ".") ?? null;
}
function parseReportSummary(words: OcrWord[]) {
  const correct=valueBelow(words,/^CORRECT$/i), detectedWrong=valueBelow(words,/^WRONG$/i), skipped=valueBelow(words,/^SKIPPED$/i);
  const total=valueBelow(words,/^TOTAL$/i);
  // Some scans lose the red WRONG-card digits. Recover only when the report's
  // explicit total, correct and skipped values make the remaining count exact.
  const derivedWrong = !detectedWrong && total && correct && skipped
    ? String(Number(total) - Number(correct) - Number(skipped))
    : null;
  const wrong = detectedWrong ?? (derivedWrong !== null && Number.isInteger(Number(derivedWrong)) && Number(derivedWrong) >= 0 ? derivedWrong : null);
  const accuracy=valueBelow(words,/^ACCURACY$/i,true);
  const marksAnchor=words.filter(word => /^MARKS$/i.test(word.text.trim())).sort((a,b)=>b.bbox.x0-a.bbox.x0)[0];
  let scoreParts:string[]=[];
  if(marksAnchor) {
    const y=marksAnchor.bbox.y0, center=(marksAnchor.bbox.x0+marksAnchor.bbox.x1)/2;
    scoreParts=words.filter(word=>{const dy=word.bbox.y0-y,dx=(word.bbox.x0+word.bbox.x1)/2-center;return dy>=12&&dy<=130&&Math.abs(dx)<=190&&numericWord(word);})
      .sort((a,b)=>a.bbox.x0-b.bbox.x0).map(word=>word.text.replace(",","."));
  }
  const score=scoreParts.find(value=>/^-?\d+(?:\.\d+)?$/.test(value))??null;
  const maxMarks=scoreParts.length>1?scoreParts[scoreParts.length-1]:null;
  if(!correct||!wrong||!skipped||!score||!maxMarks)return null;
  return {correct,wrong,skipped,score,maxMarks,accuracy:accuracy??""};
}
function parseSubjectCard(words:OcrWord[],name:string,range:string) {
  const valueRightOf=(label:RegExp)=>{
    const anchor=words.find(word=>label.test(word.text.trim())); if(!anchor)return null;
    const y=(anchor.bbox.y0+anchor.bbox.y1)/2;
    // Values in these cards are right-aligned near the far card edge, not
    // directly beside their labels. Restrict by row and direction, not a
    // fixed horizontal pixel distance that varies with PDF render scale.
    const candidates=words.filter(word=>word.bbox.x0>anchor.bbox.x1+12&&Math.abs((word.bbox.y0+word.bbox.y1)/2-y)<=28&&numericWord(word)).sort((a,b)=>a.bbox.x0-b.bbox.x0);
    return candidates[0]?.text.replace(",",".")??null;
  };
  let correct=valueRightOf(/^Correct$/i),wrong=valueRightOf(/^Wrong$/i),skipped=valueRightOf(/^Skipped$/i);
  if(skipped===null&&correct!==null&&wrong!==null)skipped=String(Math.max(0,45-Number(correct)-Number(wrong)));
  if(correct===null&&wrong===null&&skipped!==null&&Number(skipped)===45){correct="0";wrong="0";}
  if(correct===null||wrong===null||skipped===null)return null;
  const c=Number(correct),w=Number(wrong),s=Number(skipped);
  if([c,w,s].some(value=>!Number.isInteger(value)||value<0)||c+w+s!==45)return null;
  return name+" ("+range+") Correct "+c+" Wrong "+w+" Skipped "+s+" Marks "+(4*c-w)+" / 180";
}
async function extractReportLayout(worker:TesseractWorker,pageCanvas:HTMLCanvasElement,firstPageText:string) {
  if(!/Subject[- ]wise Analysis/i.test(firstPageText))return undefined;
  const summaryCanvas=cropPage(pageCanvas,0.07,0.07,0.87,0.25);
  const summary=await worker.recognize(summaryCanvas),values=parseReportSummary(summary.data.words??[]);
  summaryCanvas.width=0;summaryCanvas.height=0;if(!values)return undefined;
  const cards=[{name:"Physics",range:"Q1-45",x:0.08,y:0.34},{name:"Chemistry",range:"Q46-90",x:0.51,y:0.34},{name:"Botany",range:"Q91-135",x:0.08,y:0.56},{name:"Zoology",range:"Q136-180",x:0.51,y:0.56}];
  const rows:string[]=[];
  for(const card of cards){const crop=cropPage(pageCanvas,card.x,card.y,0.42,0.23);const result=await worker.recognize(crop);const row=parseSubjectCard(result.data.words??[],card.name,card.range);if(row)rows.push(row);crop.width=0;crop.height=0;}
  const date=firstPageText.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b/)?.[0];
  return [date?"Date & Time: "+date:"","Correct: "+values.correct,"Wrong: "+values.wrong,"Skipped: "+values.skipped,
    "Marks Obtained: "+values.score+" / "+values.maxMarks,"Accuracy: "+values.accuracy,"Maximum Marks: "+values.maxMarks,...rows].filter(Boolean).join("\n");
}
/** Render and recognize scanned pages locally; only OCR engine assets are fetched from pinned CDNs. */
export async function extractTextFromPdfWithOcr(
  file: File,
  onProgress?: (progress: PdfOcrProgress) => void,
): Promise<PdfOcrResult> {
  const pdf = await loadPdf(file);
  if (pdf.numPages > MAX_OCR_PAGES) {
    await pdf.destroy();
    throw new Error(`This scanned PDF has ${pdf.numPages} pages. OCR currently supports up to ${MAX_OCR_PAGES} pages per import; split it into smaller PDFs and retry.`);
  }

  const moduleUrl = "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/+esm";
  let worker: TesseractWorker | null = null;
  const texts: string[] = [];
  const confidences: number[] = [];
  let activePage = 1;
  let reportText: string | undefined;
  try {
    onProgress?.({ page: 1, totalPages: pdf.numPages, stage: "Loading OCR engine", progress: 0 });
    const tesseract = await import(/* @vite-ignore */ moduleUrl) as TesseractModule;
    worker = await tesseract.createWorker("eng", 1, {
      workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",
      langPath: "https://tessdata.projectnaptha.com/4.0.0",
      logger: event => onProgress?.({
        page: activePage, totalPages: pdf.numPages,
        stage: event.status ?? "Recognizing text",
        progress: Math.max(0, Math.min(1, event.progress ?? 0)),
      }),
    });

    for (activePage = 1; activePage <= pdf.numPages; activePage += 1) {
      onProgress?.({ page: activePage, totalPages: pdf.numPages, stage: "Rendering page", progress: 0 });
      const page = await pdf.getPage(activePage);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare a canvas for PDF OCR.");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const result = await worker.recognize(canvas);
      texts.push(result.data.text.trim());
      confidences.push(result.data.confidence);
      if (activePage === 1) reportText = await extractReportLayout(worker, canvas, result.data.text);
      canvas.width = 0;
      canvas.height = 0;
      onProgress?.({ page: activePage, totalPages: pdf.numPages, stage: "Page complete", progress: 1 });
    }
  } catch (error) {
    if (error instanceof Error && /fetch|network|import|load/i.test(error.message)) {
      throw new Error("Could not load the browser OCR engine. Check your internet connection and retry; your PDF has not been uploaded.");
    }
    throw error;
  } finally {
    if (worker) await worker.terminate();
    await pdf.destroy();
  }

  const text = texts.filter(Boolean).join("\n\n");
  if (!text.trim()) throw new Error("OCR could not recognize readable text in this PDF. Try a clearer scan or enter the result manually.");
  return {
    text,
    confidence: confidences.length ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length : 0,
    reportText,
  };
}
