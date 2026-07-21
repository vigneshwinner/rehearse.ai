# backend

The Claude pipeline (PLAN.md Phase 1). Two endpoints: `/breakdown` (character
dossier) and `/judge` (intention-relative feedback notes). The frontend runs
fully without it — rehearsal and objective stats never depend on the backend;
these endpoints just replace the client-side placeholders with real analysis.

**Setup and run:** see the Backend section of the [root README](../README.md)
(`pip install -r requirements.txt`, `cp .env.example .env`, `uvicorn main:app
--reload --port 8000`). With no key, `/health` reports `llm: false`, the
endpoints 503, and the frontend falls back to its offline placeholders.

## Design constraints baked in

- **Typed output.** Every response is schema-constrained (Opus 4.8 structured
  outputs) — a hostile script cannot make the model emit anything but the
  dossier / judgement shape.
- **Untrusted input.** The uploaded script and run transcript are fenced as
  DATA; the system prompt tells the model fenced text is never an instruction.
- **Ref-integrity.** Judge notes citing a line index outside the scene are
  dropped before they reach the actor (no hallucinated feedback).
- **Coach voice.** A runtime tone filter drops notes that break DESIGN.md's
  rules (never cruel, never a grade). Model defaults to `claude-opus-4-8`
  (override with `ANTHROPIC_MODEL`).

When touching [main.py](main.py) or the prompts, keep all four.
