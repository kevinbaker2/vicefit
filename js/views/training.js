// View 1: Actieve training / compounds.

import { COMPOUNDS, RPE_OPTIONS } from '../config.js';
import { entryStats, suggestNext, sessionVolume, totalLoad, fmtKg, fmtNum, fmtDate } from '../calc.js';
import { lastPerformance, finishedSessions } from '../store.js';
import { esc, parseNum, copyText } from '../ui.js';
import { buildSummary } from '../summary.js';

const SUGGEST_ICON = { up: '▲', reps: '＋', hold: '■', down: '▼', new: '◆' };

export default {
  id: 'training',
  label: 'Training',

  render(ctx) {
    const session = ctx.store.activeSession();
    return session ? renderActive(ctx, session) : renderIdle(ctx);
  },

  onClick(action, el, ctx) {
    const { store } = ctx;
    const card = el.closest('[data-ex]');
    const exUid = card?.dataset.ex;
    const i = el.dataset.i != null ? Number(el.dataset.i) : null;

    switch (action) {
      case 'start-all':
      case 'start-empty': {
        const name = document.getElementById('session-name')?.value.trim() || defaultName();
        store.startSession(name, action === 'start-all' ? COMPOUNDS.map((c) => c.id) : []);
        ctx.toast('Sessie gestart. Let\'s go.');
        break;
      }
      case 'add-ex': store.addExercise(el.dataset.id); break;
      case 'add-custom': {
        const input = document.getElementById('custom-name');
        const name = input.value.trim();
        if (!name) return ctx.toast('Geef de oefening een naam.', 'warn');
        const ex = store.addCustomExercise(name, document.getElementById('custom-perhand').checked);
        store.addExercise(ex.id);
        break;
      }
      case 'remove-ex':
        if (confirm('Oefening uit deze sessie verwijderen?')) store.removeExercise(exUid);
        break;
      case 'variant': store.setVariant(exUid, el.dataset.variant); break;
      case 'add-set': store.addSet(exUid); break;
      case 'remove-set': {
        const entry = store.findEntry(exUid);
        store.removeSet(exUid, entry.sets.length - 1);
        break;
      }
      case 'toggle-set': {
        const set = store.findEntry(exUid).sets[i];
        if (!set.done && (set.kg == null || !set.reps)) return ctx.toast('Vul eerst kg en reps in.', 'warn');
        if (!set.done && !set.rpe) ctx.toast('Tip: log ook je RPE — daar stuurt Gem op.', 'info');
        store.toggleSet(exUid, i);
        break;
      }
      case 'apply-suggestion': {
        const entry = store.findEntry(exUid);
        const kg = parseNum(el.dataset.kg), reps = parseNum(el.dataset.reps);
        entry.sets.forEach((s, idx) => { if (!s.done) store.updateSet(exUid, idx, { kg, reps }); });
        store.updateSet(exUid, 0, {}, false); // één re-render
        ctx.toast('Suggestie toegepast op open sets.');
        break;
      }
      case 'finish': {
        const open = store.activeSession().exercises.some((e) => e.sets.some((s) => !s.done && s.kg != null && s.reps));
        if (open && !confirm('Er staan nog niet-afgevinkte sets. Die worden niet opgeslagen. Afronden?')) return;
        const s = store.finishSession();
        ctx.toast(s?.exercises.length ? `Mission passed. ${fmtNum(sessionVolume(s))} kg volume.` : 'Lege sessie verwijderd.', 'hype');
        break;
      }
      case 'discard':
        if (confirm('Hele sessie weggooien?')) store.discardSession();
        break;
      case 'delete-session':
        if (confirm('Deze sessie definitief verwijderen?')) store.deleteSession(el.dataset.id);
        break;
      case 'copy-summary':
        copyText(buildSummary(store.get(), store.exerciseDef)).then((ok) =>
          ctx.toast(ok ? 'Samenvatting gekopieerd — plak hem bij je coach.' : 'Kopiëren mislukt.', ok ? 'ok' : 'warn'));
        break;
    }
  },

  onInput(el, ctx) {
    const card = el.closest('[data-ex]');
    if (el.id === 'session-notes') return ctx.store.setSessionNotes(el.value);
    if (!card || el.dataset.field == null) return;
    const exUid = card.dataset.ex;
    const i = Number(el.dataset.i);
    const value = parseNum(el.value);
    ctx.store.updateSet(exUid, i, { [el.dataset.field]: value });
    refreshCardStats(ctx, card, exUid);
  },

  onChange(el, ctx) {
    // select (RPE) vuurt 'change'; behandel als input
    if (el.tagName === 'SELECT') { this.onInput(el, ctx); ctx.refreshHud(); }
  },
};

