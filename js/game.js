// Gamification: XP, levels, rangen, Heat (weekstreak), weekmissies en badges.
// Alles wordt AFGELEID uit sessies + check-ins (pure functie, niets extra opgeslagen):
// historie telt automatisch mee, back-ups blijven gelijk en er kan niets "vals" in komen.
//
// Ontwerpkeuze: XP beloont consistentie, check-ins, RPE loggen en herstel — niet zwaar
// grinden. Een PR op RPE 9,5+ levert géén bonus op (geen PR-jacht, zie coach).

import { COMPOUNDS } from './config.js';
import { entryStats, weekKey, readiness } from './calc.js';
import { finishedSessions, todayISO } from './store.js';

export const XP = {
  session: 100,
  set: 10,
  rpeLogged: 3,      // per set met RPE: data = betere suggesties
  pr: 60,            // nieuwe e1RM-PR (per oefening + uitvoering), alleen RPE ≤ 9
  checkin: 40,
  bodyweight: 10,
  restDay: 50,       // lage readiness (<45) en niet getraind → slim herstel
  mission: 150,
};

/** Totale XP nodig om level L te bereiken. L1 = 0, L2 = 250, L3 = 750, L4 = 1500 … */
export const xpForLevel = (L) => 125 * (L - 1) * L;
export function levelFor(xp) {
  let L = 1;
  while (xpForLevel(L + 1) <= xp) L++;
  return L;
}

export const RANKS = [
  { level: 1, name: 'Nieuweling' },
  { level: 3, name: 'Straatrat' },
  { level: 5, name: 'Hustler' },
  { level: 7, name: 'Enforcer' },
  { level: 10, name: 'Lieutenant' },
  { level: 14, name: 'Kingpin' },
  { level: 18, name: 'Vice Legend' },
];
export const rankFor = (L) => [...RANKS].reverse().find((r) => L >= r.level);

const COMPOUND_IDS = Object.keys(COMPOUNDS);
const bestOf = (a, key) => a.best[key] || 0;

/** Badges: test(a) draait na elk event op de oplopende tellers `a`. */
export const BADGES = [
  { id: 'first', icon: '▶', name: 'Eerste klus', desc: 'Rond je eerste sessie af.', test: (a) => a.sessions >= 1 },
  { id: 's10', icon: 'Ⅹ', name: 'Vaste klant', desc: '10 sessies afgerond.', test: (a) => a.sessions >= 10 },
  { id: 's25', icon: '25', name: 'Gym rat', desc: '25 sessies afgerond.', test: (a) => a.sessions >= 25 },
  { id: 's50', icon: '50', name: 'Halve eeuw', desc: '50 sessies afgerond.', test: (a) => a.sessions >= 50 },
  { id: 's100', icon: 'C', name: 'Centurion', desc: '100 sessies afgerond.', test: (a) => a.sessions >= 100 },
  { id: 'truck', icon: '▣', name: 'Vrachtwagen', desc: '10.000 kg volume in één sessie.', test: (a) => a.bestSessionVol >= 10000 },
  { id: 'ton100', icon: 'T', name: 'Honderd ton', desc: '100.000 kg totaal volume.', test: (a) => a.totalVol >= 100000 },
  { id: 'ton500', icon: 'T+', name: 'Zwaar transport', desc: '500.000 kg totaal volume.', test: (a) => a.totalVol >= 500000 },
  { id: 'sq100', icon: 'SQ', name: 'Driecijferig', desc: 'Back Squat e1RM ≥ 100 kg.', test: (a) => bestOf(a, 'squat|') >= 100 },
  { id: 'dl150', icon: 'DL', name: 'Vloer-baas', desc: 'Deadlift e1RM ≥ 150 kg.', test: (a) => bestOf(a, 'deadlift|') >= 150 },
  { id: 'bp100', icon: 'BP', name: 'Bench 100', desc: 'Bench Press (barbell) e1RM ≥ 100 kg.', test: (a) => bestOf(a, 'bench|barbell') >= 100 },
  { id: 'ohp60', icon: 'OH', name: 'Boven de pet', desc: 'OHP (barbell) e1RM ≥ 60 kg.', test: (a) => bestOf(a, 'ohp|barbell') >= 60 },
  { id: 'cool', icon: '❄', name: 'Koel hoofd', desc: 'Een PR gezet op RPE 8 of lager.', test: (a) => a.coolPRs >= 1 },
  { id: 'data', icon: '≡', name: 'Data-junkie', desc: '50 sets gelogd mét RPE.', test: (a) => a.rpeSets >= 50 },
  { id: 'all5', icon: '5', name: 'Allrounder', desc: 'Alle 5 compounds in één week.', test: (a) => a.allroundWeek },
  { id: 'ci7', icon: '7', name: 'Dagelijks melden', desc: '7 dagen op rij een check-in.', test: (a) => a.checkinStreakMax >= 7 },
  { id: 'rest', icon: 'Z', name: 'Herstel eerst', desc: 'Lage readiness → rustdag genomen.', test: (a) => a.restDays >= 1 },
  { id: 'heat4', icon: '★', name: 'Vier weken heet', desc: '4 weken op rij ≥ 2 sessies.', test: (a) => a.weekStreakMax >= 4 },
  { id: 'heat12', icon: '★★', name: 'Seizoen', desc: '12 weken op rij ≥ 2 sessies.', test: (a) => a.weekStreakMax >= 12 },
];

