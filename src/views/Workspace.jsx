import React, { useState, useEffect } from 'react';
import { updateProject, deleteProject, getProject } from '../lib/store.js';
import { asrSupported } from '../lib/speech.js';
import { fetchBreakdown, backendUp } from '../lib/api.js';
import { sceneText } from '../lib/fountain.js';
import { DEMO_DOSSIER, DEMO_NAME } from '../demo/scene.js';

export default function Workspace({ project: projectProp, nav }) {
  const [, force] = useState(0);
  const rerender = () => force((n) => n + 1);
  const [loadingBreakdown, setLoadingBreakdown] = useState(false);
  // store is the source of truth — the prop goes stale after updateProject
  const project = getProject(projectProp.id) ?? projectProp;

  const mine = project.myCharacter;
  // Real breakdown (backend) keyed per character; demo scene has a canned one.
  const dossier =
    project.breakdowns?.[mine] || (project.name === DEMO_NAME ? DEMO_DOSSIER[mine] : null);
  const myLineCount = project.characters.find((c) => c.name === mine)?.lineCount || 0;
  const sceneIntent = project.intents?.scene;

  // Fetch the character breakdown once per character when a backend is up.
  useEffect(() => {
    if (!mine || myLineCount === 0 || dossier || loadingBreakdown) return;
    let cancelled = false;
    (async () => {
      if (!(await backendUp())) return;
      setLoadingBreakdown(true);
      const d = await fetchBreakdown(mine, sceneText(project.items));
      if (cancelled) return;
      setLoadingBreakdown(false);
      if (d) {
        const p = getProject(project.id);
        updateProject(project.id, { breakdowns: { ...(p.breakdowns || {}), [mine]: d } });
        rerender();
      }
    })();
    return () => { cancelled = true; };
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps

  function pickCharacter(name) {
    updateProject(project.id, { myCharacter: name });
    rerender();
  }
  function pickIntent(text) {
    updateProject(project.id, { intents: { ...project.intents, scene: text } });
    rerender();
  }
  function setStrictness(s) {
    updateProject(project.id, { strictness: s });
    rerender();
  }

  let dialogueIdx = -1;

  return (
    <div className="shell">
      <div className="workspace">
        <nav className="rail">
          <span className="slug" style={{ display: 'block', marginBottom: 'var(--s4)' }}>Takes</span>
          {project.takes.length === 0 && (
            <p style={{ color: 'var(--faint)', fontSize: 'var(--t-sm)' }}>
              Your first take is saved here. Trends unlock at three.
            </p>
          )}
          {[...project.takes].reverse().map((t) => (
            <button
              key={t.id} className="item"
              onClick={() => nav({ view: 'feedback', id: project.id, takeId: t.id })}
            >
              <span className="mk">●</span> Take {String(t.n).padStart(2, '0')}
              <span className="tc">{fmtDur(t.analysis?.durationMs)}</span>
            </button>
          ))}
          <div style={{ marginTop: 'var(--s7)' }}>
            <button
              className="btn ghost"
              onClick={() => {
                if (confirm('Delete this project and all takes? This cannot be undone.')) {
                  deleteProject(project.id);
                  nav({ view: 'home' });
                }
              }}
            >
              Delete project
            </button>
          </div>
        </nav>

        <main className="stage">
          {!mine && (
            <>
              <h2 style={{ marginBottom: 'var(--s4)' }}>Who are you playing?</h2>
              <div className="char-pick">
                {project.characters.map((c) => (
                  <button key={c.name} className="btn" onClick={() => pickCharacter(c.name)}>
                    {c.name} · {c.lineCount}
                  </button>
                ))}
              </div>
            </>
          )}

          {mine && myLineCount === 0 && (
            <div className="note warn">
              <span className="slug">Heads up</span>
              {mine} has no lines in these sides. Pick another character, or use listen-only later.
            </div>
          )}

          <article className="sides">
            {project.items.map((item, i) => {
              if (item.type === 'scene') {
                return <div key={i} className="scene-head slug">{item.text}</div>;
              }
              if (item.type === 'action') {
                return <p key={i} className="action">{item.text}</p>;
              }
              dialogueIdx++;
              const isMine = item.character === mine;
              return (
                <div key={i} className={`line-block${isMine ? ' mine-block' : ''}`}>
                  <div className={`who${isMine ? ' mine' : ''}`}>{item.character}</div>
                  {item.paren && <div className="paren">{item.paren}</div>}
                  <p className="dialogue">{item.text}</p>
                </div>
              );
            })}
          </article>
        </main>

        <aside className="panel">
          {dossier && (
            <>
              <div className="blk">
                <span className="slug">Objective</span>
                {dossier.objective}
              </div>
              <div className="blk">
                <span className="slug">Obstacle</span>
                {dossier.obstacle}
              </div>
              {dossier.stakes && (
                <div className="blk"><span className="slug">Stakes</span>{dossier.stakes}</div>
              )}
              {dossier.relationships?.length > 0 && (
                <div className="blk">
                  <span className="slug">Relationships</span>
                  {dossier.relationships.map((r) => (
                    <div key={r.who} style={{ fontSize: 'var(--t-sm)', marginBottom: 'var(--s2)' }}>
                      <strong>{r.who}</strong> — {r.dynamic}
                    </div>
                  ))}
                </div>
              )}
              {dossier.prep && (
                <div className="blk"><span className="slug">Prep</span>{dossier.prep}</div>
              )}
            </>
          )}
          {!dossier && mine && myLineCount > 0 && (
            <div className="blk">
              <span className="slug">Breakdown</span>
              <p style={{ color: 'var(--muted)', fontSize: 'var(--t-sm)' }}>
                {loadingBreakdown
                  ? 'Reading the scene…'
                  : 'Character breakdown needs the analysis service running. Your interpretation choice below still drives the feedback framing.'}
              </p>
            </div>
          )}

          {mine && (
            <div className="blk">
              <span className="slug">Your choice — this scene</span>
              {sceneIntent ? (
                <>
                  <div className="q">“{sceneIntent}”</div>
                  <button className="btn ghost" onClick={() => pickIntent('')}>Change</button>
                </>
              ) : (
                <div className="intent-pick">
                  {(dossier?.intents || []).map((t) => (
                    <button key={t} className="opt" onClick={() => pickIntent(t)}>{t}</button>
                  ))}
                  <input
                    placeholder="Or type your own…"
                    style={{
                      background: 'var(--raise)', border: '1px solid var(--rule)', color: 'var(--text)',
                      padding: 'var(--s4)', font: 'inherit', borderRadius: 2,
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value.trim()) pickIntent(e.target.value.trim()); }}
                  />
                  <button className="btn ghost skip" onClick={() => pickIntent('__discover__')}>
                    Let me discover it — objective feedback only
                  </button>
                </div>
              )}
            </div>
          )}

          {mine && (
            <div className="blk">
              <span className="slug">Strictness</span>
              <div style={{ display: 'flex', gap: 'var(--s3)' }}>
                <button
                  className={`btn ${project.strictness === 'loose' ? 'solid' : 'plain'}`}
                  onClick={() => setStrictness('loose')}
                >
                  Film — paraphrase ok
                </button>
                <button
                  className={`btn ${project.strictness === 'strict' ? 'solid' : 'plain'}`}
                  onClick={() => setStrictness('strict')}
                >
                  Theatre — verbatim
                </button>
              </div>
            </div>
          )}

          {mine && myLineCount > 0 && (
            <div className="blk">
              {!asrSupported() && (
                <div className="note warn">
                  <span className="slug">Browser</span>
                  Speech recognition needs Chrome or Edge. Cue mode will speak the other lines but
                  can’t hear yours here.
                </div>
              )}
              <button className="btn solid" style={{ width: '100%' }} onClick={() => nav({ view: 'cue', id: project.id })}>
                Run the scene
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function fmtDur(ms) {
  if (!ms) return '—';
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
