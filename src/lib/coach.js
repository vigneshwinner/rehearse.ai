// Post-take analysis. Objective stats are real (matcher-derived). The
// interpretive "coach" layer is RULE-BASED PLACEHOLDER copy until the Claude
// judge ships (PLAN.md Phase 1) — clearly labeled in the UI. It still follows
// the binding note shape: what read → your stated intent → one experiment.
// The coach's notes are never red, never a grade, never a composite score.

import { similarity } from './matcher.js';

export function analyzeTake({ userLines, results, durationMs, intents }) {
  // results: [{ lineIndex, expected, spoken, fed, latencyMs }]
  const sims = results.map((r) => (r.fed ? 0.5 : similarity(r.expected, r.spoken)));
  const offBook = results.length
    ? Math.round((sims.reduce((a, b) => a + b, 0) / results.length) * 100)
    : 0;
  const fedCount = results.filter((r) => r.fed).length;

  const latencies = results.map((r) => r.latencyMs).filter((n) => n != null).sort((a, b) => a - b);
  const p = (q) => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(q * latencies.length))] : null);

  const wordCount = results.reduce((a, r) => a + r.spoken.split(/\s+/).filter(Boolean).length, 0);
  const wpm = durationMs > 0 ? Math.round(wordCount / (durationMs / 60000)) : 0;

  // The win first — always find one true thing that landed (DESIGN.md).
  let win;
  if (fedCount === 0 && offBook >= 90) win = { head: 'Clean run — fully off book, no fed lines.', em: `${offBook}% accuracy` };
  else if (fedCount === 0) win = { head: 'You got through without a single fed line.', em: 'no drops' };
  else if (offBook >= 80) win = { head: 'Strong accuracy on the lines you own.', em: `${offBook}% off book` };
  else win = { head: 'You finished the scene — that is the job.', em: `take complete` };

  // Max 3 notes by default (DESIGN.md binding rule).
  const notes = [];
  const weakest = results
    .map((r, i) => ({ r, sim: sims[i] }))
    .filter((x) => !x.r.fed && x.sim < 0.85)
    .sort((a, b) => a.sim - b.sim)[0];
  if (weakest) {
    notes.push({
      label: `Line ${weakest.r.lineIndex + 1} — paraphrase drift`,
      read: `You said “${trim(weakest.r.spoken)}” where the text is “${trim(weakest.r.expected)}.”`,
      intent: intents?.[weakest.r.lineIndex] ?? intents?.default ?? null,
      try: 'Run this line three times verbatim, then once your way — feel where the writer’s rhythm differs from yours.',
    });
  }
  for (const r of results.filter((r) => r.fed).slice(0, 2)) {
    notes.push({
      label: `Line ${r.lineIndex + 1} — needed a feed`,
      read: 'You dried here and took the line.',
      intent: intents?.[r.lineIndex] ?? intents?.default ?? null,
      try: 'Drill the cue INTO this line: say your partner’s last three words, then yours, five times fast.',
    });
  }
  if (!notes.length) {
    notes.push({
      label: 'Consistency',
      read: 'Nothing to flag on accuracy. The next gain is variation between takes, not correctness.',
      intent: null,
      try: 'Run it again with a different tactic on your first line and compare which opening serves your choice better.',
    });
  }

  return {
    offBook,
    fedCount,
    wpm,
    durationMs,
    latencyP50: p(0.5),
    latencyP95: p(0.95),
    win,
    notes: notes.slice(0, 3),
  };
}

function trim(s, n = 60) {
  return s.length > n ? s.slice(0, n) + '…' : s;
}
