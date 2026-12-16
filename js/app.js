// Bootstrap: store, router, HUD (header + Gem), event-delegatie, service worker.

import { APP_NAME, PHASES } from './config.js';
import { createStore, localStorageAdapter } from './store.js';
import { coachMessages } from './coach.js';
import { readiness } from './calc.js';
import { toast } from './ui.js';
import { buildHistoryImport, HISTORY_ID } from './history.js';
import training from './views/training.js';
import stats from './views/stats.js';
import checkin from './views/checkin.js';
import backup from './views/backup.js';

const VIEWS = { training, stats, checkin, backup };
const store = createStore(localStorageAdapter);

let current = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'training';
let gemIndex = 0;
let deferredInstall = null;

const $view = document.getElementById('view');

const ctx = {
  store,
  toast,
  go,
  rerender: renderView,
  refreshHud: renderHud,
  installPrompt: () => deferredInstall,
};

/* ---------- Router ---------- */

function go(id) {
  if (!VIEWS[id]) return;
  current = id;
  history.replaceState(null, '', '#' + id);
  render();
  window.scrollTo({ top: 0 });
}

function render() {
  renderHud();
  renderView();
}

function renderView() {
  $view.innerHTML = VIEWS[current].render(ctx);
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => {
    const on = b.dataset.tab === current;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
}

/* ---------- HUD ---------- */

function renderHud() {
  const state = store.get();
  const phase = PHASES[state.settings.phase];
  const c = store.checkinFor();
  const r = readiness(c);
  const session = store.activeSession();

  document.getElementById('hud-phase').textContent = phase.short;
  document.getElementById('hud-phase').dataset.phase = phase.id;
  document.getElementById('hud-date').textContent = new Date().toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
  document.getElementById('hud-ready').innerHTML = r == null ? '<small>RDY</small>–' : `<small>RDY</small>${r}`;
  document.getElementById('hud-ready').className = 'hud-chip ' + (r == null ? '' : r < 45 ? 'warn' : r >= 75 ? 'good' : '');
  document.getElementById('hud-live').hidden = !session;

  const msgs = coachMessages(state, session, c);
  if (gemIndex >= msgs.length) gemIndex = 0;
  const m = msgs[gemIndex];
  const gem = document.getElementById('gem');
  gem.dataset.level = m.level;
  document.getElementById('gem-text').textContent = m.text;
  document.getElementById('gem-count').textContent = msgs.length > 1 ? `${gemIndex + 1}/${msgs.length}` : '';
  const jump = document.getElementById('gem-jump');
  jump.hidden = !m.to || m.to === current;
  jump.dataset.to = m.to || '';
}

/* ---------- Events (delegatie: één listener per type) ---------- */

document.addEventListener('click', (ev) => {
  const tab = ev.target.closest('[data-tab]');
  if (tab) return go(tab.dataset.tab);

  if (ev.target.closest('#gem-jump')) return go(document.getElementById('gem-jump').dataset.to);
  if (ev.target.closest('#gem')) { gemIndex++; return renderHud(); }

  const el = ev.target.closest('[data-action]');
  if (el && $view.contains(el) && !el.disabled) VIEWS[current].onClick?.(el.dataset.action, el, ctx, ev);
});

$view.addEventListener('input', (ev) => VIEWS[current].onInput?.(ev.target, ctx, ev));
$view.addEventListener('change', (ev) => VIEWS[current].onChange?.(ev.target, ctx, ev));

// Enter in invoerveld → naar volgend veld (snel loggen op telefoon)
$view.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || ev.target.tagName !== 'INPUT') return;
  const fields = [...$view.querySelectorAll('input:not([disabled]):not([type=range]):not([type=file]), select')];
  const next = fields[fields.indexOf(ev.target) + 1];
  if (next) { ev.preventDefault(); next.focus(); }
});

store.subscribe(() => { gemIndex = 0; render(); });
window.addEventListener('hashchange', () => go(location.hash.slice(1)));

/* ---------- PWA ---------- */

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (current === 'backup') renderView();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW-registratie mislukt', e));
}

// Vraag persistente opslag aan zodat de browser localStorage niet zomaar opruimt.
navigator.storage?.persist?.();

document.title = APP_NAME;

// Eenmalig: historisch log (sep–dec 2026) samenvoegen. Vaste ids → nooit dubbel.
if (!store.get().settings.historyImported) {
  store.importJSON(buildHistoryImport(), 'merge');
  store.setSetting('historyImported', HISTORY_ID);
}

render();
// Voor debuggen in de console:
window.vicefit = { store };
