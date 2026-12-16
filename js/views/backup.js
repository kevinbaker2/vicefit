// View 4: Back-up, export/import en installatie.

import { finishedSessions, todayISO } from '../store.js';
import { download, copyText } from '../ui.js';
import { buildHistoryImport } from '../history.js';

export default {
  id: 'backup',
  label: 'Back-up',

  render(ctx) {
    const state = ctx.store.get();
    const json = ctx.store.exportJSON();
    const kb = (new Blob([json]).size / 1024).toFixed(1);
    const updated = state.updatedAt ? new Date(state.updatedAt).toLocaleString('nl-NL') : '–';
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

    return `
    <section class="card">
      <div class="card-head"><h3>Opslag</h3><span class="pill ok">LOKAAL</span></div>
      <div class="kv"><span>Sessies</span><b>${finishedSessions(state).length}</b></div>
      <div class="kv"><span>Check-ins</span><b>${state.checkins.length}</b></div>
      <div class="kv"><span>Eigen oefeningen</span><b>${state.customExercises.length}</b></div>
      <div class="kv"><span>Grootte</span><b>${kb} KB</b></div>
      <div class="kv"><span>Laatst gewijzigd</span><b>${updated}</b></div>
      <p class="muted small">Alles staat in deze browser (localStorage). Wis je browserdata of wissel je van telefoon, dan heb je een back-up nodig.</p>
    </section>

    <section class="card">
      <h3>Exporteren</h3>
      <div class="row gap wrap">
        <button class="btn primary grow" data-action="export">Download JSON</button>
        ${navigator.canShare ? '<button class="btn ghost grow" data-action="share">Deel bestand</button>' : ''}
        <button class="btn ghost grow" data-action="copy-json">Kopieer JSON</button>
      </div>
    </section>

    <section class="card">
      <h3>Importeren</h3>
      <div class="seg mb" role="group" aria-label="Importmodus">
        <button class="on" data-action="mode" data-mode="merge">Samenvoegen</button>
        <button data-action="mode" data-mode="replace">Vervangen</button>
      </div>
      <p class="muted small" id="mode-hint">Samenvoegen: nieuwe sessies/check-ins worden toegevoegd, dubbele overschreven.</p>
      <label class="btn ghost file-btn">Kies back-up (.json)
        <input type="file" accept="application/json,.json" id="import-file" hidden>
      </label>
    </section>

    <section class="card">
      <h3>Historisch log</h3>
      <p class="muted small">Je trainingen van 2 sep t/m 1 dec 2026 (14 sessies). Worden bij de eerste start automatisch geladen; opnieuw laden geeft geen dubbele sessies.</p>
      <button class="btn ghost mt" data-action="load-history">Historie sep–dec laden</button>
    </section>

    <section class="card">
      <h3>Op je startscherm</h3>
      ${standalone ? '<p class="pos">✓ Draait als app.</p>' : `
        ${ctx.installPrompt() ? '<button class="btn primary" data-action="install">Installeer VICE//FIT</button>' : ''}
        <p class="small"><b>iPhone (Safari):</b> Deel-knop → <i>Zet op beginscherm</i>.</p>
        <p class="small"><b>Android (Chrome):</b> menu ⋮ → <i>App installeren</i> / <i>Toevoegen aan startscherm</i>.</p>`}
    </section>

    <section class="card danger-zone">
      <h3>Gevarenzone</h3>
      <button class="btn danger-ghost" data-action="reset">Alle data wissen</button>
    </section>`;
  },

  importMode: 'merge',

  onClick(action, el, ctx) {
    const fname = `vicefit-backup-${todayISO()}.json`;
    switch (action) {
      case 'export':
        download(fname, ctx.store.exportJSON());
        ctx.toast('Back-up gedownload.');
        break;
      case 'share': {
        const file = new File([ctx.store.exportJSON()], fname, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: 'VICE//FIT back-up' }).catch(() => {});
        else ctx.toast('Delen van bestanden wordt hier niet ondersteund.', 'warn');
        break;
      }
      case 'copy-json':
        copyText(ctx.store.exportJSON()).then((ok) => ctx.toast(ok ? 'JSON gekopieerd.' : 'Kopiëren mislukt.', ok ? 'ok' : 'warn'));
        break;
      case 'mode':
        this.importMode = el.dataset.mode;
        el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
        document.getElementById('mode-hint').textContent = this.importMode === 'merge'
          ? 'Samenvoegen: nieuwe sessies/check-ins worden toegevoegd, dubbele overschreven.'
          : 'Vervangen: huidige data wordt volledig vervangen door de back-up.';
        break;
      case 'load-history':
        ctx.store.importJSON(buildHistoryImport(), 'merge');
        ctx.toast('Historie sep–dec geladen.');
        break;
      case 'install':
        ctx.installPrompt()?.prompt();
        break;
      case 'reset':
        if (confirm('Echt ALLE data wissen? Dit kan niet ongedaan worden.') && confirm('Laatste kans. Heb je een back-up?')) {
          ctx.store.reset();
          ctx.toast('Alles gewist.', 'warn');
        }
        break;
    }
  },

  async onChange(el, ctx) {
    if (el.id !== 'import-file' || !el.files[0]) return;
    try {
      const data = JSON.parse(await el.files[0].text());
      const mode = this.importMode;
      if (mode === 'replace' && !confirm('Huidige data vervangen door deze back-up?')) return;
      ctx.store.importJSON(data, mode);
      ctx.toast(`Back-up geïmporteerd (${mode === 'merge' ? 'samengevoegd' : 'vervangen'}).`);
    } catch (e) {
      ctx.toast('Import mislukt: ' + e.message, 'warn');
    } finally {
      el.value = '';
    }
  },
};
