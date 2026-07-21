// Demo sides — original material (never ship copyrighted scripts in the repo).
// Lets a first-time user try cue mode in one click with zero setup.

export const DEMO_NAME = 'Ep 104 — Interrogation (demo)';

export const DEMO_TEXT = `INT. PRECINCT - INTERVIEW ROOM - NIGHT

A metal table. Two chairs. MARA (30s) sits with her hands flat on the table. HOLLOWAY (50s) circles.

HOLLOWAY
We can do this the long way. I've got all night and you've got a lawyer who isn't coming.

MARA
(not looking up)
Then sit down. You're making the room small.

HOLLOWAY
Your sister said you'd say something like that.

MARA
You keep saying we. There is no we. There's you, and there's the part of me that used to believe you.

HOLLOWAY
That part still signs statements.

MARA
Bring me the form. I'll show you exactly what that part of me is worth.`;

// Placeholder dossier — replaced by the Claude breakdown pipeline (PLAN.md Phase 1).
export const DEMO_DOSSIER = {
  MARA: {
    objective: "To make him say her sister's name first.",
    obstacle: "She already knows the answer and can't show it.",
    intents: [
      "She's testing whether he'll fight for her.",
      "She's begging him to stay, under armor.",
      "She's already gone — this is an exit interview.",
    ],
  },
  HOLLOWAY: {
    objective: 'To get a signature before the lawyer calls back.',
    obstacle: 'He needs her to believe he holds cards he does not hold.',
    intents: [
      "He's running out of time and hiding it.",
      'He respects her too much to lie well.',
    ],
  },
};