/* ---------- Render ---------- */

function defaultName() {
  return `Training ${new Date().toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}`;
}

function renderIdle(ctx) {
  const state = ctx.store.get();
  const recent = finishedSessions(state).slice(-12).reverse();
  return `
  <section class="card hero">
    <div class="eyebrow">NIEUWE MISSIE</div>
    <h2 class="title">Start sessie</h2>
    <label class="field"><span>Naam</span>
      <input id="session-name" type="text" value="${esc(defaultName())}" autocomplete="off">
    </label>
    <div class="row gap">
      <button class="btn primary grow" data-action="start-all">Alle 5 compounds</button>
      <button class="btn ghost" data-action="start-empty">Lege sessie</button>
    </div>
    <p class="muted small">Sets worden voorgevuld met je vorige prestatie. Pas aan, log RPE, vink af.</p>
  </section>

  <section class="card">
    <div class="card-head"><h3>Laatste sessies</h3><span class="muted small">${finishedSessions(state).length} totaal</span></div>
    ${recent.length ? recent.map((s) => sessionRow(ctx, s)).join('') : '<p class="muted">Nog niks gelogd. De stad wacht.</p>'}
  </section>`;
}

function sessionRow(ctx, s) {
  const names = s.exercises.map((e) => ctx.store.exerciseDef(e.exId)?.short || '?').join(' · ');
  return `
  <div class="list-row">
    <div class="grow">
      <div><strong>${esc(s.name)}</strong> <span class="muted small">${fmtDate(s.date)}</span></div>
      <div class="muted small">${esc(names)} · ${fmtNum(sessionVolume(s))} kg</div>
    </div>
    <button class="icon-btn" data-action="delete-session" data-id="${s.id}" aria-label="Verwijder sessie">✕</button>
  </div>`;
}

function renderActive(ctx, session) {
  const { store } = ctx;
  const state = store.get();
  const inSession = new Set(session.exercises.map((e) => e.exId));
  const available = store.allExercises().filter((d) => !inSession.has(d.id));
  const doneSets = session.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const vol = session.exercises.reduce((n, e) => n + entryStats(e).volume, 0);

  return `
  <section class="card session-head">
    <div class="row between">
      <div>
        <div class="eyebrow live"><i class="dot"></i> LIVE · ${fmtDate(session.date)}</div>
        <h2 class="title">${esc(session.name)}</h2>
      </div>
      <div class="hud-num"><b id="live-vol">${fmtNum(vol)}</b><small>kg vol</small></div>
    </div>
    <div class="row gap small muted"><span id="live-sets">${doneSets}</span> sets afgevinkt</div>
  </section>

  ${session.exercises.map((e) => exerciseCard(ctx, state, e)).join('')}

  <section class="card">
    <h3>Oefening toevoegen</h3>
    <div class="chips">
      ${available.map((d) => `<button class="chip" data-action="add-ex" data-id="${d.id}">+ ${esc(d.name)}</button>`).join('') || '<span class="muted small">Alle oefeningen staan erin.</span>'}
    </div>
    <div class="row gap mt">
      <input id="custom-name" type="text" placeholder="Eigen oefening / accessoire" class="grow" autocomplete="off">
      <button class="btn ghost" data-action="add-custom">Voeg toe</button>
    </div>
    <label class="check-label"><input type="checkbox" id="custom-perhand"> Dumbbells (gewicht per hand)</label>
  </section>

  <section class="card">
    <label class="field"><span>Sessie-notities</span>
      <textarea id="session-notes" rows="2" placeholder="Techniek, gevoel, pijntjes…">${esc(session.notes)}</textarea>
    </label>
    <div class="row gap mt">
      <button class="btn primary grow" data-action="finish">Sessie afronden</button>
      <button class="btn ghost" data-action="copy-summary">Kopieer</button>
      <button class="btn danger-ghost" data-action="discard" aria-label="Sessie weggooien">✕</button>
    </div>
  </section>`;
}

