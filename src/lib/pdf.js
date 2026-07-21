// PDF sides -> plain text, in the browser (PLAN.md: desktop-web MVP, PDF is the
// #1 persona's real format — watermarked audition sides). We reconstruct lines
// from glyph positions so the Fountain parser sees character cues on their own
// lines, and drop rotated glyphs (the usual diagonal actor-name watermark).
//
// ponytail: position-based line reconstruction + rotation watermark filter is a
// heuristic. Real sides vary; the parse-fix UI (Home) is the escape hatch when
// it guesses wrong. LLM-assisted extraction is the Phase-1 upgrade path.

import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export async function pdfToText(arrayBuffer) {
  const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const out = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { items } = await page.getTextContent();

    // Bucket glyph runs into lines by their baseline Y (transform[5]).
    const lines = new Map();
    for (const it of items) {
      const [a, b, c, d, x, y] = it.transform;
      // Watermarks are set at an angle — skip anything meaningfully rotated.
      if (Math.abs(b) > 0.5 || Math.abs(c) > 0.5) continue;
      if (!it.str.trim()) continue;
      const key = Math.round(y);
      let line = lines.get(key);
      if (!line) lines.set(key, (line = []));
      line.push({ x, str: it.str });
    }

    // Top-to-bottom, then left-to-right within each line.
    const ys = [...lines.keys()].sort((m, n) => n - m);
    for (const y of ys) {
      const text = lines
        .get(y)
        .sort((m, n) => m.x - n.x)
        .map((s) => s.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) out.push(text);
    }
    out.push(''); // page break -> blank line
  }
  return out.join('\n');
}
