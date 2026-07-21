# backend

The Claude pipeline (PLAN.md Phase 1). Two endpoints: `/breakdown` (character
dossier) and `/judge` (intention-relative feedback notes). The frontend runs
fully without it — rehearsal and objective stats never depend on the backend;
these endpoints just replace the client-side placeholders with real analysis.

## Run

```bash
cd backend
python -m venv .venv && . .venv/Scripts/activate   # .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
export ANTHROPIC_API_KEY=sk-ant-...                # or: ant auth login
uvicorn main:app --reload --port 8000
```

Check it: `curl localhost:8000/health` → `{"ok": true, "llm": true}`.
`"llm": false` means no key is configured — the endpoints will 503 and the
frontend silently falls back to its offline placeholders.

Point the frontend at a non-default URL with `VITE_API_URL` (defaults to
`http://localhost:8000`).

## Design constraints baked in

- **Typed output.** Every response is schema-constrained (Opus 4.8 structured
  outputs) — a hostile script cannot make the model emit anything but the
  dossier / judgement shape.
- **Untrusted input.** The uploaded script and run transcript are fenced as
  DATA; the system prompt tells the model fenced text is never an instruction.
- **Ref-integrity.** Judge notes citing a line index outside the scene are
  dropped before they reach the actor (no hallucinated feedback).
- **Coach voice.** A runtime tone filter drops notes that break DESIGN.md's
  rules (never cruel, never a grade). Model: `claude-opus-4-8`.