function exerciseCard(ctx, state, entry) {
  const def = ctx.store.exerciseDef(entry.exId) || { name: entry.exId, short: '?' };
  const db = entry.variant === 'dumbbell';
  const prev = lastPerformance(state, entry.exId, entry.variant, state.activeSessionId);
  const sug = suggestNext(state, def, entry.variant, ctx.store.checkinFor());
  const st = entryStats(entry);

  const variantToggle = def.variants
    ? `<div class="seg" role="group" aria-label="Uitvoering">
        ${Object.entries(def.variants).map(([k, v]) =>
          `<button class="${entry.variant === k ? 'on' : ''}" data-action="variant" data-variant="${k}">${v.label}</button>`).join('')}
       </div>
       <div class="variant-hint ${db ? 'db' : ''}">${db ? '⚖ Gewicht = <b>per dumbbell</b>. Totaal (2×) staat eronder.' : '⚖ Gewicht = <b>totaal</b> incl. stang.'}</div>`
    : '';

  const prevLine = prev
    ? `<div class="prev"><span class="tag">VORIGE</span> ${prev.sets.map((s) => `${fmtKg(s.kg)}×${s.reps}${s.rpe ? `<sup>@${fmtKg(s.rpe)}</sup>` : ''}`).join(' · ')}
        <span class="muted small">${fmtDate(prev.session.date)}</span></div>`
    : `<div class="prev muted"><span class="tag">VORIGE</span> nog geen data${db ? ' (dumbbell)' : ''}</div>`;

  const sugLine = `
    <div class="suggest ${sug.kind}">
      <span class="sicon">${SUGGEST_ICON[sug.kind]}</span>
      <span class="grow">${esc(sug.text)}</span>
      ${sug.kg != null ? `<button class="mini" data-action="apply-suggestion" data-kg="${sug.kg}" data-reps="${sug.reps}">Pak</button>` : ''}
    </div>`;

  const rows = entry.sets.map((s, i) => `
    <div class="set-row ${s.done ? 'done' : ''}">
      <span class="set-n">${i + 1}</span>
      <div class="cell">
        <input type="text" inputmode="decimal" data-field="kg" data-i="${i}" value="${s.kg ?? ''}" placeholder="kg" aria-label="Gewicht set ${i + 1}" ${s.done ? 'disabled' : ''}>
        ${db ? `<small class="tot" data-tot="${i}">${s.kg ? `= ${fmtKg(totalLoad(s.kg, 'dumbbell'))} kg` : ''}</small>` : ''}
      </div>
      <input type="text" inputmode="numeric" data-field="reps" data-i="${i}" value="${s.reps ?? ''}" placeholder="reps" aria-label="Reps set ${i + 1}" ${s.done ? 'disabled' : ''}>
      <select data-field="rpe" data-i="${i}" aria-label="RPE set ${i + 1}">
        <option value="">RPE</option>
        ${RPE_OPTIONS.map((r) => `<option value="${r}" ${s.rpe === r ? 'selected' : ''}>${fmtKg(r)}</option>`).join('')}
      </select>
      <button class="check ${s.done ? 'on' : ''}" data-action="toggle-set" data-i="${i}" aria-label="Set ${i + 1} afvinken">✓</button>
    </div>`).join('');

  return `
  <section class="card ex-card" data-ex="${entry.uid}">
    <div class="row between">
      <div class="row gap"><span class="badge">${esc(def.short)}</span><h3>${esc(def.name)}</h3></div>
      <button class="icon-btn" data-action="remove-ex" aria-label="Verwijder oefening">✕</button>
    </div>
    ${variantToggle}
    ${prevLine}
    ${sugLine}
    <div class="set-head"><span>#</span><span>KG${db ? ' / DB' : ''}</span><span>REPS</span><span>RPE</span><span></span></div>
    ${rows}
    <div class="row between ex-foot">
      <div class="ex-stats" data-stats>${statsHtml(st)}</div>
      <div class="row gap">
        <button class="mini ghost" data-action="remove-set" ${entry.sets.length < 2 ? 'disabled' : ''}>− set</button>
        <button class="mini" data-action="add-set">+ set</button>
      </div>
    </div>
  </section>`;
}

const statsHtml = (st) => `<span>e1RM <b>${st.e1rm ? fmtKg(Math.round(st.e1rm)) : '–'}</b></span><span>VOL <b>${fmtNum(st.volume)}</b></span>`;

/** Bijwerken zonder re-render, zodat focus in invoervelden blijft. */
function refreshCardStats(ctx, card, exUid) {
  const entry = ctx.store.findEntry(exUid);
  if (!entry) return;
  card.querySelector('[data-stats]').innerHTML = statsHtml(entryStats(entry));
  if (entry.variant === 'dumbbell') {
    entry.sets.forEach((s, i) => {
      const t = card.querySelector(`[data-tot="${i}"]`);
      if (t) t.textContent = s.kg ? `= ${fmtKg(totalLoad(s.kg, 'dumbbell'))} kg` : '';
    });
  }
}
