// "Gem" — HUD-coach. Regelgebaseerd: elke regel levert 0..n berichten met prioriteit.
// Nieuwe regels toevoegen = een functie aan RULES toevoegen. Later te vervangen door een AI/API-call.

import { PHASES, COMPOUNDS } from './config.js';
import { entryStats, readiness, bestE1rm, fmtKg } from './calc.js';
import { finishedSessions, todayISO } from './store.js';

/** level: alert (rood) > warn (oranje) > hype (roze) > ok (cyaan) > info */
const PRIORITY = { alert: 0, warn: 1, hype: 2, ok: 3, info: 4 };

const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);

function avg(arr) { return arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null; }

const RULES = [
  // Check-in & herstel
  ({ checkin }) => !checkin && { level: 'info', text: 'Nog geen check-in vandaag. 30 seconden — dan weet ik wat je kunt hebben.', to: 'checkin' },
  ({ checkin }) => {
    if (!checkin?.pain) return null;
    const worst = Object.entries(checkin.pain).sort((a, b) => b[1] - a[1])[0];
    if (!worst || worst[1] < 3) return null;
    return worst[1] >= 5
      ? { level: 'alert', text: `${worst[0]} op ${worst[1]}/10. Pijnvrij trainen, lichter of variant wisselen. Ego blijft thuis.` }
      : { level: 'warn', text: `${worst[0]} ${worst[1]}/10 — opwarmen extra lang, geen PR-pogingen op die keten.` };
  },
  ({ checkin }) => {
    const r = readiness(checkin);
    if (r == null) return null;
    if (r < 45) return { level: 'warn', text: `Readiness ${r}. Vandaag: techniek & volume op RPE 7. Morgen weer knallen.` };
    if (r >= 80) return { level: 'ok', text: `Readiness ${r}. Groen licht — top-set mag naar RPE 8,5.` };
    return null;
  },

  // Live training
  ({ session }) => {
    if (!session) return null;
    const done = session.exercises.flatMap((e) => e.sets.filter((s) => s.done).map((s) => ({ ...s, exId: e.exId })));
    if (!done.length) return { level: 'info', text: 'Sessie live. Eerste set = opwarmen in je hoofd ook. Log RPE eerlijk.' };
    const last = done[done.length - 1];
    if (last.rpe >= 9.5) return { level: 'warn', text: `RPE ${fmtKg(last.rpe)} op je laatste set. Genoeg grind — rest van de sets max RPE 8.` };
    if (last.rpe && last.rpe <= 6.5 && last.reps >= 3) return { level: 'ok', text: `RPE ${fmtKg(last.rpe)}: er zit meer in. Volgende set een stapje zwaarder.` };
    if (last.rpe >= 7 && last.rpe <= 8.5) return { level: 'ok', text: `RPE ${fmtKg(last.rpe)} — sweet spot. ${done.length} sets binnen, zo doorgaan.` };
    return null;
  },
  ({ state, session }) => {
    if (!session) return null;
    for (const e of session.exercises) {
      const st = entryStats(e);
      const best = bestE1rm(state, e.exId, e.variant);
      if (st.e1rm && best && st.e1rm > best * 1.005) {
        const name = [...COMPOUNDS, ...state.customExercises].find((d) => d.id === e.exId)?.name || e.exId;
        return state.settings.phase === 2
          ? { level: 'hype', text: `e1RM-record op ${name} (${fmtKg(st.e1rm)} kg) — in een cut! Nu niet verder testen.` }
          : { level: 'hype', text: `Nieuwe e1RM op ${name}: ${fmtKg(st.e1rm)} kg. Mission passed.` };
      }
    }
    return null;
  },

  // Fase & kalender
  ({ state, today }) => {
    const m = Number(today.slice(5, 7));
    if (state.settings.phase === 1 && m === 1) return { level: 'warn', text: 'Het is januari. Tijd om Fase 2 (Lean Cut) aan te zetten.', to: 'checkin' };
    if (state.settings.phase === 1 && m === 12) {
      const left = daysBetween(today, `${Number(today.slice(0, 4)) + 1}-01-01`);
      return { level: 'info', text: `Nog ${left} dagen tot de cut. Nu de basis leggen: herstel + kracht op onderhoud.` };
    }
    return null;
  },

  // Lichaamsgewicht-trend
  ({ state, today }) => {
    const pts = state.checkins.filter((c) => c.bodyweight && daysBetween(c.date, today) <= 14);
    const recent = avg(pts.filter((c) => daysBetween(c.date, today) < 7).map((c) => c.bodyweight));
    const before = avg(pts.filter((c) => daysBetween(c.date, today) >= 7).map((c) => c.bodyweight));
    if (recent == null || before == null) return null;
    const pct = ((recent - before) / before) * 100;
    if (state.settings.phase === 2) {
      if (pct < -1) return { level: 'warn', text: `−${fmtKg(Math.abs(pct).toFixed(1))}%/week is te snel. Iets meer eten, kracht gaat voor.` };
      if (pct <= -0.25) return { level: 'ok', text: `Gewicht −${fmtKg(Math.abs(pct).toFixed(1))}%/week. Rustige cut, precies goed.` };
      if (pct > 0.2) return { level: 'info', text: 'Gewicht stabiel/omhoog in de cut. Check porties, geen paniek.' };
    } else if (Math.abs(pct) > 1) {
      return { level: 'info', text: `Gewicht ${pct > 0 ? '+' : ''}${fmtKg(pct.toFixed(1))}% t.o.v. vorige week. Onderhoud = stabiel houden.` };
    }
    return null;
  },

  // Consistentie
  ({ state, today, session }) => {
    if (session) return null;
    const done = finishedSessions(state);
    if (!done.length) return { level: 'info', text: 'Welkom in de HUD. Start je eerste sessie — ik reken mee.' };
    const gap = daysBetween(done[done.length - 1].date, today);
    if (gap >= 5) return { level: 'warn', text: `${gap} dagen geen training. Geen drama — vandaag een korte compound-sessie.` };
    return null;
  },

  // Fallback
  ({ state }) => ({ level: 'info', text: PHASES[state.settings.phase].note }),
];

/** Geeft alle coach-berichten, gesorteerd op urgentie. */
export function coachMessages(state, session, checkin) {
  const ctx = { state, session, checkin, today: todayISO() };
  return RULES.map((rule) => {
    try { return rule(ctx); } catch (e) { console.warn('Gem-regel faalde', e); return null; }
  })
    .filter(Boolean)
    .sort((a, b) => PRIORITY[a.level] - PRIORITY[b.level]);
}
