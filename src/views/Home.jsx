import React, { useRef, useState } from 'react';
import { listProjects, createProject } from '../lib/store.js';
import { parseScript, renameCharacter } from '../lib/fountain.js';
import { DEMO_NAME, DEMO_TEXT } from '../demo/scene.js';

export default function Home({ nav }) {
  const projects = listProjects();
  const fileRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  // Parse-fix: hold the parse for confirmation before committing (eng C4).
  const [pending, setPending] = useState(null); // { name, rawText, items, characters }

  function ingest(name, text) {
    const { items, characters } = parseScript(text);
    if (!characters.length) {
      // Registry: "zero dialogue" → explicit reject with reason, never a blank screen
      setErr('No dialogue found in that file. Sides need character names in CAPS above their lines.');
      return;
    }
    setErr(null);
    setPending({ name, rawText: text, items, characters });
  }

  function commit() {
    const p = createProject(pending);
    setPending(null);
    nav({ view: 'project', id: p.id });
  }

  function merge(from, to) {
    const { items, characters } = renameCharacter(pending.items, from, to);
    setPending({ ...pending, items, characters });
  }

  async function onFile(file) {
    if (!file) return;
    const name = file.name.replace(/\.[^.]+$/, '');
    try {
      if (/\.pdf$/i.test(file.name)) {
        if (file.size > 15 * 1024 * 1024) {
          setErr('That PDF is over 15 MB — export just the sides you need.');
          return;
        }
        setBusy(true);
        // Lazy-load pdfjs (~370 kB) only when a PDF is actually dropped.
        const { pdfToText } = await import('../lib/pdf.js');
        const text = await pdfToText(await file.arrayBuffer());
        setBusy(false);
        if (!text.trim()) {
          setErr("Couldn't read text from that PDF — it may be a scan. Try a text export of the sides.");
          return;
        }
        ingest(name, text);
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setErr('That file is over 2 MB — export the sides as plain text and try again.');
        return;
      }
      ingest(name, await file.text());
    } catch {
      setBusy(false);
      setErr('Something went wrong reading that file. Try a plain-text export of the sides.');
    }
  }

  return (
    <div className="shell">
      {projects.length === 0 ? (
        /* Marquee moment #2 — empty state */
        <section className="marquee">
          <h1>
            New <em>audition?</em>
          </h1>
          <p className="lede">
            Upload your sides, meet your scene partner, and run lines until the tape is the one
            that books it.
          </p>
        </section>
      ) : (
        <section style={{ padding: 'var(--s7) 0 0' }}>
          <span className="slug">Projects</span>
          <div className="projects">
            {projects.map((p) => (
              <button key={p.id} className="proj-row" onClick={() => nav({ view: 'project', id: p.id })}>
                <span className="name">{p.name}</span>
                <span className="mono-meta">
                  {p.takes.length} TAKE{p.takes.length === 1 ? '' : 'S'}
                  {p.myCharacter ? ` · ${p.myCharacter}` : ''}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {err && (
        <div className="error-banner">
          <span className="slug" style={{ color: 'var(--error)' }}>Upload</span>
          <div>{err}</div>
        </div>
      )}

      {pending ? (
        /* Parse-fix: confirm the read before committing (eng C4). */
        <div className="parse-fix">
          <span className="slug" style={{ display: 'block', marginBottom: 'var(--s3)' }}>
            Check the read — {pending.name}
          </span>
          <p style={{ color: 'var(--muted)', marginBottom: 'var(--s5)' }}>
            Found {pending.characters.length} characters. If one shows up twice under different
            spellings (a watermark, a “(V.O.)”), merge them. Then pick who you are.
          </p>
          <div className="pf-list">
            {pending.characters.map((c) => (
              <div key={c.name} className="pf-row">
                <span className="pf-name">{c.name}</span>
                <span className="mono-meta">{c.lineCount} line{c.lineCount === 1 ? '' : 's'}</span>
                {pending.characters.length > 1 && (
                  <select
                    className="pf-merge" defaultValue=""
                    onChange={(e) => { if (e.target.value) merge(c.name, e.target.value); }}
                    aria-label={`Merge ${c.name} into another character`}
                  >
                    <option value="">merge into…</option>
                    {pending.characters.filter((o) => o.name !== c.name).map((o) => (
                      <option key={o.name} value={o.name}>{o.name}</option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 'var(--s4)', marginTop: 'var(--s5)' }}>
            <button className="btn solid" onClick={commit}>Looks right — continue</button>
            <button className="btn ghost" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div
          className={`upload-zone${drag ? ' drag' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
        >
          <p style={{ marginBottom: 'var(--s4)' }}>Drop your sides here — PDF, .txt, or .fountain</p>
          <div style={{ display: 'flex', gap: 'var(--s4)', justifyContent: 'center' }}>
            <button className="btn solid" onClick={() => fileRef.current?.click()} disabled={busy}>
              {busy ? 'Reading…' : 'Upload sides'}
            </button>
            <button className="btn" onClick={() => ingest(DEMO_NAME, DEMO_TEXT)}>Try the demo scene</button>
          </div>
          <input
            ref={fileRef} type="file" accept=".pdf,.txt,.fountain,.text" hidden
            onChange={(e) => onFile(e.target.files[0])}
          />
        </div>
      )}

      <p className="slug" style={{ marginTop: 'var(--s6)' }}>
        Scripts stay in your browser. Character breakdown and feedback, when enabled, send the
        scene to the analysis service — never used for training.
      </p>
    </div>
  );
}
