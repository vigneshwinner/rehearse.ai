// Backend client. Everything degrades gracefully: any failure returns null and
// the caller keeps its offline behaviour (rule-based dossier/notes). Rehearsal
// never calls this — only the breakdown and feedback layers do.

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

let _up = null; // cached health, re-checked lazily
export async function backendUp() {
  if (_up !== null) return _up;
  try {
    const r = await fetch(`${BASE}/health`, { signal: AbortSignal.timeout(1500) });
    const j = await r.json();
    _up = !!j.llm; // "reachable but no key" counts as down — we can't analyze
  } catch {
    _up = false;
  }
  return _up;
}

async function post(path, body) {
  try {
    const r = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null; // caller falls back
  }
}

// { objective, obstacle, stakes, relationships[], intents[], prep } | null
export function fetchBreakdown(character, scene) {
  return post('/breakdown', { character, scene });
}

// { win:{head,em}, notes:[{lineIndex,label,read,tryThis}] } | null
export function fetchJudgement(payload) {
  return post('/judge', payload);
}
