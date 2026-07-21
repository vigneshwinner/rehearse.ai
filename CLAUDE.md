# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Status

Rehearse.ai is an AI acting coach app (script upload → character breakdown, AI line-reading scene partner, voice/video performance feedback). Frontend MVP is scaffolded (Vite + React); the FastAPI + Claude backend exists and is optional (frontend degrades gracefully when it is off).

- [PLAN.md](PLAN.md) is the source of truth: product vision, five feature pillars, architecture, phased build plan, and the /autoplan review report + decision audit trail at the bottom of the file.
- Key design decision to preserve in all future work: **feedback is intention-relative, never absolute** — the app scores against the actor's own stated interpretation, never a single "correct" performance, and never a single-number acting score.
- Planned stack (from PLAN.md, not yet scaffolded): **desktop web app first** (React + WebAudio; mobile deferred until the feedback wedge is proven), FastAPI backend, Postgres/Supabase (reads via RLS, writes via FastAPI), Claude for breakdowns/feedback judging, ElevenLabs TTS (cached per line, stock voices only), streaming ASR (vendor is a Phase 0 exit criterion), MediaPipe later for face/pose.

## Design System

Always read [DESIGN.md](DESIGN.md) before making any visual or UI decision. All font choices, colors,
spacing, motion, and aesthetic direction are defined there. Do not deviate without explicit user
approval. In QA and review, flag any code that doesn't match it.

Three rules from it that are easy to violate by accident:
- The **Marquee register** (big display type) fires only at five named moments. Never inside the
  workspace, never on a data screen, never twice on one screen.
- **Brass is the only accent** and it means live/listening/yours/actionable. Recording is brass, not red.
- **The coach's notes are never red**, never a letter grade, never a single composite score. Red is
  for system failure only.

## Working in this repo

- **Frontend** (Vite + React): `npm run dev` — dev server · `npm test` — parser/matcher checks (`test/run.js`) · `npm run build` — production build.
- **Backend** (optional; FastAPI + Claude): see [backend/README.md](backend/README.md). `cd backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000`, with `ANTHROPIC_API_KEY` set. Frontend finds it at `VITE_API_URL` (default `http://localhost:8000`); with no key, `/health` reports `llm:false` and the UI falls back to its offline placeholders.
- Key modules: [src/lib/matcher.js](src/lib/matcher.js) (text-progress cue firing — silence is fallback only),
  [src/lib/fountain.js](src/lib/fountain.js) (sides parser + `renameCharacter` parse-fix), [src/lib/pdf.js](src/lib/pdf.js)
  (PDF sides extraction, lazy-loaded), [src/views/CueMode.jsx](src/views/CueMode.jsx) (cue loop state machine, half-duplex guard),
  [src/lib/store.js](src/lib/store.js) (versioned localStorage take history), [src/lib/api.js](src/lib/api.js) (backend client, graceful degradation).
- Speech is the browser stack (speechSynthesis + webkitSpeechRecognition) — zero API keys. Character breakdown and feedback judging call the backend when it is up.
- **The LLM path is untrusted-input hardened**: uploaded scripts/transcripts are fenced as data, output is schema-constrained, judge line-refs are validated, and a tone filter enforces the coach voice. When touching [backend/main.py](backend/main.py) or LLM prompts, keep all four. Use `claude-opus-4-8`.
- Scripts users upload are copyrighted and private: never log script content, never use it for anything beyond the user's own session, and design hard-delete paths from the start.
