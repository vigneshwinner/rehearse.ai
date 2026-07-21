# rehearse.ai

An AI acting coach. Upload your audition sides, get a character breakdown,
rehearse out loud against an AI scene partner in an audio-first cue mode, and
get feedback measured against the interpretation *you* chose — never a single
"correct" performance, never a one-number acting score.

Desktop web first (mobile later). The frontend runs entirely on its own; the
Claude backend is optional and only powers the character breakdown and the
coach's feedback.

## Quickstart

### Frontend

```bash
npm install
npm run dev          # http://localhost:5199
```

That's the whole app: upload sides (PDF / .txt / .fountain) or try the demo
scene, pick your character, and run lines. Speech is the browser stack
(`speechSynthesis` + `webkitSpeechRecognition`) — no keys required. Rehearsal
and objective stats (off-book %, pace, cue latency) never need the backend.

Use **Chrome or Edge** — speech recognition isn't available in Firefox/Safari.

### Backend (optional — real breakdowns + coach feedback)

```bash
cd backend
python -m venv .venv && . .venv/Scripts/activate   # .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
cp .env.example .env          # then paste your ANTHROPIC_API_KEY into .env
uvicorn main:app --reload --port 8000
```

Check it: `curl localhost:8000/health` → `{"ok": true, "llm": true}`. With no
key it reports `llm: false`, the endpoints return 503, and the app silently
falls back to rule-based placeholders. The frontend finds the backend at
`VITE_API_URL` (default `http://localhost:8000`).

See [backend/README.md](backend/README.md) for the design constraints baked into
the LLM path (typed output, untrusted-input fencing, line-ref validation, coach
tone filter).

## Scripts

- `npm run dev` — dev server (port pinned to 5199)
- `npm test` — parser + matcher checks (`test/run.js`)
- `npm run build` — production build

## How it fits together

```
Browser (React + WebAudio)                         Backend (optional)
  Home        upload / parse / parse-fix
  Workspace   dossier + interpretation picker  ──▶  POST /breakdown  (Claude)
  CueMode     audio-first cue loop (VAD fallback,
              text-progress firing, half-duplex)
  Feedback    win-first, ≤3 notes              ──▶  POST /judge      (Claude)
  store.js    versioned localStorage take history
```

Key modules: [src/lib/matcher.js](src/lib/matcher.js) (cue firing),
[src/lib/fountain.js](src/lib/fountain.js) (sides parser + parse-fix),
[src/lib/pdf.js](src/lib/pdf.js) (PDF extraction, lazy-loaded),
[src/views/CueMode.jsx](src/views/CueMode.jsx) (the rehearsal loop),
[src/lib/api.js](src/lib/api.js) (backend client, graceful degradation),
[backend/main.py](backend/main.py) (the Claude pipeline).

## Design & product docs

The design system (Green Room + Marquee) and the product/engineering plan live
in `DESIGN.md` and `PLAN.md` — kept local, not committed. Read `DESIGN.md`
before any visual change; the short version: dark warm charcoal + one brass
accent, feedback reads as a coach's notes (never a scoreboard, never red).

## Privacy

Uploaded scripts are copyrighted and private. They stay in your browser for
parsing and rehearsal; character breakdown and feedback send the scene to the
analysis service only when the backend is enabled, and are never used for
training. Hard-delete paths are a first-class design goal.
