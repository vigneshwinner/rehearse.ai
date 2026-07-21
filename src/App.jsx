import React, { useState, useCallback } from 'react';
import Home from './views/Home.jsx';
import Workspace from './views/Workspace.jsx';
import CueMode from './views/CueMode.jsx';
import Feedback from './views/Feedback.jsx';
import { getProject } from './lib/store.js';

export default function App() {
  const [route, setRoute] = useState({ view: 'home' });
  const [theme, setTheme] = useState('dark');

  const nav = useCallback((r) => setRoute(r), []);
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
  };

  const project = route.id ? getProject(route.id) : null;

  return (
    <>
      {route.view !== 'cue' && (
        <div className="shell">
          <header className="topbar">
            <button className="brand" onClick={() => nav({ view: 'home' })}>
              rehearse<i>.</i>ai
            </button>
            {project && <span className="slug">{project.name}</span>}
            <div className="meta">
              <button className="btn ghost" onClick={toggleTheme}>
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </header>
        </div>
      )}

      {route.view === 'home' && <Home nav={nav} />}
      {route.view === 'project' && project && <Workspace key={project.id} project={project} nav={nav} />}
      {route.view === 'cue' && project && <CueMode project={project} nav={nav} />}
      {route.view === 'feedback' && project && (
        <Feedback project={project} takeId={route.takeId} nav={nav} />
      )}
      {route.view !== 'home' && !project && <Home nav={nav} />}
    </>
  );
}