/** Weekmissies voor een week (maandag-ISO). Fase-afhankelijk. */
function missionsFor(wk, ctx) {
  const { sessions, checkins, phase } = ctx;
  const doneSets = sessions.flatMap((s) => s.exercises.flatMap((e) => e.sets.filter((x) => x.done !== false && x.reps)));
  const trained = new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exId)));
  const list = [
    { id: 'm3', name: '3 sessies', goal: 3, have: sessions.length },
    { id: 'mci', name: '4 check-ins', goal: 4, have: checkins.length },
    { id: 'mrpe', name: 'RPE bij elke set', goal: 1, have: doneSets.length && doneSets.every((x) => x.rpe) ? 1 : 0,
      note: doneSets.length ? `${doneSets.filter((x) => x.rpe).length}/${doneSets.length} sets` : 'nog geen sets' },
  ];
  if (phase === 2) {
    list.push({ id: 'mbw', name: '5× gewicht gewogen', goal: 5, have: checkins.filter((c) => c.bodyweight).length });
  } else {
    list.push({ id: 'm5c', name: 'Alle 5 compounds', goal: 5, have: COMPOUND_IDS.filter((id) => trained.has(id)).length });
  }
  return list.map((m) => ({ ...m, week: wk, done: m.have >= m.goal }));
}

const addDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Volledige game-state uit de app-state.
 * @returns {{ xp, level, rank, nextRank, levelStart, levelEnd, heat, stars, missions, badges, feed }}
 */
