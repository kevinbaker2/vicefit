// Historische trainingen (sep–dec 2026), omgezet uit het handgeschreven log.
// Wordt bij de eerste start automatisch samengevoegd (idempotent: vaste ids), of via Back-up → "Historie laden".
//
// Notatie: [oefening-id, variant, [[kg, reps], ...]]
//   variant 'dumbbell' = kg PER HAND (volume/e1RM rekenen met 2×). null = stang/kabel/machine.
// Aannames bij het omzetten:
//   - Dumbbell-gewichten zonder "per kant" boven 40 kg zijn als totaal gelezen (50 kg → 25 kg per hand).
//   - "Overhead Press 30 kg" (ca. 15 sep) = 2 × 15 kg dumbbells.
//   - Twee sessies zonder datum zijn geschat op 15 en 18 sep (tussen 8 en 22 sep in het log).
//   - DB Romanian Deadlift 1 dec: gewicht niet gelogd, doelgewicht 16 kg aangenomen.
//   - Geen RPE gelogd → leeg. e1RM rekent dan alleen met reps (voorzichtige schatting).

export const HISTORY_ID = 'log-2026-sep-dec';

const CUSTOM = [
  { id: 'c_incline_db', name: 'Incline DB Press', short: 'INC', perHand: true },
  { id: 'c_latpd', name: 'Lat Pulldown', short: 'LAT' },
  { id: 'c_lateral', name: 'DB Lateral Raise', short: 'LR', perHand: true },
  { id: 'c_curl', name: 'DB Bicep Curl', short: 'CURL', perHand: true },
  { id: 'c_pushdown', name: 'Triceps Rope Pushdown', short: 'TRI' },
  { id: 'c_facepull', name: 'Face Pull', short: 'FP' },
  { id: 'c_bss', name: 'Bulgarian Split Squat', short: 'BSS', perHand: true },
  { id: 'c_incline_fly', name: 'Incline DB Fly', short: 'FLY', perHand: true },
  { id: 'c_legext', name: 'Leg Extension', short: 'LEXT' },
  { id: 'c_rdl', name: 'Romanian Deadlift', short: 'RDL' },
  { id: 'c_db_rdl', name: 'DB Romanian Deadlift', short: 'DRDL', perHand: true },
  { id: 'c_cable_curl', name: 'Cable Curl', short: 'CC' },
  { id: 'c_tri_ext', name: 'Triceps Extension', short: 'TEXT' },
].map((c) => ({ increment: c.perHand ? 1 : 2.5, lower: false, perHand: false, ...c }));

const x = (kg, ...reps) => reps.map((r) => [kg, r]);
const DB = 'dumbbell';

