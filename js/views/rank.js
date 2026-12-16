// View 5: Rank — level, Heat, weekmissies, badges en XP-feed.

import { gamify, XP } from '../game.js';
import { fmtNum, fmtDate } from '../calc.js';
import { esc, statBar } from '../ui.js';

export const starsHtml = (n) =>
  `<span class="stars" aria-label="${n} van 5 sterren">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;

export default {
  id: 'rank',
  label: 'Rank',

  render(ctx) {
    const g = gamify(ctx.store.get());
    const span = g.levelEnd - g.levelStart;
    const into = g.xp - g.levelStart;
    const unlocked = g.badges.filter((b) => b.unlocked).length;

    const hero = `
    <section class="card hero rank-hero">
      <div class="row between">
        <div>
          <div class="eyebrow">RANG</div>
          <div class="title rank-name">${esc(g.rank.name)}</div>
        </div>
        <div class="lvl-badge"><small>LVL</small><b>${g.level}</b></div>
      </div>
      <div class="xpbar"><span style="width:${Math.round((into / span) * 100)}%"></span></div>
      <div class="row between small mono">
        <span>${fmtNum(g.xp)} XP</span>
        <span class="muted">nog ${fmtNum(g.levelEnd - g.xp)} tot lvl ${g.level + 1}</span>
      </div>
      ${g.nextRank ? `<p class="muted small">Volgende rang: <b class="txt">${esc(g.nextRank.name)}</b> op lvl ${g.nextRank.level}.</p>` : '<p class="small pos">Hoogste rang bereikt. Legend status.</p>'}
      <div class="heat-row">
        <div><small>ACTIVITEIT DEZE WEEK</small>${starsHtml(g.stars)}</div>
        <div class="heat"><small>HEAT</small><b>${g.heat}</b><span>${g.heat === 1 ? 'week' : 'weken'} ≥ 2 sessies</span></div>
      </div>
    </section>`;

    const missions = `
    <section class="card">
      <div class="card-head"><h3>Weekmissies</h3><span class="muted small">+${XP.mission} XP per missie</span></div>
      ${g.missions.map((m) => `
        <div class="mission ${m.done ? 'done' : ''}">
          <span class="m-check">${m.done ? '✓' : ''}</span>
          <div class="grow">
            <div class="row between"><b>${esc(m.name)}</b><span class="mono small">${m.note || `${Math.min(m.have, m.goal)}/${m.goal}`}</span></div>
            ${statBar(Math.min(1, m.have / m.goal))}
          </div>
        </div>`).join('')}
    </section>`;

    const badges = `
    <section class="card">
      <div class="card-head"><h3>Badges</h3><span class="muted small">${unlocked}/${g.badges.length} vrijgespeeld</span></div>
      <div class="badges">
        ${g.badges.map((b) => `
          <div class="bdg ${b.unlocked ? 'on' : ''}" title="${esc(b.desc)}">
            <span class="bdg-icon">${b.unlocked ? esc(b.icon) : '?'}</span>
            <b>${esc(b.name)}</b>
            <small>${b.unlocked ? fmtDate(b.unlocked) : esc(b.desc)}</small>
          </div>`).join('')}
      </div>
    </section>`;

    const feed = `
    <section class="card">
      <div class="card-head"><h3>Laatste XP</h3></div>
      ${g.feed.length ? g.feed.map((f) => `
        <div class="list-row small"><span class="muted mono feed-date">${fmtDate(f.date)}</span><span class="grow">${esc(f.label)}</span><b class="xp-gain">+${f.xp}</b></div>`).join('')
        : '<p class="muted small">Nog geen XP. Log een check-in of rond een sessie af.</p>'}
    </section>`;

    const howto = `
    <section class="card">
      <div class="card-head"><h3>Zo verdien je XP</h3></div>
      <div class="kv"><span>Sessie afgerond</span><b>+${XP.session}</b></div>
      <div class="kv"><span>Per set</span><b>+${XP.set}</b></div>
      <div class="kv"><span>RPE gelogd (per set)</span><b>+${XP.rpeLogged}</b></div>
      <div class="kv"><span>e1RM-PR op RPE ≤ 9</span><b>+${XP.pr}</b></div>
      <div class="kv"><span>Check-in (+ gewicht)</span><b>+${XP.checkin} (+${XP.bodyweight})</b></div>
      <div class="kv"><span>Rustdag bij readiness &lt; 45</span><b>+${XP.restDay}</b></div>
      <p class="muted small">Grinden op RPE 9,5+ levert geen PR-bonus op. Consistentie en herstel winnen.</p>
    </section>`;

    return hero + missions + badges + feed + howto;
  },
};
