export interface PdfOcrProgress {
  page: number;
  totalPages: number;
  stage: string;
  progress: number;
}
export interface PdfOcrResult { text: string; confidence: number; }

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

interface TesseractWorker {
  recognize(image: HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>;
  terminate(): Promise<void>;
}
interface TesseractModule {
  createWorker(languages: string, oem: number, options: {
    workerPath: string; corePath: string; langPath: string;
    logger: (event: { status?: string; progress?: number }) => void;
  }): Promise<TesseractWorker>;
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
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const result = await worker.recognize(canvas);
      texts.push(result.data.text.trim());
      confidences.push(result.data.confidence);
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
  };
}
