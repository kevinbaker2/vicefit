// Pure rekenfuncties: geen DOM, geen opslag. Makkelijk te testen en te hergebruiken (ook server-side).

import { COMPOUNDS, PHASES, STRESS_MAP } from './config.js';
import { finishedSessions, lastPerformance, roundTo } from './store.js';

/** Totale last van een set in kg (dumbbells: per hand × 2). */
export const totalLoad = (kg, variant) => (kg || 0) * (variant === 'dumbbell' ? 2 : 1);

/**
 * Geschatte 1RM (Epley), gecorrigeerd voor RPE: reps-in-reserve tellen mee.
 * Boven ~12 effectieve reps wordt de schatting onbetrouwbaar, dus begrensd.
 */
export function e1rm(kg, reps, rpe = null) {
  if (!kg || !reps) return 0;
  const rir = rpe ? Math.max(0, 10 - rpe) : 0;
  const eff = Math.min(reps + rir, 12);
  return eff <= 1 ? kg : kg * (1 + eff / 30);
}

export function entryStats(entry, onlyDone = true) {
  const sets = entry.sets.filter((s) => (!onlyDone || s.done) && s.kg != null && s.reps);
  let volume = 0, best = 0, topSet = null;
  for (const s of sets) {
    const load = totalLoad(s.kg, entry.variant);
    volume += load * s.reps;
    const est = e1rm(load, s.reps, s.rpe);
    if (est > best) { best = est; topSet = s; }
  }
  const rpes = sets.map((s) => s.rpe).filter(Boolean);
  return {
    volume: Math.round(volume),
    e1rm: Math.round(best * 10) / 10,
    topSet,
    maxRpe: rpes.length ? Math.max(...rpes) : null,
    avgRpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
    sets: sets.length,
  };
}

export function sessionVolume(session) {
  return session.exercises.reduce((sum, e) => sum + entryStats(e, false).volume, 0);
}

/** Maandag (ISO) van de week waarin `iso` valt. */
export function weekKey(iso) {
  const d = new Date(iso + 'T12:00:00');
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

export function weeklyVolume(state, weeks = 8) {
  const map = new Map();
  for (const s of finishedSessions(state)) {
    const k = weekKey(s.date);
    map.set(k, (map.get(k) || 0) + sessionVolume(s));
  }
  // Ook lege weken tonen
  const out = [];
  const start = new Date(weekKey(new Date().toISOString().slice(0, 10)) + 'T12:00:00');
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(start); d.setDate(d.getDate() - 7 * i);
    const k = d.toISOString().slice(0, 10);
    out.push({ week: k, volume: Math.round(map.get(k) || 0) });
  }
  return out;
}

/** e1RM-historie per oefening: [{date, e1rm, variant}] */
export function e1rmHistory(state, exId) {
  const out = [];
  for (const s of finishedSessions(state)) {
    for (const e of s.exercises.filter((x) => x.exId === exId)) {
      const st = entryStats(e, false);
      if (st.e1rm) out.push({ date: s.date, e1rm: st.e1rm, variant: e.variant, volume: st.volume });
    }
  }
  return out;
}

/** Beste e1RM; met variant alleen binnen die uitvoering (DB-totaal ≠ barbell). */
export function bestE1rm(state, exId, variant = null) {
  return e1rmHistory(state, exId).filter((h) => !variant || h.variant === variant).reduce((m, x) => Math.max(m, x.e1rm), 0);
}

/** Hoogste pijnscore uit check-in voor gebieden die deze oefening belast. */
export function relevantPain(checkin, exId) {
  if (!checkin?.pain) return null;
  const areas = STRESS_MAP[exId] || [];
  let worst = null;
  for (const [area, level] of Object.entries(checkin.pain)) {
    if (areas.includes(area) && level > 0 && (!worst || level > worst.level)) worst = { area, level };
  }
  return worst;
}

