export async function extractTextFromPdf(file: File): Promise<string> {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error("Only PDF answer-key files are supported.");
  if (file.size === 0 || file.size > 20 * 1024 * 1024) throw new Error("PDF must be non-empty and no larger than 20 MB.");
  // Load PDF.js only when the student selects a key; keep it out of the initial app bundle.
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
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
  return pages.join("\n\n");
}
