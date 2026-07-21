// localStorage persistence. Take history is the moat — record from day 1
// (PLAN.md). Schema versioned from day 1 (eng review: version the take-history
// schema; it's the one one-way-ish door).

const KEY = 'rehearse.v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { version: 1, projects: [] };
  } catch {
    return { version: 1, projects: [] };
  }
}

function save(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

export function listProjects() {
  return load().projects;
}

export function getProject(id) {
  return load().projects.find((p) => p.id === id) || null;
}

export function createProject({ name, rawText, items, characters }) {
  const db = load();
  const project = {
    id: crypto.randomUUID(),
    name,
    createdAt: Date.now(),
    rawText,
    items,
    characters,
    myCharacter: null,
    strictness: 'loose',
    intents: {}, // lineIndex -> chosen interpretation text ('' = "let me discover it")
    takes: [],
  };
  db.projects.unshift(project);
  save(db);
  return project;
}

export function updateProject(id, patch) {
  const db = load();
  const p = db.projects.find((x) => x.id === id);
  if (!p) return null;
  Object.assign(p, patch);
  save(db);
  return p;
}

export function addTake(projectId, take) {
  const db = load();
  const p = db.projects.find((x) => x.id === projectId);
  if (!p) return null;
  take.id = crypto.randomUUID();
  take.n = p.takes.length + 1;
  take.at = Date.now();
  p.takes.push(take);
  save(db);
  return take;
}

export function updateTake(projectId, takeId, patch) {
  const db = load();
  const p = db.projects.find((x) => x.id === projectId);
  const t = p?.takes.find((x) => x.id === takeId);
  if (!t) return null;
  Object.assign(t, patch);
  save(db);
  return t;
}

// Hard delete is a product principle (PLAN.md) — even in the local MVP.
export function deleteProject(id) {
  const db = load();
  db.projects = db.projects.filter((p) => p.id !== id);
  save(db);
}