/** Readiness 0–100 op basis van check-in. null als er geen check-in is. */
export function readiness(checkin) {
  if (!checkin) return null;
  const energy = (checkin.energy ?? 6) / 10;
  const sleepQ = (checkin.sleepQuality ?? 6) / 10;
  const hours = Math.min((checkin.sleepHours ?? 7) / 8, 1);
  const pain = Math.max(0, ...Object.values(checkin.pain || {}));
  const score = (energy * 0.4 + sleepQ * 0.3 + hours * 0.3) * 100 - pain * 4;
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Suggestie voor de volgende sessie. Uitgangspunt: progressie via RPE, geen PR-jacht bij vermoeidheid.
 * @returns {{ text, kind: 'up'|'reps'|'hold'|'down'|'new', kg?, reps?, reason }}
 */
export function suggestNext(state, def, variant, checkin) {
  const prev = lastPerformance(state, def.id, variant, state.activeSessionId);
  if (!prev) return { kind: 'new', text: 'Eerste keer: kies een gewicht op RPE 7, techniek eerst.', reason: 'geen historie' };

  const phase = PHASES[state.settings.phase] || PHASES[1];
  const st = entryStats(prev, false);
  const top = st.topSet;
  const rpe = st.maxRpe;
  const perHand = variant === 'dumbbell';
  const unit = perHand ? ' p/db' : '';
  const step = (def.variants?.[variant]?.increment) ?? def.increment ?? 2.5;
  const ready = readiness(checkin);
  const pain = relevantPain(checkin, def.id);

  // 1. Pijn of slechte readiness overrulen alles.
  if (pain && pain.level >= 5) {
    const kg = roundTo(top.kg * 0.85, perHand ? 1 : 2.5);
    return { kind: 'down', kg, reps: top.reps, text: `${pain.area} ${pain.level}/10 → ${fmtKg(kg)} kg${unit} × ${top.reps}, pijnvrij bewegen.`, reason: 'pijn' };
  }
  if (ready != null && ready < 45) {
    return { kind: 'hold', kg: top.kg, reps: top.reps, text: `Lage readiness (${ready}). Herhaal ${fmtKg(top.kg)} kg${unit} × ${top.reps}, max RPE 8.`, reason: 'readiness' };
  }
  if (rpe == null) {
    return { kind: 'hold', kg: top.kg, reps: top.reps, text: `Herhaal ${fmtKg(top.kg)} kg${unit} × ${top.reps} en log je RPE.`, reason: 'geen rpe' };
  }
  // 2. Te zwaar vorige keer → terug.
  if (rpe >= 9.5) {
    const kg = roundTo(top.kg * 0.95, perHand ? 1 : 2.5);
    return { kind: 'down', kg, reps: top.reps, text: `Vorige keer RPE ${rpe}. Pak ${fmtKg(kg)} kg${unit} × ${top.reps} en bouw opnieuw op.`, reason: 'rpe hoog' };
  }
  // 3. Ruimte voor gewicht.
  if (pain && pain.level >= 3) {
    return { kind: 'hold', kg: top.kg, reps: top.reps, text: `${pain.area} ${pain.level}/10: houd ${fmtKg(top.kg)} kg${unit} × ${top.reps}, geen PR.`, reason: 'pijn licht' };
  }
  if (rpe <= phase.progressRpe) {
    const big = def.lower && def.bigIncrement && rpe <= 7 && state.settings.phase === 1;
    const inc = big ? def.bigIncrement : step;
    const kg = roundTo(top.kg + inc, perHand ? 1 : 1.25);
    return { kind: 'up', kg, reps: top.reps, text: `+${fmtKg(inc)} kg → ${fmtKg(kg)} kg${unit} × ${top.reps}`, reason: `RPE ${rpe} ≤ ${phase.progressRpe}` };
  }
  // 4. Zelfde gewicht, +1 rep (in cut: alleen behouden boven RPE 8.5).
  if (state.settings.phase === 2 && rpe >= 8.5) {
    return { kind: 'hold', kg: top.kg, reps: top.reps, text: `Behoud ${fmtKg(top.kg)} kg${unit} × ${top.reps}. Cut = kracht vasthouden.`, reason: 'cut' };
  }
  return { kind: 'reps', kg: top.kg, reps: top.reps + 1, text: `Zelfde gewicht, +1 rep → ${fmtKg(top.kg)} kg${unit} × ${top.reps + 1}`, reason: `RPE ${rpe}` };
}

export const fmtKg = (v) => (v == null || v === '' ? '–' : (Math.round(v * 100) / 100).toString().replace('.', ','));
export const fmtNum = (v) => Math.round(v).toLocaleString('nl-NL');
export const fmtDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' });

export { COMPOUNDS };