const LOG = [
  { date: '2026-09-02', name: 'Full body', ex: [
    ['squat', null, x(60, 10, 10, 10)],
    ['bench', DB, [[25, 10], [27.5, 10], [27.5, 5]]],
    ['c_latpd', null, [[60, 10], [70, 10], [75, 10]]],
    ['ohp', DB, x(15, 10, 10, 4)],
    ['c_facepull', null, x(10, 10, 10, 10)],
  ] },
  { date: '2026-09-08', name: 'Full body', ex: [
    ['deadlift', null, [[80, 10], [90, 10], [90, 10]]],
    ['c_incline_db', DB, x(20, 10, 10, 8)],
    ['row', DB, x(20, 12, 10, 8)],
    ['c_lateral', DB, x(7, 13, 10, 9)],
    ['c_curl', DB, x(10, 12, 8, 5)],
    ['c_pushdown', null, x(20.4, 12, 10, 8)],
  ] },
  { date: '2026-09-15', name: 'Lower + press', notes: 'Datum geschat (niet in log).', ex: [
    ['squat', null, x(60, 10, 10, 10)],
    ['ohp', DB, x(15, 10, 10, 10)],
    ['c_rdl', null, x(80, 10, 10, 9)],
    ['c_latpd', null, x(39, 12, 10, 9)],
  ] },
  { date: '2026-09-18', name: 'Upper hypertrofie', notes: 'Datum geschat (niet in log).', ex: [
    ['c_incline_db', DB, x(25, 12, 10, 6)],
    ['row', DB, x(16, 11, 11, 9)],
    ['c_lateral', DB, x(7, 12, 10, 9)],
    ['c_facepull', null, x(9.1, 15, 13, 11)],
    ['c_cable_curl', null, [[9.1, 13], [11.3, 15], [11.3, 11]]],
    ['c_tri_ext', null, [[9.1, 15], [11.3, 15], [11.3, 15]]],
  ] },
  { date: '2026-09-22', name: 'Full body', ex: [
    ['squat', null, x(70, 9, 8)],
    ['ohp', DB, x(16, 10, 10, 8)],
    ['c_latpd', null, x(45, 12, 10, 10)],
    ['c_legext', null, x(32, 12, 10, 10)],
  ] },
  { date: '2026-09-27', name: 'Full body', ex: [
    ['c_incline_db', DB, [[20, 10], [22, 10], [22, 9]]],
    ['c_bss', DB, x(16, 10, 8, 8)],
    ['c_latpd', null, [[59, 11], [59, 7], [52, 7]]],
    ['c_lateral', DB, x(7, 12, 12, 10)],
    ['c_curl', DB, x(8, 13, 10, 8)],
  ] },
  { date: '2026-09-29', name: 'Pull + press', ex: [
    ['deadlift', null, x(100, 8, 8, 6)],
    ['ohp', DB, x(18, 10, 9, 7)],
    ['row', DB, x(22, 10, 8, 6)],
    ['c_incline_fly', DB, x(12, 10, 10, 6)],
    ['c_pushdown', null, [[22.7, 9], [20.4, 8], [20.4, 8]]],
  ] },
  { date: '2026-10-13', name: 'Zware basis', notes: 'Deadlift: trap bar of barbell. OHP: incline DB press.', ex: [
    ['deadlift', null, [[110, 5], [110, 5], [115, 5], [115, 5]]],
    ['bench', 'barbell', [[60, 6], [60, 5], [55, 6], [55, 6]]],
    ['c_bss', DB, x(18, 8, 8)],
    ['row', DB, x(20, 10, 10)],
    ['ohp', DB, x(14, 12, 12, 10)],
  ] },
  { date: '2026-10-18', name: 'Upper push & pull', ex: [
    ['bench', DB, [[22, 12], [24, 8], [24, 8], [24, 6]]],
    ['row', DB, x(20, 10, 10, 9, 7)],
    ['ohp', DB, x(14, 12, 10, 8)],
    ['c_latpd', null, [[39, 15], [45, 10], [45, 8]]],
    ['c_curl', DB, x(9, 12, 10, 8)],
    ['c_pushdown', null, x(13.6, 12, 10, 8)],
  ] },
  { date: '2026-10-27', name: 'Upper push & pull', ex: [
    ['bench', DB, x(22, 12, 10, 10, 8)],
    ['row', DB, x(20, 10, 10, 8, 8)],
    ['ohp', DB, x(14, 12, 10, 9)],
    ['c_curl', DB, x(9, 15, 12, 7)],
    ['c_pushdown', null, x(15.9, 15, 12, 10)],
    ['c_lateral', DB, x(7, 12, 10, 9)],
  ] },
  { date: '2026-11-03', name: 'Upper push & pull', ex: [
    ['bench', DB, x(24, 10, 10, 9, 9)],
    ['row', DB, x(20, 10, 10, 10, 9)],
    ['ohp', DB, x(14, 12, 12, 9)],
    ['c_latpd', null, x(47, 12, 12, 12)],
    ['c_curl', DB, x(9, 12, 8, 8)],
    ['c_pushdown', null, x(18.1, 11, 12, 10)],
    ['c_lateral', DB, x(8, 10, 8, 8)],
  ] },
  { date: '2026-11-10', name: 'Upper push & pull', ex: [
    ['bench', DB, x(24, 12, 10, 9, 8)],
    ['row', DB, x(20, 10, 10, 10, 10)],
    ['ohp', DB, x(14, 12, 12, 10)],
    ['c_latpd', null, x(54, 10, 8, 6)],
    ['c_curl', DB, x(9, 12, 10, 9)],
    ['c_pushdown', null, x(18.1, 11, 11, 9)],
    ['c_lateral', DB, x(8, 10, 10, 8)],
  ] },
  { date: '2026-11-17', name: 'Upper push & pull', ex: [
    ['bench', DB, x(22, 10, 10, 10)],
    ['ohp', DB, x(14, 10, 10, 10)],
    ['c_latpd', null, x(47, 12, 12, 12)],
    ['c_curl', DB, x(9, 12, 8, 8)],
    ['c_pushdown', null, x(18.1, 11, 12, 10)],
    ['c_lateral', DB, x(8, 10, 8, 8)],
  ] },
  { date: '2026-12-01', name: 'Full body', notes: 'Bench gelogd als 50/60 kg → gelezen als totaal (25/30 per hand). DB RDL: 16 kg aangenomen.', ex: [
    ['bench', DB, [[25, 12], [30, 7], [30, 6]]],
    ['row', DB, x(14, 10, 10, 10)],
    ['squat', null, x(60, 8, 8, 8)],
    ['c_db_rdl', DB, x(16, 10, 10, 10)],
    ['c_curl', DB, x(9, 15, 12, 10)],
  ] },
];

/** Bouwt een import-object in hetzelfde formaat als een JSON-back-up. */
export function buildHistoryImport() {
  const sessions = LOG.map((s) => ({
    id: `hist-${s.date}`,
    date: s.date,
    name: s.name,
    phase: 1,
    startedAt: `${s.date}T12:00:00.000Z`,
    finishedAt: `${s.date}T13:00:00.000Z`,
    notes: s.notes || '',
    source: HISTORY_ID,
    exercises: s.ex.map(([exId, variant, sets], i) => ({
      uid: `hist-${s.date}-${i}`,
      exId,
      variant,
      sets: sets.map(([kg, reps]) => ({ kg, reps, rpe: null, done: true })),
    })),
  }));
  return { sessions, checkins: [], customExercises: CUSTOM };
}
