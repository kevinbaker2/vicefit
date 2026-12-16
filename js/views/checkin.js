// View 3: Dagelijkse check-in, herstel en fase-modus.

import { PHASES, PAIN_AREAS } from '../config.js';
import { readiness, fmtDate } from '../calc.js';
import { todayISO } from '../store.js';
import { esc, parseNum, copyText, statBar } from '../ui.js';
import { buildSummary } from '../summary.js';

export default {
  id: 'checkin',
  label: 'Check-in',

  render(ctx) {
    const state = ctx.store.get();
    const today = todayISO();
    const c = ctx.store.checkinFor(today) || {};
    const prevWeight = [...state.checkins].reverse().find((x) => x.bodyweight && x.date !== today)?.bodyweight;
    const pain = c.pain || {};
    const r = readiness(c.date ? c : null);

    const phaseCards = Object.values(PHASES).map((p) => `
      <button class="phase ${state.settings.phase === p.id ? 'on' : ''}" data-action="phase" data-phase="${p.id}" aria-pressed="${state.settings.phase === p.id}">
        <small>${p.tag}</small><b>${p.name}</b><span>${p.note}</span>
      </button>`).join('');

    return `
    <section class="card">
      <div class="card-head"><h3>Trainingsfase</h3></div>
      <div class="phases">${phaseCards}</div>
    </section>

    <section class="card" id="checkin-form">
      <div class="card-head">
        <h3>Check-in · ${fmtDate(today)}</h3>
        <span class="pill ${c.date ? 'ok' : ''}">${c.date ? 'OPGESLAGEN' : 'NIEUW'}</span>
      </div>

      ${slider('energy', 'Energie', c.energy ?? 6)}
      <div class="row gap">
        <label class="field grow"><span>Slaap (uren)</span>
          <input name="sleepHours" type="text" inputmode="decimal" value="${c.sleepHours ?? ''}" placeholder="7,5"></label>
        <label class="field grow"><span>Lichaamsgewicht (kg)</span>
          <input name="bodyweight" type="text" inputmode="decimal" value="${c.bodyweight ?? ''}" placeholder="${prevWeight ?? '80,0'}"></label>
      </div>
      ${slider('sleepQuality', 'Slaap / herstel', c.sleepQuality ?? 6)}

      <div class="field"><span>Spanning / pijn — tik om aan te zetten</span>
        <div class="chips">
          ${PAIN_AREAS.map((a) => `<button class="chip ${pain[a] > 0 ? 'on warn' : ''}" data-action="pain-toggle" data-area="${a}">${a}</button>`).join('')}
        </div>
        <div id="pain-sliders">
          ${PAIN_AREAS.map((a) => `
            <div class="pain-row ${pain[a] > 0 ? '' : 'hidden'}" data-pain="${a}">
              <span>${a}</span>
              <input type="range" min="1" max="10" step="1" value="${pain[a] || 3}" data-pain-level="${a}">
              <b data-pain-out="${a}">${pain[a] || 3}</b>
            </div>`).join('')}
        </div>
      </div>

      <label class="field"><span>Notitie</span>
        <textarea name="notes" rows="2" placeholder="Stress, voeding, iets opvallends…">${esc(c.notes || '')}</textarea></label>

      <div class="readiness">
        <small>READINESS</small>
        <b id="ready-val">${r ?? '–'}</b>
        <div id="ready-bar">${statBar((r ?? 0) / 100, r != null && r < 45 ? 'warn' : '')}</div>
      </div>

      <div class="row gap mt">
        <button class="btn primary grow" data-action="save-checkin">Opslaan</button>
        <button class="btn ghost" data-action="copy-summary">Kopieer voor coach</button>
      </div>
    </section>`;
  },

  onClick(action, el, ctx) {
    switch (action) {
      case 'phase': {
        const p = Number(el.dataset.phase);
        ctx.store.setPhase(p);
        ctx.toast(p === 2 ? 'Fase 2: Lean Cut. Kracht vasthouden, rustig snijden.' : 'Fase 1: Herstel & krachtbasis.', 'hype');
        break;
      }
      case 'pain-toggle': {
        const on = el.classList.toggle('on');
        el.classList.toggle('warn', on);
        document.querySelector(`[data-pain="${el.dataset.area}"]`).classList.toggle('hidden', !on);
        updateReadiness();
        break;
      }
      case 'save-checkin':
        ctx.store.upsertCheckin(readForm());
        ctx.toast('Check-in opgeslagen. Gem is bijgewerkt.');
        break;
      case 'copy-summary':
        // Eerst opslaan zodat de samenvatting klopt met wat je ziet.
        ctx.store.upsertCheckin(readForm());
        copyText(buildSummary(ctx.store.get(), ctx.store.exerciseDef)).then((ok) =>
          ctx.toast(ok ? 'Training + check-in gekopieerd.' : 'Kopiëren mislukt.', ok ? 'ok' : 'warn'));
        break;
    }
  },

  onInput(el) {
    if (el.dataset.out) document.querySelector(`[data-out-val="${el.dataset.out}"]`).textContent = el.value;
    if (el.dataset.painLevel) document.querySelector(`[data-pain-out="${el.dataset.painLevel}"]`).textContent = el.value;
    updateReadiness();
  },
};

const slider = (name, label, value) => `
  <label class="field slider"><span>${label} <b data-out-val="${name}">${value}</b>/10</span>
    <input name="${name}" type="range" min="1" max="10" step="1" value="${value}" data-out="${name}">
  </label>`;

function readForm() {
  const form = document.getElementById('checkin-form');
  const val = (n) => form.querySelector(`[name="${n}"]`).value;
  const pain = {};
  form.querySelectorAll('.pain-row:not(.hidden)').forEach((row) => {
    pain[row.dataset.pain] = Number(row.querySelector('input').value);
  });
  return {
    date: todayISO(),
    energy: Number(val('energy')),
    sleepQuality: Number(val('sleepQuality')),
    sleepHours: parseNum(val('sleepHours')),
    bodyweight: parseNum(val('bodyweight')),
    pain,
    notes: val('notes').trim(),
  };
}

function updateReadiness() {
  const r = readiness(readForm());
  document.getElementById('ready-val').textContent = r;
  document.getElementById('ready-bar').innerHTML = statBar(r / 100, r < 45 ? 'warn' : '');
}
