// Data-laag. De app praat alleen met `store`; waar de data staat bepaalt de adapter.
// Later een database/API koppelen = een nieuwe adapter met dezelfde load/save-interface.

import { SCHEMA_VERSION, COMPOUNDS } from './config.js';

const STORAGE_KEY = 'vicefit:data';

/* ---------- Adapters ---------- */

export const localStorageAdapter = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error('Kon data niet laden', e);
      return null;
    }
  },
  save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  },
};

/*
 * Voorbeeld voor later:
 * export const apiAdapter = {
 *   async load() { return (await fetch('/api/state')).json(); },
 *   async save(state) { await fetch('/api/state', { method: 'PUT', body: JSON.stringify(state) }); },
 * };
 */

/* ---------- Model ---------- */

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const todayISO = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { phase: 1 },
    customExercises: [], // { id, name, increment }
    sessions: [], // zie newSession()
    checkins: [], // zie upsertCheckin()
    activeSessionId: null,
    updatedAt: new Date().toISOString(),
  };
}

/** Maakt geïmporteerde/oude data compatibel met het huidige schema. */
export function migrate(data) {
  const base = emptyState();
  if (!data || typeof data !== 'object') return base;
  const s = { ...base, ...data, settings: { ...base.settings, ...(data.settings || {}) } };
  for (const key of ['customExercises', 'sessions', 'checkins']) if (!Array.isArray(s[key])) s[key] = [];
  // Oefeningen die later varianten kregen (row, ohp): oude entries zonder variant → standaardvariant.
  for (const session of s.sessions) {
    for (const e of session.exercises || []) {
      const def = COMPOUNDS.find((c) => c.id === e.exId);
      if (def?.variants && !e.variant) e.variant = def.defaultVariant;
    }
  }
  s.schemaVersion = SCHEMA_VERSION;
  return s;
}

export function validateImport(data) {
  if (!data || typeof data !== 'object') return 'Geen geldig JSON-object.';
  if (!Array.isArray(data.sessions) || !Array.isArray(data.checkins)) return 'Bestand mist sessions/checkins — is dit een VICE//FIT back-up?';
  return null;
}

/* ---------- Store ---------- */

