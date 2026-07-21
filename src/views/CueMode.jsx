import React, { useEffect, useRef, useState } from 'react';
import { pickVoices, speak, stopSpeaking, createRecognizer, asrSupported } from '../lib/speech.js';
import { createLevelMeter, earcon } from '../lib/audio.js';
import { shouldFire, shouldFireFinal, firstWords } from '../lib/matcher.js';
import { analyzeTake } from '../lib/coach.js';
import { addTake } from '../lib/store.js';

// Cue loop state machine. Binding rules from PLAN.md/DESIGN.md:
// - Text-progress cue firing; silence (patience) is the FALLBACK only.
// - Half-duplex guard: mic ignored while TTS speaks + 350ms tail
//   (registry: "AI voice self-triggers cue" rescue).
// - Scene state is client-authoritative; four things on screen, never more.
// - State changes carry three channels: screen, dot, earcon — never color alone.

const PATIENCE_MS = { loose: 7000, strict: 9000 };
const TAIL_MS = 350;

export default function CueMode({ project, nav }) {
  const [phase, setPhase] = useState('idle'); // idle|speaking|listening|done|error
  const [cueLine, setCueLine] = useState(null);   // the partner line on screen
  const [yourHint, setYourHint] = useState(null); // first words of your line
  const [beatN, setBeatN] = useState(0);
  const [heard, setHeard] = useState('');
  const [err, setErr] = useState(null);
  const levelRef = useRef(null);

  const run = useRef({ cancelled: false });

  useEffect(() => {
    const state = run.current;
    startRun(state).catch((e) => {
      if (!state.cancelled) { setErr(String(e.message || e)); setPhase('error'); }
    });
    return () => {
      state.cancelled = true;
      stopSpeaking();
      state.rec?.stop();
      state.meter?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startRun(state) {
    const seq = project.items
      .filter((it) => it.type === 'dialogue')
      .map((it, i) => ({ ...it, lineIndex: i, mine: it.character === project.myCharacter }));

    // Mic + level meter. Permission denied → guided rationale, never a dead end.
    try {
      state.meter = await createLevelMeter((v) => {
        if (levelRef.current) levelRef.current.style.width = `${Math.round(v * 100)}%`;
      });
    } catch {
      setErr('Microphone blocked. Cue mode needs the mic to hear your lines — allow it in the address bar, then run again.');
      setPhase('error');
      return;
    }

    // speechSynthesis voices load async on first call
    await new Promise((r) => {
      if (window.speechSynthesis.getVoices().length) return r();
      window.speechSynthesis.onvoiceschanged = () => r();
      setTimeout(r, 500);
    });
    const voices = pickVoices([...new Set(seq.filter((s) => !s.mine).map((s) => s.character))]);

    const results = [];
    const t0 = performance.now();
    let lastPartnerLine = null;

    for (const item of seq) {
      if (state.cancelled) return;
      setBeatN(item.lineIndex + 1);

      if (!item.mine) {
        setPhase('speaking');
        setCueLine(item.text);
        setYourHint(null);
        earcon.speaking();
        const speakStart = performance.now();
        if (state.pendingFire != null) {
          // handoff latency: cue fired → partner audio starts (the spike metric)
          results[results.length - 1].latencyMs = Math.round(speakStart - state.pendingFire);
          state.pendingFire = null;
        }
        await speak(item.text, voices[item.character]);
        await wait(TAIL_MS); // half-duplex tail before the mic re-arms
        lastPartnerLine = item.text;
      } else {
        setPhase('listening');
        setCueLine(lastPartnerLine || '(you open the scene)');
        setYourHint(firstWords(item.text));
        earcon.listening();

        const r = await listenForLine(state, item, project.strictness);
        if (state.cancelled) return;
        results.push(r);
        if (r.fed) earcon.fed();
      }
    }

    if (state.cancelled) return;
    earcon.done();
    setPhase('done');
    state.rec?.stop();
    state.meter?.stop();

    const durationMs = Math.round(performance.now() - t0);
    const analysis = analyzeTake({
      results,
      durationMs,
      intents: { default: project.intents?.scene !== '__discover__' ? project.intents?.scene : null },
    });
    const take = addTake(project.id, { results, analysis });
    nav({ view: 'feedback', id: project.id, takeId: take.id });
  }

  function listenForLine(state, item, strictness) {
    return new Promise((resolve) => {
      let latest = '';
      let done = false;
      const finish = (fed) => {
        if (done) return;
        done = true;
        clearTimeout(patience);
        state.rec?.stop();
        state.pendingFire = performance.now();
        setHeard('');
        resolve({ lineIndex: item.lineIndex, expected: item.text, spoken: latest, fed, latencyMs: null });
      };

      // Patience fallback — genuine dry, not a dramatic pause. Resets on speech.
      const arm = (ms) => {
        clearTimeout(patience);
        patience = setTimeout(() => finish(true), ms);
      };
      let patience = setTimeout(() => finish(true), PATIENCE_MS[strictness] || 7000);

      if (!asrSupported()) {
        // Degraded mode (registry: rehearsal must never block): advance on patience only.
        return;
      }
      state.rec = createRecognizer((text, isFinal) => {
        if (done || state.cancelled) return;
        latest = text;
        setHeard(text.slice(-90));
        // Two-tier fire: mid-speech needs high confidence (don't cut a dramatic
        // pause); once ASR marks the utterance FINAL — they stopped talking —
        // most-of-the-line is enough. Waiting on tail words here felt deaf.
        const fire = isFinal
          ? shouldFireFinal(item.text, text, { strictness })
          : shouldFire(item.text, text, { strictness });
        if (fire) return finish(false);
        // After a final result that didn't match, don't make them wait the full
        // patience window in silence — feed sooner.
        arm(isFinal ? 3000 : PATIENCE_MS[strictness] || 7000);
      });
      state.rec.start();
    });
  }

  return (
    <div className="cue-root">
      <div className="cue-state">
        <span className={`cue-dot ${phase}`} />
        <span className="slug" style={{ color: '#8b8779' }}>
          {phase === 'listening' ? 'Listening' : phase === 'speaking' ? 'Partner' : phase}
        </span>
      </div>
      <div className="cue-meta">
        <span className="slug" style={{ color: '#8b8779' }}>
          {project.myCharacter} · line {beatN}
        </span>
      </div>

      {phase === 'error' ? (
        <div>
          <p className="cue-yours" style={{ marginBottom: 'var(--s6)' }}>{err}</p>
          <button className="btn" onClick={() => nav({ view: 'project', id: project.id })}>Back to the script</button>
        </div>
      ) : (
        <>
          {cueLine && <p className="cue-line">{cueLine}</p>}
          {yourHint && (
            <p className="cue-yours">
              {yourHint} <span className="ell">· · · · · · ·</span>
            </p>
          )}
        </>
      )}

      {heard && phase === 'listening' && (
        <div className="cue-heard mono">{heard}</div>
      )}
      <div className="cue-level"><i ref={levelRef} /></div>
      <div className="cue-exit">
        <button className="btn ghost" onClick={() => nav({ view: 'project', id: project.id })}>
          Leave the scene
        </button>
      </div>
    </div>
  );
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