export function gamify(state) {
  const today = todayISO();
  const thisWeek = weekKey(today);
  const sessions = finishedSessions(state).slice().sort((a, b) => (a.date === b.date ? (a.finishedAt < b.finishedAt ? -1 : 1) : a.date < b.date ? -1 : 1));
  const checkins = state.checkins.slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  const sessionDates = new Set(sessions.map((s) => s.date));

  // Events op datum; check-ins vóór sessies op dezelfde dag.
  const events = [
    ...checkins.map((c) => ({ date: c.date, order: 0, type: 'checkin', c })),
    ...sessions.map((s, i) => ({ date: s.date, order: 1 + i, type: 'session', s })),
  ].sort((a, b) => (a.date === b.date ? a.order - b.order : a.date < b.date ? -1 : 1));

  const a = {
    sessions: 0, totalVol: 0, bestSessionVol: 0, best: {}, coolPRs: 0, rpeSets: 0,
    allroundWeek: false, checkinStreakMax: 0, restDays: 0, weekStreakMax: 0,
  };
  const weekTrained = new Map();
  const unlocked = {};
  const feed = [];
  let xp = 0;
  let ciStreak = 0, lastCi = null;

  const award = (date, amount, label) => { xp += amount; feed.push({ date, xp: amount, label }); };
  const checkBadges = (date) => {
    for (const b of BADGES) if (!unlocked[b.id] && b.test(a)) unlocked[b.id] = date;
  };

  for (const ev of events) {
    if (ev.type === 'checkin') {
      const c = ev.c;
      let gain = XP.checkin + (c.bodyweight ? XP.bodyweight : 0);
      const r = readiness(c);
      const rest = r != null && r < 45 && c.date < today && !sessionDates.has(c.date);
      if (rest) { gain += XP.restDay; a.restDays++; }
      award(c.date, gain, rest ? 'Check-in + slimme rustdag' : 'Check-in');
      ciStreak = lastCi && addDays(lastCi, 1) === c.date ? ciStreak + 1 : 1;
      lastCi = c.date;
      a.checkinStreakMax = Math.max(a.checkinStreakMax, ciStreak);
    } else {
      const s = ev.s;
      let gain = XP.session, prs = [], vol = 0;
      for (const e of s.exercises) {
        const st = entryStats(e, false);
        vol += st.volume;
        const sets = e.sets.filter((x) => x.kg != null && x.reps);
        gain += sets.length * XP.set;
        const withRpe = sets.filter((x) => x.rpe).length;
        gain += withRpe * XP.rpeLogged;
        a.rpeSets += withRpe;

        const key = `${e.exId}|${e.variant || ''}`;
        const prev = a.best[key] || 0;
        if (st.e1rm > prev) {
          const topRpe = st.topSet?.rpe;
          // Eerste keer telt niet als PR; RPE ≥ 9,5 levert geen bonus (geen PR-jacht).
          if (prev > 0 && (topRpe == null || topRpe <= 9)) {
            prs.push(e.exId);
            if (topRpe != null && topRpe <= 8) a.coolPRs++;
          }
          a.best[key] = st.e1rm;
        }
        const wk = weekKey(s.date);
        if (!weekTrained.has(wk)) weekTrained.set(wk, new Set());
        weekTrained.get(wk).add(e.exId);
        if (COMPOUND_IDS.every((id) => weekTrained.get(wk).has(id))) a.allroundWeek = true;
      }
      gain += prs.length * XP.pr;
      a.sessions++;
      a.totalVol += vol;
      a.bestSessionVol = Math.max(a.bestSessionVol, vol);
      award(s.date, gain, `${s.name || 'Training'}${prs.length ? ` · ${prs.length} PR` : ''}`);
    }
    checkBadges(ev.date);
  }

  // Heat: aaneengesloten weken met ≥ 2 sessies. De lopende week breekt de streak niet (nog niet voorbij).
  const perWeek = new Map();
  for (const s of sessions) perWeek.set(weekKey(s.date), (perWeek.get(weekKey(s.date)) || 0) + 1);
  const weeks = [...perWeek.keys()].sort();
  let run = 0, prevWk = null;
  for (const wk of weeks) {
    if (perWeek.get(wk) >= 2) {
      run = prevWk && addDays(prevWk, 7) === wk ? run + 1 : 1;
      prevWk = wk;
      a.weekStreakMax = Math.max(a.weekStreakMax, run);
      checkBadges(addDays(wk, 6) < today ? addDays(wk, 6) : today);
    }
  }
  let heat = 0;
  {
    let wk = (perWeek.get(thisWeek) || 0) >= 2 ? thisWeek : addDays(thisWeek, -7);
    while ((perWeek.get(wk) || 0) >= 2) { heat++; wk = addDays(wk, -7); }
  }

  // Weekmissies: alle weken met activiteit (ook historie) leveren XP op; deze week tonen.
  const allWeeks = new Set([...sessions.map((s) => weekKey(s.date)), ...checkins.map((c) => weekKey(c.date)), thisWeek]);
  let current = [];
  for (const wk of [...allWeeks].sort()) {
    const ws = sessions.filter((s) => weekKey(s.date) === wk);
    const wc = checkins.filter((c) => weekKey(c.date) === wk);
    const phase = ws.length ? ws[ws.length - 1].phase || state.settings.phase : state.settings.phase;
    const ms = missionsFor(wk, { sessions: ws, checkins: wc, phase: wk === thisWeek ? state.settings.phase : phase });
    for (const m of ms) if (m.done) award(addDays(wk, 6) < today ? addDays(wk, 6) : today, XP.mission, `Missie: ${m.name}`);
    if (wk === thisWeek) current = ms;
  }

  const level = levelFor(xp);
  const rank = rankFor(level);
  const nextRank = RANKS.find((r) => r.level > level) || null;
  const weekSessions = perWeek.get(thisWeek) || 0;
  const weekCheckins = checkins.filter((c) => weekKey(c.date) === thisWeek).length;
  // Sterren (0–5): activiteit deze week. Sessies tellen tot 3, check-ins geven er max 2 bij.
  const stars = Math.min(5, Math.min(weekSessions, 3) + Math.min(Math.floor(weekCheckins / 2), 2));

  return {
    xp, level, rank, nextRank,
    levelStart: xpForLevel(level), levelEnd: xpForLevel(level + 1),
    heat, stars,
    missions: current,
    badges: BADGES.map(({ test, ...b }) => ({ ...b, unlocked: unlocked[b.id] || null })),
    feed: feed.sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 12),
    totals: { sessions: a.sessions, volume: a.totalVol, ciStreakMax: a.checkinStreakMax, weekStreakMax: a.weekStreakMax },
  };
}

/** Wat is er nieuw tussen twee gamify()-resultaten? Voor level-up/badge-meldingen. */
export function diffGame(before, after) {
  if (!before) return [];
  const out = [];
  if (after.level > before.level) {
    const rankUp = after.rank.name !== before.rank.name;
    out.push({ level: 'hype', text: rankUp ? `NIEUWE RANG: ${after.rank.name.toUpperCase()} · Lvl ${after.level}` : `LEVEL UP · Lvl ${after.level} ${after.rank.name}` });
  }
  const had = new Set(before.badges.filter((b) => b.unlocked).map((b) => b.id));
  for (const b of after.badges) if (b.unlocked && !had.has(b.id)) out.push({ level: 'hype', text: `BADGE: ${b.name} — ${b.desc}` });
  const doneBefore = new Set(before.missions.filter((m) => m.done).map((m) => m.id));
  for (const m of after.missions) if (m.done && !doneBefore.has(m.id)) out.push({ level: 'hype', text: `MISSIE VOLTOOID: ${m.name} +${XP.mission} XP` });
  return out;
}