export function createStore(adapter = localStorageAdapter) {
  let state = migrate(adapter.load());
  const listeners = new Set();

  const commit = () => {
    state.updatedAt = new Date().toISOString();
    adapter.save(state);
    listeners.forEach((fn) => fn(state));
  };

  /** Stille update: opslaan zonder re-render (voor typen in invoervelden). */
  const commitQuiet = () => {
    state.updatedAt = new Date().toISOString();
    adapter.save(state);
  };

  const api = {
    get: () => state,
    subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),

    /* Instellingen */
    setPhase(phase) { state.settings.phase = phase; commit(); },
    setSetting(key, value) { state.settings[key] = value; commit(); },

    /* Oefeningen */
    allExercises() {
      return [...COMPOUNDS, ...state.customExercises.map((e) => ({ ...e, custom: true }))];
    },
    exerciseDef(id) { return api.allExercises().find((e) => e.id === id); },
    addCustomExercise(name, perHand = false) {
      const ex = {
        id: 'c_' + uid(), name: name.trim(), short: name.trim().slice(0, 4).toUpperCase(),
        increment: perHand ? 1 : 2.5, perHand, lower: false,
      };
      state.customExercises.push(ex);
      commit();
      return ex;
    },

    /* Sessies */
    activeSession() { return state.sessions.find((s) => s.id === state.activeSessionId) || null; },
    startSession(name, exerciseIds = []) {
      const session = {
        id: uid(), date: todayISO(), name: name || 'Training', phase: state.settings.phase,
        startedAt: new Date().toISOString(), finishedAt: null, notes: '',
        exercises: [],
      };
      state.sessions.push(session);
      state.activeSessionId = session.id;
      exerciseIds.forEach((id) => api._pushExercise(session, id));
      commit();
      return session;
    },
    _pushExercise(session, exId) {
      const def = api.exerciseDef(exId);
      if (!def) return;
      // perHand-accessoires (bv. DB curls) loggen we als 'dumbbell': kg per hand, volume ×2.
      const variant = def.variants ? (lastVariant(state, exId) || def.defaultVariant) : def.perHand ? 'dumbbell' : null;
      const seed = lastPerformance(state, exId, variant, session.id);
      const sets = seed
        ? seed.sets.map((s) => ({ kg: s.kg, reps: s.reps, rpe: null, done: false }))
        : [{ kg: null, reps: null, rpe: null, done: false }];
      session.exercises.push({ uid: uid(), exId, variant, sets });
    },
    addExercise(exId) { const s = api.activeSession(); if (s) { api._pushExercise(s, exId); commit(); } },
    removeExercise(exUid) {
      const s = api.activeSession(); if (!s) return;
      s.exercises = s.exercises.filter((e) => e.uid !== exUid); commit();
    },
    findEntry(exUid) { return api.activeSession()?.exercises.find((e) => e.uid === exUid); },
    setVariant(exUid, variant) {
      const e = api.findEntry(exUid); if (!e || e.variant === variant) return;
      const prev = lastPerformance(state, e.exId, variant, state.activeSessionId);
      const toDb = variant === 'dumbbell';
      e.sets.forEach((s, i) => {
        if (s.done) return;
        const ref = prev?.sets[Math.min(i, prev.sets.length - 1)];
        if (ref) { s.kg = ref.kg; s.reps = ref.reps; } // vorige prestatie met deze uitvoering
        else if (s.kg != null) s.kg = roundTo(toDb ? s.kg / 2 : s.kg * 2, toDb ? 1 : 2.5); // anders omrekenen
      });
      e.variant = variant; commit();
    },
    addSet(exUid) {
      const e = api.findEntry(exUid); if (!e) return;
      const last = e.sets[e.sets.length - 1];
      e.sets.push({ kg: last?.kg ?? null, reps: last?.reps ?? null, rpe: null, done: false }); commit();
    },
    removeSet(exUid, i) { const e = api.findEntry(exUid); if (e && e.sets.length > 1) { e.sets.splice(i, 1); commit(); } },
    updateSet(exUid, i, patch, quiet = true) {
      const e = api.findEntry(exUid); if (!e?.sets[i]) return;
      Object.assign(e.sets[i], patch);
      quiet ? commitQuiet() : commit();
    },
    toggleSet(exUid, i) {
      const e = api.findEntry(exUid); if (!e?.sets[i]) return;
      e.sets[i].done = !e.sets[i].done; commit();
    },
    setSessionNotes(notes) { const s = api.activeSession(); if (s) { s.notes = notes; commitQuiet(); } },
    finishSession() {
      const s = api.activeSession(); if (!s) return;
      // Lege/niet-afgevinkte sets weggooien; oefeningen zonder sets ook.
      s.exercises.forEach((e) => (e.sets = e.sets.filter((x) => x.done && x.kg != null && x.reps)));
      s.exercises = s.exercises.filter((e) => e.sets.length);
      s.finishedAt = new Date().toISOString();
      if (!s.exercises.length) state.sessions = state.sessions.filter((x) => x.id !== s.id);
      state.activeSessionId = null; commit();
      return s;
    },
    discardSession() {
      state.sessions = state.sessions.filter((x) => x.id !== state.activeSessionId);
      state.activeSessionId = null; commit();
    },
    deleteSession(id) { state.sessions = state.sessions.filter((x) => x.id !== id); commit(); },

    /* Check-ins (één per dag) */
    checkinFor(date = todayISO()) { return state.checkins.find((c) => c.date === date) || null; },
    upsertCheckin(data) {
      const date = data.date || todayISO();
      const i = state.checkins.findIndex((c) => c.date === date);
      const entry = { ...(i >= 0 ? state.checkins[i] : {}), ...data, date, savedAt: new Date().toISOString() };
      if (i >= 0) state.checkins[i] = entry; else state.checkins.push(entry);
      state.checkins.sort((a, b) => a.date.localeCompare(b.date));
      commit();
    },

    /* Back-up */
    exportJSON() { return JSON.stringify({ app: 'vicefit', exportedAt: new Date().toISOString(), ...state }, null, 2); },
    importJSON(data, mode = 'replace') {
      const err = validateImport(data); if (err) throw new Error(err);
      const incoming = migrate(data);
      if (mode === 'merge') {
        const byId = (arr, key) => new Map(arr.map((x) => [x[key], x]));
        const sessions = byId(state.sessions, 'id'); incoming.sessions.forEach((s) => sessions.set(s.id, s));
        const checkins = byId(state.checkins, 'date'); incoming.checkins.forEach((c) => checkins.set(c.date, c));
        const customs = byId(state.customExercises, 'id'); incoming.customExercises.forEach((c) => customs.set(c.id, c));
        state.sessions = [...sessions.values()].sort((a, b) => a.date.localeCompare(b.date));
        state.checkins = [...checkins.values()].sort((a, b) => a.date.localeCompare(b.date));
        state.customExercises = [...customs.values()];
      } else {
        state = incoming;
      }
      commit();
    },
    // Na wissen niet automatisch de historie terugzetten (kan via de knop in Back-up).
    reset() { state = emptyState(); state.settings.historyImported = true; commit(); },
  };
  return api;
}

/* ---------- Query-helpers (puur, ook bruikbaar met API-data) ---------- */

export const roundTo = (v, step) => Math.round(v / step) * step;

export function finishedSessions(state) {
  return state.sessions.filter((s) => s.finishedAt).sort((a, b) => (a.finishedAt < b.finishedAt ? -1 : 1));
}

/** Laatste afgeronde prestatie voor oefening (+ variant), exclusief sessie `excludeId`. */
export function lastPerformance(state, exId, variant = null, excludeId = null) {
  const list = finishedSessions(state).filter((s) => s.id !== excludeId);
  for (let i = list.length - 1; i >= 0; i--) {
    const entry = list[i].exercises.find((e) => e.exId === exId && (variant == null || e.variant === variant));
    if (entry && entry.sets.length) return { session: list[i], ...entry };
  }
  return null;
}

function lastVariant(state, exId) {
  const p = lastPerformance(state, exId);
  return p?.variant || null;
}
