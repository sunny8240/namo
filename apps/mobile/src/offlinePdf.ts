// Bounded reader for simple, single-page Latin text exports. Use PDF.js on the server for complex documents.
import { unzlibSync, strFromU8 } from "fflate";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { parseLines, type Cell } from "@nemo/shared/parse";
function decode85(s: string) {
  const bytes: number[] = [];
  let group: number[] = [];
  function emit(count: number) {
    while (group.length < 5) group.push(84);
    const value = group.reduce((a, b) => a * 85 + b, 0);
    for (let i = 0; i < count; i++) bytes.push((value >>> (24 - i * 8)) & 255);
    group = [];
  }
  for (const c of s.replace(/\s/g, "")) {
    if (c === "~") break;
    if (c === "z" && !group.length) {
      bytes.push(0, 0, 0, 0);
      continue;
    }
    const digit = c.charCodeAt(0) - 33;
    if (digit < 0 || digit > 84) throw Error("Invalid compressed text.");
    group.push(digit);
    if (group.length === 5) emit(4);
  }
  if (group.length) emit(group.length - 1);
  return new Uint8Array(bytes);
}
export function localPdf(bytes: Uint8Array) {
  const error =
    "Offline mode reads simple text statements like the included PDF. Use the connected service for other layouts.";
  if (bytes.length > 524288) throw Error(error);
  const pdf = strFromU8(bytes, true);
  if (!pdf.startsWith("%PDF-") || pdf.includes("/Encrypt")) throw Error(error);
  const lines: Cell[][] = [];
  let n = 0;
  for (const m of pdf.matchAll(/\bstream\r?\n([\s\S]*?)endstream/g)) {
    if (++n > 12) throw Error(error);
    const a = pdf.slice(0, m.index),
      meta = a.slice(a.lastIndexOf("<<"));
    if (meta.includes("/Image")) continue;
    let text = m[1];
    try {
      if (meta.includes("/FlateDecode")) {
        const raw = meta.includes("/ASCII85Decode")
          ? decode85(text)
          : Uint8Array.from(text, (c) => c.charCodeAt(0));
        const content = unzlibSync(raw, { out: new Uint8Array(1024 * 1024) });
        if (content.length >= 1024 * 1024) throw Error(error);
        text = strFromU8(content, true);
      }
    } catch {
      throw Error(error);
    }
    const map = new Map<number, Cell[]>();
    for (const [, left, top, t] of text.matchAll(
      /([\d.]+)\s+([\d.]+)\s+Tm\s*\(([^()]{1,180})\)\s*Tj/g,
    )) {
      const x = Number(left),
        y = Number(top);
      if (!map.has(y)) map.set(y, []);
      map.get(y)!.push({ x, y, t: t.trim() });
    }
    lines.push(
      ...[...map]
        .sort(([a], [b]) => b - a)
        .map(([, r]) => r.sort((a, b) => a.x - b.x)),
    );
  }
  const results = parseLines(lines);
  if (!results.rows.length) throw Error(error);
  return {
    ...results,
    preview: "text",
    hash: bytesToHex(sha256(bytes)),
    text: lines
      .slice(0, 16)
      .map((line) => line.map((c) => c.t).join("   "))
      .join("\n"),
  };
}
