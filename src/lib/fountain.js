// Screenplay parser: Fountain-ish / plain sides text → structured scene.
// Heuristic, not spec-complete Fountain — good enough for typed/pasted sides.
// PDF ingestion (LLM-assisted, per PLAN.md) plugs in ahead of this later.

const SCENE_RE = /^(INT|EXT|EST|INT\.\/EXT|I\/E)[\s./]/i;
// Character cue: uppercase line, short, optional (V.O.)/(O.S.)/(CONT'D) extension.
const CHAR_RE = /^([A-Z][A-Z0-9 .'\-]{0,30}?)(\s*\((?:V\.O\.|O\.S\.|CONT'D|O\.C\.)\))?$/;
const PAREN_RE = /^\(.*\)$/;

// "JOHN (V.O.)" and "JOHN" are the same role — alias normalization (eng review C4).
export function normalizeName(raw) {
  return raw.replace(/\s*\((?:V\.O\.|O\.S\.|CONT'D|O\.C\.)\)\s*$/i, '').trim();
}

/**
 * Parse sides text into items:
 *  { type: 'scene',    text }
 *  { type: 'action',   text }
 *  { type: 'dialogue', character, paren?, text }
 * Returns { items, characters } — characters ordered by line count desc.
 */
export function parseScript(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const items = [];
  const counts = new Map();

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }

    if (SCENE_RE.test(line)) {
      items.push({ type: 'scene', text: line.toUpperCase() });
      i++;
      continue;
    }

    const charMatch = line.match(CHAR_RE);
    // A cue must be followed by something speakable; lone uppercase words in
    // action ("BANG") won't have a dialogue continuation.
    if (charMatch && line === line.toUpperCase() && lines[i + 1]?.trim()) {
      const character = normalizeName(charMatch[1]);
      let j = i + 1;
      let paren;
      if (PAREN_RE.test(lines[j]?.trim() || '')) {
        paren = lines[j].trim();
        j++;
      }
      const dlg = [];
      while (j < lines.length) {
        const t = lines[j].trim();
        if (!t) break;
        if (SCENE_RE.test(t)) break;
        if (t.match(CHAR_RE) && t === t.toUpperCase() && lines[j + 1]?.trim()) break;
        dlg.push(t);
        j++;
      }
      if (dlg.length) {
        items.push({ type: 'dialogue', character, paren, text: dlg.join(' ') });
        counts.set(character, (counts.get(character) || 0) + 1);
        i = j;
        continue;
      }
    }

    items.push({ type: 'action', text: line });
    i++;
  }

  return { items, characters: recount(items) };
}

// Reconstruct readable scene text from parsed items — the breakdown prompt's
// input. Screenplay-ish so the model reads it as sides, not a blob.
export function sceneText(items) {
  return items
    .map((it) => {
      if (it.type === 'scene') return `\n${it.text}\n`;
      if (it.type === 'action') return it.text;
      return `${it.character}${it.paren ? ` ${it.paren}` : ''}\n${it.text}`;
    })
    .join('\n');
}

// Character list ordered by line count, recomputed from items. Shared by the
// parser and the parse-fix merge below so they can never drift.
export function recount(items) {
  const counts = new Map();
  for (const it of items) {
    if (it.type === 'dialogue') counts.set(it.character, (counts.get(it.character) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, lineCount]) => ({ name, lineCount }));
}

// Merge one detected character into another — the parse-fix escape hatch for
// alias splits (JOHN vs JOHN (V.O.)) and OCR/watermark misreads (eng review C4).
export function renameCharacter(items, from, to) {
  const next = items.map((it) =>
    it.type === 'dialogue' && it.character === from ? { ...it, character: to } : it
  );
  return { items: next, characters: recount(next) };
}
