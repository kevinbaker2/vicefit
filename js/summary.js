// Samenvatting in strak tekstformaat voor de coach (WhatsApp/Telegram/mail-proof).

import { PHASES } from './config.js';
import { entryStats, readiness, totalLoad, fmtKg, fmtNum, fmtDate } from './calc.js';
import { finishedSessions, todayISO } from './store.js';
import { coachMessages } from './coach.js';

const LINE = '━━━━━━━━━━━━━━━━━━';

/** Kiest de relevante sessie: actief > vandaag afgerond > laatste afgeronde. */
export function sessionForSummary(state) {
  const active = state.sessions.find((s) => s.id === state.activeSessionId);
  if (active) return active;
  const done = finishedSessions(state);
  return done.filter((s) => s.date === todayISO()).pop() || done.pop() || null;
}

export function buildSummary(state, defs) {
  const today = todayISO();
  const checkin = state.checkins.find((c) => c.date === today) || null;
  const session = sessionForSummary(state);
  const phase = PHASES[state.settings.phase];
  const out = [];

  out.push(`VICE//FIT · LOG — ${fmtDate(today)}`);
  out.push(`${phase.name} (${phase.tag.toLowerCase()})`);
  out.push(LINE);

  out.push('CHECK-IN');
  if (checkin) {
    const parts = [];
    if (checkin.energy != null) parts.push(`Energie ${checkin.energy}/10`);
    if (checkin.sleepHours != null) parts.push(`Slaap ${fmtKg(checkin.sleepHours)}u${checkin.sleepQuality != null ? ` (${checkin.sleepQuality}/10)` : ''}`);
    const r = readiness(checkin);
    if (r != null) parts.push(`Readiness ${r}`);
    out.push(parts.join(' · '));
    if (checkin.bodyweight) out.push(`Gewicht ${fmtKg(checkin.bodyweight)} kg`);
    const pains = Object.entries(checkin.pain || {}).filter(([, v]) => v > 0);
    out.push(pains.length ? `Pijn/spanning: ${pains.map(([k, v]) => `${k} ${v}/10`).join(', ')}` : 'Pijn/spanning: geen');
    if (checkin.notes) out.push(`Notitie: ${checkin.notes}`);
  } else {
    out.push('— geen check-in vandaag —');
  }
  out.push(LINE);

  if (session) {
    const live = !session.finishedAt;
    out.push(`TRAINING — ${session.name} (${fmtDate(session.date)})${live ? ' [LIVE]' : ''}`);
    let vol = 0, sets = 0;
    for (const e of session.exercises) {
      const def = defs(e.exId);
      const st = entryStats(e, live);
      const done = e.sets.filter((s) => (!live || s.done) && s.kg != null && s.reps);
      if (!done.length) continue;
      vol += st.volume; sets += done.length;
      const db = e.variant === 'dumbbell';
      out.push(`▸ ${def?.name || e.exId}${e.variant ? ` [${db ? 'DB, kg per hand' : 'Barbell'}]` : ''}`);
      out.push('  ' + done.map((s) => `${fmtKg(s.kg)}×${s.reps}${s.rpe ? ` @${fmtKg(s.rpe)}` : ''}`).join(' | '));
      const top = st.topSet;
      out.push(`  e1RM ${fmtKg(Math.round(st.e1rm))} kg · vol ${fmtNum(st.volume)} kg${db && top ? ` · top ${fmtKg(totalLoad(top.kg, 'dumbbell'))} kg totaal` : ''}`);
    }
    out.push(`Totaal: ${sets} ${sets === 1 ? 'set' : 'sets'} · ${fmtNum(vol)} kg volume`);
    if (session.notes) out.push(`Notities: ${session.notes}`);
  } else {
    out.push('TRAINING — nog geen sessie gelogd');
  }
  out.push(LINE);

  const gem = coachMessages(state, state.sessions.find((s) => s.id === state.activeSessionId), checkin)[0];
  if (gem) out.push(`GEM: ${gem.text}`);
  return out.join('\n');
}
