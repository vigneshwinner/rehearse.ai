// Cue matcher — text-progress-based cue firing (eng review C2, binding).
// Tracks how far the spoken transcript has progressed through the expected
// line; fires pre-emptively when the final words match. VAD/silence is the
// FALLBACK, never the primary signal — dramatic pauses are not end-of-line.

const STOP = new Set(['a', 'an', 'the', 'uh', 'um']);

export function tokenize(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
}

// Word-level similarity for off-book scoring: 1 - editDistance/maxLen.
export function similarity(expected, spoken) {
  const a = tokenize(expected);
  const b = tokenize(spoken);
  if (!a.length && !b.length) return 1;
  if (!a.length || !b.length) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array(b.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return 1 - dp[a.length][b.length] / Math.max(a.length, b.length);
}

/**
 * Progress of `spoken` through `expected` [0..1], tolerant of paraphrase:
 * fraction of expected tokens matched in order (subsequence match).
 */
export function progress(expected, spoken) {
  const exp = tokenize(expected);
  const spk = tokenize(spoken);
  if (!exp.length) return 1;
  let ei = 0;
  for (const w of spk) {
    if (ei < exp.length && (w === exp[ei] || closeWord(w, exp[ei]))) ei++;
    else if (ei + 1 < exp.length && (w === exp[ei + 1] || closeWord(w, exp[ei + 1]))) ei += 2; // skipped a word
  }
  return ei / exp.length;
}

function closeWord(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 2) return false;
  // cheap prefix tolerance for ASR endings: "saying"/"say"
  const n = Math.min(a.length, b.length);
  if (n >= 4 && a.slice(0, 4) === b.slice(0, 4)) return true;
  return false;
}

/**
 * Should the cue fire? Text-progress primary signal.
 * strict: verbatim-ish (theatre) — fire ≥0.9 progress.
 * loose:  paraphrase ok (film)   — fire ≥0.72 progress AND last expected
 *         content word seen, so we don't fire mid-thought.
 */
export function shouldFire(expected, spoken, { strictness = 'loose' } = {}) {
  const p = progress(expected, spoken);
  // strict: progress alone is paraphrase-tolerant by design, so verbatim mode
  // also requires word-level similarity — paraphrase holds, verbatim fires.
  if (strictness === 'strict') return p >= 0.9 && similarity(expected, spoken) >= 0.85;
  if (p >= 0.9) return true;
  if (p < 0.72) return false;
  const exp = tokenize(expected);
  const spk = tokenize(spoken);
  const tail = exp.slice(-2);
  return tail.some((t) => spk.slice(-3).some((w) => closeWord(w, t)));
}

/**
 * Relaxed rule for FINAL ASR results (the recognizer says the speaker stopped).
 * Once they've stopped talking, "most of the line landed" is enough — waiting
 * for tail words here is what makes the partner feel deaf.
 */
export function shouldFireFinal(expected, spoken, { strictness = 'loose' } = {}) {
  const p = progress(expected, spoken);
  if (strictness === 'strict') return p >= 0.8 && similarity(expected, spoken) >= 0.75;
  return p >= 0.65;
}

export function firstWords(text, n = 4) {
  return text.split(/\s+/).slice(0, n).join(' ');
}
