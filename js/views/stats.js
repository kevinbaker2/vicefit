// View 2: Stats & progressie.

import { e1rmHistory, weeklyVolume, weekKey, readiness, fmtKg, fmtNum, fmtDate, sessionVolume } from '../calc.js';
import { finishedSessions, todayISO } from '../store.js';
import { esc, lineChart, barChart, statBar } from '../ui.js';

const shortDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'numeric' });

export default {
  id: 'stats',
  label: 'Stats',
  state: { variantFilter: {} },

  render(ctx) {
    const state = ctx.store.get();
    const sessions = finishedSessions(state);
    const thisWeek = weekKey(todayISO());
    const weekSessions = sessions.filter((s) => weekKey(s.date) === thisWeek);
    const weekVol = weekSessions.reduce((n, s) => n + sessionVolume(s), 0);
    const weights = state.checkins.filter((c) => c.bodyweight).slice(-30);
    const lastW = weights[weights.length - 1];
    const firstW = weights[0];
    const recentCheckins = state.checkins.slice(-14);

    const tiles = `
    <section class="tiles">
      <div class="tile"><small>SESSIES</small><b>${sessions.length}</b><span>${weekSessions.length} deze week</span></div>
      <div class="tile"><small>VOLUME WK</small><b>${fmtNum(weekVol)}</b><span>kg</span></div>
      <div class="tile"><small>GEWICHT</small><b>${lastW ? fmtKg(lastW.bodyweight) : '–'}</b>
        <span>${lastW && firstW && lastW !== firstW ? `${lastW.bodyweight - firstW.bodyweight >= 0 ? '+' : ''}${fmtKg((lastW.bodyweight - firstW.bodyweight).toFixed(1))} kg` : 'kg'}</span></div>
    </section>`;

    const lifts = ctx.store.allExercises().map((def) => liftCard(this, ctx, state, def)).filter(Boolean).join('');

    return `
    ${tiles}
    <section class="card">
      <div class="card-head"><h3>Volume per week</h3><span class="muted small">kg × reps, 8 weken</span></div>
      ${barChart(weeklyVolume(state, 8).map((w) => ({ label: shortDate(w.week), value: w.volume })), { unit: ' kg' })}
    </section>

    <div class="section-label">GESCHATTE 1RM</div>
    ${lifts || '<section class="card"><p class="muted">Rond een sessie af om je e1RM-trends te zien.</p></section>'}

    <section class="card">
      <div class="card-head"><h3>Lichaamsgewicht</h3><span class="muted small">laatste ${weights.length} metingen</span></div>
      ${lineChart(weights.map((c) => ({ label: shortDate(c.date), value: c.bodyweight })), { color: 'var(--orange)', unit: ' kg' })}
    </section>

    <section class="card">
      <div class="card-head"><h3>Herstel</h3><span class="muted small">readiness, 14 dagen</span></div>
      ${lineChart(recentCheckins.map((c) => ({ label: shortDate(c.date), value: readiness(c) })), { color: 'var(--pink)' })}
      ${recentCheckins.slice(-5).reverse().map((c) => `
        <div class="mini-row"><span>${fmtDate(c.date)}</span>${statBar(readiness(c) / 100, readiness(c) < 45 ? 'warn' : '')}<b>${readiness(c)}</b></div>`).join('')}
    </section>`;
  },

  onClick(action, el, ctx) {
    if (action === 'stats-variant') {
      this.state.variantFilter[el.dataset.id] = el.dataset.variant;
      ctx.rerender();
    }
  },
};

function liftCard(view, ctx, state, def) {
  const all = e1rmHistory(state, def.id);
  if (!all.length) return '';
  let variant = null;
  if (def.variants) {
    variant = view.state.variantFilter[def.id] || all[all.length - 1].variant || def.defaultVariant;
  }
  const hist = variant ? all.filter((h) => h.variant === variant) : all;
  const best = hist.reduce((m, h) => Math.max(m, h.e1rm), 0);
  const last = hist[hist.length - 1];
  const first = hist[0];
  const delta = last && first ? last.e1rm - first.e1rm : 0;

  const toggle = def.variants
    ? `<div class="seg sm">${Object.entries(def.variants).map(([k, v]) =>
        `<button class="${variant === k ? 'on' : ''}" data-action="stats-variant" data-id="${def.id}" data-variant="${k}">${v.label}</button>`).join('')}</div>`
    : '';

  return `
  <section class="card lift">
    <div class="row between">
      <div class="row gap"><span class="badge">${esc(def.short)}</span><h3>${esc(def.name)}</h3></div>
      ${toggle}
    </div>
    ${hist.length ? `
      <div class="lift-nums">
        <div><small>LAATST</small><b>${fmtKg(Math.round(last.e1rm))}</b><span>kg</span></div>
        <div><small>BEST</small><b>${fmtKg(Math.round(best))}</b><span>kg</span></div>
        <div><small>TREND</small><b class="${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${fmtKg(Math.round(delta * 10) / 10)}</b><span>kg</span></div>
      </div>
      ${variant === 'dumbbell' ? '<p class="muted small">Dumbbell e1RM = totaal van beide dumbbells.</p>' : ''}
      ${lineChart(hist.slice(-20).map((h) => ({ label: shortDate(h.date), value: Math.round(h.e1rm) })), { unit: ' kg' })}`
      : '<p class="muted small">Geen data voor deze uitvoering.</p>'}
  </section>`;
}
