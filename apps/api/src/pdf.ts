import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";
import { createHash } from "node:crypto";
import { parseLines, type Cell } from "@nemo/shared/parse";
export async function extract(buf: Buffer) {
  if (buf.subarray(0, 5).toString() !== "%PDF-")
    throw Error("Choose a PDF file.");
  const doc = await getDocument({
    data: new Uint8Array(buf),
    isEvalSupported: false,
    useSystemFonts: true,
    maxImageSize: 8000000,
  }).promise;
  try {
    if (doc.numPages > 15) throw Error("Use at most 15 pages.");
    const lines: Cell[][] = [];
    let preview = "";
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      if (i === 1) {
        const size = p.getViewport({ scale: 1 }),
          viewport = p.getViewport({
            scale: 1000 / Math.max(size.width, size.height),
          });
        const canvas = createCanvas(
          Math.ceil(viewport.width),
          Math.ceil(viewport.height),
        );
        await p.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          viewport,
        }).promise;
        preview = canvas.toDataURL("image/png");
      }
      const map = new Map<number, Cell[]>();
      for (const item of (await p.getTextContent()).items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const x = item.transform[4],
          y = Math.round(item.transform[5]);
        if (!map.has(y)) map.set(y, []);
        map.get(y)!.push({ x, y, t: item.str.trim() });
      }
      lines.push(
        ...Array.from(map.entries())
          .sort(([a], [b]) => b - a)
          .map(([, r]) => r.sort((a, b) => a.x - b.x)),
      );
    }
    const result = parseLines(lines);
    if (!result.rows.length) throw Error("No readable rows");
    return {
      ...result,
      preview,
      hash: createHash("sha256").update(buf).digest("hex"),
    };
  } finally {
    await doc.destroy();
  }
}
