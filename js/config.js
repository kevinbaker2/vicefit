// Statische configuratie: oefeningen, fases, check-in opties.
// Alles wat "data over het domein" is staat hier, zodat views en logica generiek blijven.

export const SCHEMA_VERSION = 1;
export const APP_NAME = 'VICE//FIT';

/**
 * Basis-compounds.
 * increment: standaard gewichtsstap (kg) voor progressie.
 * lower: onderlichaam (mag bij lage RPE grotere stap nemen).
 * variants: optionele uitvoeringen. perHand=true betekent: ingevoerd gewicht is per dumbbell.
 */
export const COMPOUNDS = [
  { id: 'squat', name: 'Back Squat', short: 'SQ', increment: 2.5, bigIncrement: 5, lower: true },
  {
    id: 'row', name: 'Row', short: 'ROW', increment: 2.5, lower: false,
    variants: {
      barbell: { label: 'Barbell', perHand: false, increment: 2.5 },
      dumbbell: { label: 'Dumbbells', perHand: true, increment: 2 },
    },
    defaultVariant: 'barbell',
  },
  {
    id: 'bench', name: 'Bench Press', short: 'BP', increment: 2.5, lower: false,
    variants: {
      barbell: { label: 'Barbell', perHand: false, increment: 2.5 },
      dumbbell: { label: 'Dumbbells', perHand: true, increment: 2 }, // stap per dumbbell
    },
    defaultVariant: 'barbell',
  },
  { id: 'deadlift', name: 'Deadlift', short: 'DL', increment: 2.5, bigIncrement: 5, lower: true },
  {
    id: 'ohp', name: 'Overhead Press', short: 'OHP', increment: 1.25, lower: false,
    variants: {
      barbell: { label: 'Barbell', perHand: false, increment: 1.25 },
      dumbbell: { label: 'Dumbbells', perHand: true, increment: 1 },
    },
    defaultVariant: 'barbell',
  },
];

export const PHASES = {
  1: {
    id: 1,
    name: 'Fase 1: Herstel & Krachtbasis',
    tag: 'ONDERHOUD',
    short: 'F1 · HERSTEL',
    // Maximale RPE waarbij we nog progressie in gewicht voorstellen.
    progressRpe: 8,
    note: 'Calorieën op onderhoud. Herstel eerst, kracht rustig opbouwen.',
  },
  2: {
    id: 2,
    name: 'Fase 2: Lean Cut',
    tag: 'JANUARI',
    short: 'F2 · LEAN CUT',
    progressRpe: 7.5,
    note: 'Licht tekort. Doel: compound-kracht behouden, rustig vetverlies.',
  },
};

export const RPE_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export const PAIN_AREAS = ['Schouder', 'Nek', 'Onderrug', 'Elleboog', 'Pols', 'Heup', 'Knie'];

/** Welke spieren/gebieden belasten de compounds (voor coach-waarschuwingen). */
export const STRESS_MAP = {
  squat: ['Knie', 'Heup', 'Onderrug'],
  row: ['Onderrug', 'Elleboog'],
  bench: ['Schouder', 'Elleboog', 'Pols'],
  deadlift: ['Onderrug', 'Heup'],
  ohp: ['Schouder', 'Nek', 'Elleboog', 'Pols'],
};
