import React, { useState, useEffect } from 'react';
import { fetchJudgement, backendUp } from '../lib/api.js';
import { getProject, updateTake } from '../lib/store.js';

// The feedback screen — the emotional core (DESIGN.md, binding):
// win first · max 3 notes · measured=data vs interpretive=coach speech ·
// meters are 2px rules · no red, no grades, no composite score.

export default function Feedback({ project: projectProp, takeId, nav }) {
  const project = getProject(projectProp.id) ?? projectProp;
  const take = project.takes.find((t) => t.id === takeId);
  const [showAll, setShowAll] = useState(false);
  const [judging, setJudging] = useState(false);
  const [, force] = useState(0);

  // The coach model (backend) — "listening back". Runs once per take; enriches
  // the win + interpretive notes, falling back to the rule-based ones if off.
  useEffect(() => {
    if (!take || take.judged || judging) return;
    let cancelled = false;
    (async () => {
      if (!(await backendUp())) return;
      setJudging(true);
      const j = await fetchJudgement({
        character: project.myCharacter,
        intent: project.intents?.scene ?? null,
        strictness: project.strictness,
        offBook: take.analysis.offBook,
        fedCount: take.analysis.fedCount,
        lines: (take.results || []).map((r) => ({
          lineIndex: r.lineIndex, expected: r.expected, spoken: r.spoken, fed: !!r.fed,
        })),
      });
      if (cancelled) return;
      setJudging(false);
      if (j?.notes) {
        // Map the judge's shape onto what the screen renders ({label,read,try}).
        const notes = j.notes.map((n) => ({ label: n.label, read: n.read, try: n.tryThis }));
        updateTake(project.id, take.id, {
          judged: true,
          analysis: { ...take.analysis, win: j.win || take.analysis.win, notes },
        });
        force((n) => n + 1);
      }
    })();
    return () => { cancelled = true; };
  }, [takeId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!take) return null;
  const a = take.analysis;
  const prev = project.takes.filter((t) => t.n < take.n).pop();
  const trend = prev ? a.offBook - prev.analysis.offBook : null;
  const intent = project.intents?.scene;

  return (
    <div className="shell">
      <div className="after" style={{ padding: 'var(--s7) 0 var(--s9)' }}>
        {/* Marquee moment #4 — the win line */}
        <div className="win">
          <h2>
            {a.win.head} <em>{a.win.em}.</em>
          </h2>
          <span className="slug">
            Take {String(take.n).padStart(2, '0')} · {fmt(a.durationMs)}
            {trend != null && ` · ${trend >= 0 ? 'up' : 'down'} ${Math.abs(trend)} from take ${String(prev.n).padStart(2, '0')}`}
          </span>
        </div>

        <table className="dim-table">
          <thead>
            <tr><th>Measured</th><th>Take {String(take.n).padStart(2, '0')}</th><th>Trend</th><th aria-hidden="true"></th></tr>
          </thead>
          <tbody>
            <Row label="Text accuracy" val={`${a.offBook}%`} trend={trend != null ? signed(trend) : '—'} pct={a.offBook} />
            <Row label="Fed lines" val={String(a.fedCount)} trend="—" pct={Math.max(0, 100 - a.fedCount * 25)} />
            <Row label="Pace" val={`${a.wpm} wpm`} trend="—" pct={Math.min(100, a.wpm / 2)} />
            {a.latencyP50 != null && (
              <Row label="Cue handoff p50 / p95" val={`${a.latencyP50} / ${a.latencyP95} ms`} trend="—" pct={Math.max(0, 100 - a.latencyP50 / 10)} />
            )}
          </tbody>
        </table>

        {intent && intent !== '__discover__' && (
          <p style={{ color: 'var(--muted)', marginBottom: 'var(--s6)' }}>
            Your stated choice: <em style={{ color: 'var(--brass)' }}>“{intent}”</em>
          </p>
        )}

        <span className="slug" style={{ display: 'block', marginBottom: 'var(--s5)' }}>
          {judging
            ? 'How this read to me · listening back…'
            : take.judged
              ? 'How this read to me'
              : 'How this read to me · rule-based notes (coach service off)'}
        </span>

        {(showAll ? a.notes : a.notes.slice(0, 3)).map((n, i) => (
          <div key={i} className="coach-note">
            <span className="slug lab">{n.label}</span>
            <p className="read">{n.read}</p>
            <p className="try"><strong>Try:</strong> {n.try}</p>
          </div>
        ))}
        {a.notes.length > 3 && !showAll && (
          <button className="btn ghost" onClick={() => setShowAll(true)}>
            Show {a.notes.length - 3} more
          </button>
        )}

        <div style={{ display: 'flex', gap: 'var(--s4)', marginTop: 'var(--s7)' }}>
          <button className="btn solid" onClick={() => nav({ view: 'cue', id: project.id })}>
            Run it again
          </button>
          <button className="btn" onClick={() => nav({ view: 'project', id: project.id })}>
            Back to the script
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, val, trend, pct }) {
  return (
    <tr>
      <td>{label}</td>
      <td className="n">{val}</td>
      <td className="n">{trend}</td>
      <td><div className="dim-rule"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div></td>
    </tr>
  );
}

const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
function fmt(ms) {
  const s = Math.round((ms || 0) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
