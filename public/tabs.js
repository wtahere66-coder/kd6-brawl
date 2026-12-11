// KD6-Brawl — onglets Parties et Tendances
const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const CATS = [["all", "Toutes", "🎮"], ["trophees", "Trophées", IC.trophy], ["classe", "Classé", IC.ranked], ["amical", "Amical", "🤝"]];
const FORMAT_FR = { "3v3": "3c3", solo: "Solo", duo: "Duo", trio: "Trio", "1v1": "1c1", "5v5": "5c5", autre: "Autre" };
const FORMAT_COL = { "3v3": "#4d8dff", solo: "#8fd14f", duo: "#4ddbff", trio: "#b05cff", "1v1": "#ff5c7a", "5v5": "#ffb347", autre: "#8b8fa8" };

// ---------- Outils parties ----------
const findMe = (b, tag) => (b.battle?.teams?.flat() || b.battle?.players || []).find((x) => x.tag === tag);
function outcome(b, tag) {
  const bt = b.battle || {};
  if (bt.result) return bt.result;
  if (bt.rank) {
    if (bt.trophyChange) return bt.trophyChange > 0 ? "victory" : "defeat";
    return bt.rank <= (bt.teams ? 2 : 4) ? "victory" : "defeat";
  }
  return "draw";
}
function catOf(b) {
  const t = b.battle?.type;
  if (t === "soloRanked" || t === "teamRanked") return "classe";
  if (t === "friendly") return "amical";
  if (t === "ranked") return "trophees";
  return "autre";
}
function formatOf(b) {
  const bt = b.battle || {};
  if (bt.players) return "solo";
  const t = bt.teams || [];
  if (t.length === 2) return t[0].length === 1 ? "1v1" : t[0].length === 5 ? "5v5" : "3v3";
  if (t.length > 2) return t[0].length === 2 ? "duo" : "trio";
  return "autre";
}
const sides = (b, tag) => {
  const t = b.battle?.teams;
  if (!t || t.length !== 2) return null;
  const mine = t.find((x) => x.some((p) => p.tag === tag));
  return mine ? { mine, other: t.find((x) => x !== mine) } : null;
};
const tally = () => ({ n: 0, w: 0, l: 0 });
const addT = (o, r) => { o.n++; if (r === "victory") o.w++; else if (r === "defeat") o.l++; };
const wrOf = (o) => (o.w + o.l ? o.w / (o.w + o.l) : 0);

function playerRow(x, myTag, starTag) {
  const s = x.stats;
  return `<div class="prow ${x.tag === myTag ? "me" : ""}">
    ${img(brawlerImg(x.brawler.id), x.brawler.name)}
    <div class="pname">
      <a href="#/profil/${cleanTag(x.tag)}">${esc(x.name)}</a>${x.tag === starTag ? ' <span title="Joueur star">⭐</span>' : ""}
      <div class="muted small">${esc(cap(x.brawler.name))} · ${IC.power}${x.brawler.power ?? "?"} · ${IC.trophy}${fmt(x.brawler.trophies)}</div>
    </div>
    ${s ? `<div class="pstats small">
      <span title="Kills">⚔ ${s.kills ?? 0}</span><span title="Morts">💀 ${s.deaths ?? 0}</span>
      <span title="Dégâts infligés">💥 ${fmt(s.damageDealt)}</span>${s.healing ? `<span title="Soins">💚 ${fmt(s.healing)}</span>` : ""}
    </div>` : ""}
  </div>`;
}

function battleDetail(b, myTag) {
  const bt = b.battle || {};
  const mode = bt.mode || b.event?.mode;
  const res = outcome(b, myTag);
  const label = bt.result ? { victory: "Victoire", defeat: "Défaite", draw: "Égalité" }[bt.result] : bt.rank ? `Rang #${bt.rank}` : "—";
  const me = findMe(b, myTag);
  const star = bt.starPlayer?.tag;
  const sd = sides(b, myTag);
  const teamsHtml = sd && bt.result
    ? `<div class="teams">
        <div><div class="team-h wr-good">Ton équipe</div>${sd.mine.map((x) => playerRow(x, myTag, star)).join("")}</div>
        <div><div class="team-h wr-bad">Adversaires</div>${sd.other.map((x) => playerRow(x, myTag, star)).join("")}</div>
      </div>`
    : `<div class="teams one">${(bt.players || (bt.teams || []).flat()).map((x) => playerRow(x, myTag, star)).join("")}</div>`;
  const tc = bt.trophyChange;
  const catTag = { classe: '<span class="type-tag">Classé</span>', amical: '<span class="type-tag friendly">Amical</span>' }[catOf(b)] || "";
  return `<details class="battle-d ${res}">
    <summary class="battle">
      <div class="bar"></div>
      <div>
        <div><span class="res">${label}</span> · <strong>${esc(modeName(mode))}</strong> <span class="muted small">${esc(b.event?.map || "")}</span>
          ${star === myTag ? '<span class="star-tag">⭐ Joueur star</span>' : ""}${catTag}</div>
        <div class="mini-brawlers" style="margin-top:6px">${me ? img(brawlerImg(me.brawler.id), me.brawler.name) : ""}
          ${me?.stats ? `<span class="muted small" style="align-self:center">⚔ ${me.stats.kills ?? 0} · 💀 ${me.stats.deaths ?? 0} · 💥 ${fmt(me.stats.damageDealt)}</span>` : ""}</div>
      </div>
      <div class="right" style="text-align:right">
        ${tc != null ? `<div class="${tc >= 0 ? "wr-good" : "wr-bad"}"><strong>${tc >= 0 ? "+" : ""}${tc}</strong> ${IC.trophy}</div>` : ""}
        <div class="small muted">${ago(parseTime(b.battleTime))}${bt.duration ? ` · ⏱ ${fmtDur(bt.duration)}` : ""}</div>
      </div>
    </summary>
    ${teamsHtml}
  </details>`;
}

// ---------- Onglet Parties ----------
const bState = { cat: "all", brawler: "", mode: "", map: "", from: "", to: "", days: 14, heat: "n", bsort: "n" };

async function tabBattles(p, body) {
  body.innerHTML = loading("Chargement des parties…");
  let all;
  try { all = (await api(`/api/player/${cleanTag(p.tag)}/battles`)).items || []; }
  catch (e) { body.innerHTML = errorBox(e.message); return; }
  const tag = p.tag;
  const uniq = (f) => [...new Set(all.map(f).filter(Boolean))].sort();
  const myBrawlers = uniq((b) => findMe(b, tag)?.brawler?.name);
  const modes = uniq((b) => b.battle?.mode || b.event?.mode);
  const maps = uniq((b) => b.event?.map);
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`;

  body.innerHTML = `
    <div class="card filters">
      <div class="tabs" id="bcat">${CATS.map(([k, l, e]) => `<button data-k="${k}" class="${bState.cat === k ? "active" : ""}">${e} ${l}</button>`).join("")}</div>
      <div class="filter-grid">
        <label>Brawler<select id="fbrawler">${opt("", "Tous", bState.brawler)}${myBrawlers.map((n) => opt(n, cap(n), bState.brawler)).join("")}</select></label>
        <label>Mode<select id="fmode">${opt("", "Tous", bState.mode)}${modes.map((m) => opt(m, modeName(m), bState.mode)).join("")}</select></label>
        <label>Carte<select id="fmap">${opt("", "Toutes", bState.map)}${maps.map((m) => opt(m, m, bState.map)).join("")}</select></label>
        <label>Du<input type="date" id="ffrom" class="input" value="${bState.from}"></label>
        <label>Au<input type="date" id="fto" class="input" value="${bState.to}"></label>
        <button class="btn btn-ghost" id="freset">Réinitialiser</button>
      </div>
    </div>
    <div id="bview"></div>`;

  const read = () => {
    bState.brawler = document.getElementById("fbrawler").value;
    bState.mode = document.getElementById("fmode").value;
    bState.map = document.getElementById("fmap").value;
    bState.from = document.getElementById("ffrom").value;
    bState.to = document.getElementById("fto").value;
    render();
  };
  ["fbrawler", "fmode", "fmap", "ffrom", "fto"].forEach((id) => (document.getElementById(id).onchange = read));
  document.getElementById("freset").onclick = () => { Object.assign(bState, { cat: "all", brawler: "", mode: "", map: "", from: "", to: "" }); tabBattles(p, body); };
  document.querySelectorAll("#bcat button").forEach((b) => (b.onclick = () => {
    bState.cat = b.dataset.k;
    document.querySelectorAll("#bcat button").forEach((x) => x.classList.toggle("active", x === b));
    render();
  }));

  const render = () => {
    const from = bState.from ? new Date(bState.from + "T00:00:00") : null;
    const to = bState.to ? new Date(bState.to + "T23:59:59") : null;
    const list = all.filter((b) => {
      const d = parseTime(b.battleTime);
      return (bState.cat === "all" || catOf(b) === bState.cat)
        && (!bState.brawler || findMe(b, tag)?.brawler?.name === bState.brawler)
        && (!bState.mode || (b.battle?.mode || b.event?.mode) === bState.mode)
        && (!bState.map || b.event?.map === bState.map)
        && (!from || d >= from) && (!to || d <= to);
    });
    const view = document.getElementById("bview");
    if (!list.length) { view.innerHTML = `<p class="muted" style="margin-top:20px">Aucune partie ne correspond à ces filtres.</p>`; return; }
    view.innerHTML = summaryHtml(list, tag) + highlightsHtml(list, tag) +
      `<div class="sec-grid">
        ${sec("Résultats par jour", `<div id="daily"></div>`)}
        ${sec("Heures de jeu", `<div id="heat"></div>`)}
      </div>
      <div class="sec-grid">
        ${sec(`Brawlers`, `<div id="btable"></div>`)}
        ${sec("Modes de jeu", modesHtml(list, tag))}
      </div>
      ${sec(`Parties`, `<div class="battles">${list.slice(0, 150).map((b) => battleDetail(b, tag)).join("")}</div>`)}`;
    renderDaily(list, tag);
    renderHeat(list, tag);
    renderBrawlerTable(list, tag);
  };
  render();
}

function summaryHtml(list, tag) {
  const res = list.map((b) => outcome(b, tag));
  const w = res.filter((r) => r === "victory").length, l = res.filter((r) => r === "defeat").length, d = res.length - w - l;
  const withStar = list.filter((b) => b.battle?.starPlayer);
  const stars = withStar.filter((b) => b.battle.starPlayer.tag === tag).length;
  const mine = list.map((b) => findMe(b, tag)?.stats).filter(Boolean);
  const sum = (f) => mine.reduce((s, x) => s + (f(x) || 0), 0);
  const kills = sum((s) => s.kills), deaths = sum((s) => s.deaths);
  // séries (du plus ancien au plus récent)
  let bestW = 0, bestL = 0, cw = 0, cl = 0;
  for (const r of [...res].reverse()) {
    if (r === "victory") { cw++; cl = 0; } else if (r === "defeat") { cl++; cw = 0; }
    bestW = Math.max(bestW, cw); bestL = Math.max(bestL, cl);
  }
  let cur = 0; const first = res.find((r) => r !== "draw");
  for (const r of res) { if (r === "draw") continue; if (r === first) cur++; else break; }
  const durs = list.map((b) => b.battle?.duration).filter(Boolean);
  const avgDur = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : 0;
  const tot = w + l + d || 1;
  return `
    <div class="card summary">
      <div class="sum-main">
        <div class="label">Taux de victoire <span class="muted small">· ${fmt(list.length)} parties</span></div>
        <div class="big-num" style="font-size:2.4rem">${pct(w / Math.max(1, w + l))}</div>
        <div class="wl3"><span class="w" style="flex:${w}">${w} V</span>${d ? `<span class="d" style="flex:${d}">${d}</span>` : ""}<span class="l" style="flex:${l}">${l} D</span></div>
      </div>
      <div class="sum-grid">
        <div class="stat"><div class="label">⭐ Taux de MVP</div><div class="big-num">${withStar.length ? pct(stars / withStar.length) : "—"}</div><div class="small muted">${stars} fois joueur star</div></div>
        <div class="stat"><div class="label">⚔ Kills / 💀 Morts</div><div class="big-num">${mine.length ? `${(kills / mine.length).toFixed(1)} / ${(deaths / mine.length).toFixed(1)}` : "—"}</div><div class="small muted">Ratio K/D ${deaths ? (kills / deaths).toFixed(2) : kills ? "∞" : "—"}</div></div>
        <div class="stat"><div class="label">💥 Dégâts moyens</div><div class="big-num">${mine.length ? fmt(Math.round(sum((s) => s.damageDealt) / mine.length)) : "—"}</div><div class="small muted">💚 Soins ${mine.length ? fmt(Math.round(sum((s) => s.healing) / mine.length)) : "—"}</div></div>
        <div class="stat"><div class="label">${IC.streak} Meilleures séries</div><div class="big-num"><span class="wr-good">${bestW} V</span> / <span class="wr-bad">${bestL} D</span></div><div class="small muted">En cours : ${cur} ${first === "victory" ? "victoire" : "défaite"}${cur > 1 ? "s" : ""}</div></div>
        <div class="stat"><div class="label">⏱ Durée moyenne</div><div class="big-num">${avgDur ? fmtDur(avgDur) : "—"}</div><div class="small muted">Total ${Math.round(durs.reduce((a, b) => a + b, 0) / 60)} min</div></div>
      </div>
    </div>`;
}

function highlightsHtml(list, tag) {
  const MIN = 3;
  const byB = {}, byMap = {}, enemy = {}, mate = {};
  for (const b of list) {
    const r = outcome(b, tag);
    const me = findMe(b, tag);
    if (me) addT(byB[me.brawler.name] ||= tally(), r);
    if (b.event?.map) addT(byMap[b.event.map] ||= tally(), r);
    const sd = sides(b, tag);
    if (sd) {
      for (const x of sd.other) addT(enemy[x.brawler.name] ||= tally(), r);
      for (const x of sd.mine) if (x.tag !== tag) { const o = (mate[x.tag] ||= { ...tally(), name: x.name, brawler: x.brawler.name }); o.name = x.name; addT(o, r); }
    }
    if (b.battle?.teams && b.battle.teams.length > 2) {
      const team = b.battle.teams.find((t) => t.some((x) => x.tag === tag)) || [];
      for (const x of team) if (x.tag !== tag) { const o = (mate[x.tag] ||= { ...tally(), name: x.name, brawler: x.brawler.name }); addT(o, r); }
    }
  }
  const pick = (obj, dir) => {
    const e = Object.entries(obj).filter(([, o]) => o.w + o.l >= MIN);
    if (!e.length) return null;
    e.sort((a, b) => dir * (wrOf(b[1]) - wrOf(a[1])) || b[1].n - a[1].n);
    return e[0];
  };
  const card = (title, entry, kind) => {
    if (!entry) return `<div class="hl"><div class="label">${title}</div><div class="muted small">Pas assez de parties</div></div>`;
    const [k, o] = entry;
    const visual = kind === "brawler" ? img(brawlerImg(k), k) : kind === "mate" ? img(brawlerImg(o.brawler), o.brawler) : `<div class="hl-map">🗺</div>`;
    const name = kind === "brawler" ? cap(k) : kind === "mate" ? o.name : k;
    return `<div class="hl">${visual}<div style="min-width:0"><div class="label">${title}</div>
      <div class="hl-name" title="${esc(name)}">${kind === "mate" ? `<a href="#/profil/${cleanTag(k)}">${esc(name)}</a>` : esc(name)}</div>
      <div class="small muted">${pct(wrOf(o))} · ${o.w} V ${o.l} D</div></div></div>`;
  };
  return sec(`Points forts`, `<div class="hl-grid">
    ${card("Meilleur brawler", pick(byB, 1), "brawler")}
    ${card("Meilleure carte", pick(byMap, 1), "map")}
    ${card("Carte la plus dure", pick(byMap, -1), "map")}
    ${card("Ennemi le plus facile", pick(enemy, 1), "brawler")}
    ${card("Ennemi le plus dur", pick(enemy, -1), "brawler")}
    ${card("Meilleur coéquipier", pick(mate, 1), "mate")}
  </div>`);
}

function renderDaily(list, tag) {
  const el = document.getElementById("daily");
  const n = bState.days;
  const days = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) { const d = new Date(today); d.setDate(d.getDate() - i); days.push({ d, w: 0, l: 0 }); }
  for (const b of list) {
    const d = parseTime(b.battleTime); d.setHours(0, 0, 0, 0);
    const slot = days.find((x) => +x.d === +d);
    if (!slot) continue;
    const r = outcome(b, tag);
    if (r === "victory") slot.w++; else if (r === "defeat") slot.l++;
  }
  const max = Math.max(1, ...days.map((x) => Math.max(x.w, x.l)));
  const W = 560, H = 220, mid = H / 2, bw = (W - 20) / n;
  const bars = days.map((x, i) => {
    const xx = 10 + i * bw, hw = (x.w / max) * (mid - 22), hl = (x.l / max) * (mid - 22);
    const lbl = x.d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    return `<g><title>${lbl} : ${x.w} V · ${x.l} D</title>
      <rect x="${xx}" y="16" width="${bw}" height="${H - 32}" fill="transparent"/>
      ${x.w ? `<rect x="${xx + 2}" y="${mid - hw}" width="${bw - 4}" height="${hw}" rx="3" class="d-win"/>` : ""}
      ${x.l ? `<rect x="${xx + 2}" y="${mid}" width="${bw - 4}" height="${hl}" rx="3" class="d-loss"/>` : ""}
      ${i % Math.ceil(n / 7) === 0 ? `<text x="${xx + bw / 2}" y="${H - 4}" text-anchor="middle" class="ch-ax">${lbl}</text>` : ""}
    </g>`;
  }).join("");
  el.innerHTML = `
    <div class="toolbar" style="justify-content:space-between">
      <span class="small"><span class="dot win"></span> Victoires (haut) <span class="dot loss" style="margin-left:10px"></span> Défaites (bas)</span>
      <div class="tabs small-tabs" id="dtabs">${[14, 30].map((d) => `<button data-d="${d}" class="${bState.days === d ? "active" : ""}">${d} j</button>`).join("")}</div>
    </div>
    <div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Victoires et défaites par jour">
      <line x1="10" x2="${W - 10}" y1="${mid}" y2="${mid}" class="ch-grid"/>${bars}</svg></div>`;
  el.querySelectorAll("#dtabs button").forEach((b) => (b.onclick = () => { bState.days = +b.dataset.d; renderDaily(list, tag); }));
}

function renderHeat(list, tag) {
  const el = document.getElementById("heat");
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, tally));
  for (const b of list) {
    const d = parseTime(b.battleTime);
    addT(grid[(d.getDay() + 6) % 7][d.getHours()], outcome(b, tag));
  }
  const maxN = Math.max(1, ...grid.flat().map((c) => c.n));
  let best = null;
  grid.forEach((row, di) => row.forEach((c, h) => { if (!best || c.n > best.c.n) best = { c, di, h }; }));
  // meilleur créneau de 3 h (toutes journées confondues)
  const hours = Array.from({ length: 24 }, (_, h) => grid.reduce((o, row) => ({ n: o.n + row[h].n, w: o.w + row[h].w, l: o.l + row[h].l }), tally()));
  let bw = null;
  for (let h = 0; h < 24; h++) {
    const o = [0, 1, 2].reduce((a, k) => { const x = hours[(h + k) % 24]; return { n: a.n + x.n, w: a.w + x.w, l: a.l + x.l }; }, tally());
    if (o.w + o.l >= 3 && (!bw || wrOf(o) > wrOf(bw.o))) bw = { o, h };
  }
  const cell = (c, di, h) => {
    const v = bState.heat === "n" ? c.n / maxN : (c.w + c.l ? wrOf(c) : -1);
    const bg = v < 0 || c.n === 0 ? "rgba(255,255,255,.04)"
      : bState.heat === "n" ? `rgba(77,141,255,${0.18 + v * 0.82})`
      : `color-mix(in srgb, var(--win) ${Math.round(v * 100)}%, var(--loss))`;
    return `<div class="hc" style="background:${bg}" title="${DAYS[di]} ${h} h : ${c.n} parties${c.w + c.l ? ` · ${pct(wrOf(c))}` : ""}"></div>`;
  };
  el.innerHTML = `
    <div class="toolbar" style="justify-content:space-between">
      <span class="small muted">Heure de ton PC</span>
      <div class="tabs small-tabs" id="htabs">
        <button data-k="n" class="${bState.heat === "n" ? "active" : ""}">Parties</button>
        <button data-k="wr" class="${bState.heat === "wr" ? "active" : ""}">Victoires</button>
      </div>
    </div>
    <div class="heat">
      <div></div>${Array.from({ length: 24 }, (_, h) => `<div class="hh">${h % 3 === 0 ? h : ""}</div>`).join("")}
      ${grid.map((row, di) => `<div class="hd">${DAYS[di]}</div>${row.map((c, h) => cell(c, di, h)).join("")}`).join("")}
    </div>
    <div class="small" style="margin-top:10px">
      ${best?.c.n ? `Le plus actif : <strong>${DAYS[best.di]} ${best.h} h</strong>` : ""}
      ${bw ? `<br>Meilleur taux de victoire : <strong>${bw.h} h – ${(bw.h + 3) % 24} h</strong> · ${pct(wrOf(bw.o))}` : ""}
    </div>`;
  el.querySelectorAll("#htabs button").forEach((b) => (b.onclick = () => { bState.heat = b.dataset.k; renderHeat(list, tag); }));
}

function renderBrawlerTable(list, tag) {
  const el = document.getElementById("btable");
  const by = {};
  for (const b of list) {
    const me = findMe(b, tag);
    if (!me) continue;
    const o = (by[me.brawler.name] ||= { ...tally(), k: 0, d: 0, dmg: 0, s: 0 });
    addT(o, outcome(b, tag));
    if (me.stats) { o.k += me.stats.kills || 0; o.d += me.stats.deaths || 0; o.dmg += me.stats.damageDealt || 0; o.s++; }
  }
  const rows = Object.entries(by).sort((a, b) => bState.bsort === "n" ? b[1].n - a[1].n : wrOf(b[1]) - wrOf(a[1]) || b[1].n - a[1].n);
  const maxN = Math.max(...rows.map(([, o]) => o.n));
  el.innerHTML = `
    <div class="toolbar"><div class="tabs small-tabs" id="bstabs">
      <button data-k="n" class="${bState.bsort === "n" ? "active" : ""}">Popularité</button>
      <button data-k="wr" class="${bState.bsort === "wr" ? "active" : ""}">Taux de victoire</button></div></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Brawler</th><th>Parties</th><th>Victoires</th><th class="num">K / D</th><th class="num">Dégâts</th></tr></thead>
      <tbody>${rows.map(([n, o]) => `<tr>
        <td><div class="player-cell">${img(brawlerImg(n), n)}<strong>${esc(cap(n))}</strong></div></td>
        <td><span class="pick-bar" style="width:${(o.n / maxN) * 70}px"></span> ${o.n}</td>
        <td><span class="wr-mini"><span style="width:${wrOf(o) * 100}%"></span></span> <strong>${pct(wrOf(o))}</strong></td>
        <td class="num">${o.s ? `${(o.k / o.s).toFixed(1)} / ${(o.d / o.s).toFixed(1)}` : "—"}</td>
        <td class="num">${o.s ? fmt(Math.round(o.dmg / o.s)) : "—"}</td>
      </tr>`).join("")}</tbody></table></div>`;
  el.querySelectorAll("#bstabs button").forEach((b) => (b.onclick = () => { bState.bsort = b.dataset.k; renderBrawlerTable(list, tag); }));
}

function modesHtml(list, tag) {
  const fm = {}, modes = {};
  for (const b of list) {
    const f = formatOf(b);
    fm[f] = (fm[f] || 0) + 1;
    const m = b.battle?.mode || b.event?.mode || "unknown";
    const o = (modes[m] ||= { ...tally(), maps: {} });
    const r = outcome(b, tag);
    addT(o, r);
    if (b.event?.map) addT(o.maps[b.event.map] ||= tally(), r);
  }
  const total = list.length;
  const fmts = Object.entries(fm).sort((a, b) => b[1] - a[1]);
  const rows = Object.entries(modes).sort((a, b) => b[1].n - a[1].n);
  const maxN = Math.max(...rows.map(([, o]) => o.n));
  return `
    <div class="fmt-bar">${fmts.map(([f, n]) => `<span style="flex:${n};background:${FORMAT_COL[f]}" title="${FORMAT_FR[f]} : ${n}">${n / total > 0.12 ? Math.round((n / total) * 100) + " %" : ""}</span>`).join("")}</div>
    <div class="legend small" style="margin:8px 0 12px">${fmts.map(([f, n]) => `<span><span class="dot" style="background:${FORMAT_COL[f]}"></span>${FORMAT_FR[f]} ${Math.round((n / total) * 100)} %</span>`).join("")}</div>
    <div class="modes">${rows.map(([m, o]) => `
      <details class="mode-row">
        <summary>
          <span class="mode-name">${esc(modeName(m))}</span>
          <span class="pick-bar" style="width:${(o.n / maxN) * 80}px"></span><span class="muted small">${o.n}</span>
          <span class="wr-mini"><span style="width:${wrOf(o) * 100}%"></span></span><strong>${pct(wrOf(o))}</strong><span class="chev">▾</span>
        </summary>
        <div class="maps">${Object.entries(o.maps).sort((a, b) => b[1].n - a[1].n).map(([mp, x]) => `
          <div class="map-row"><span>${esc(mp)}</span><span class="muted small">${x.n} p.</span><span class="wr-mini"><span style="width:${wrOf(x) * 100}%"></span></span><strong>${pct(wrOf(x))}</strong></div>`).join("")}</div>
      </details>`).join("")}</div>`;
}

// ---------- Onglet Tendances ----------
// Période choisie dans Tendances : année / mois / jour ("" = tout)
const tState = { y: "", m: "", d: "" };
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
function periodRange() {
  if (!tState.y) return [0, Infinity];
  const y = +tState.y;
  if (!tState.m) return [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()];
  const m = +tState.m - 1;
  if (!tState.d) return [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()];
  const d = +tState.d;
  return [new Date(y, m, d).getTime(), new Date(y, m, d + 1).getTime()];
}
function periodLabel() {
  if (!tState.y) return "depuis le début";
  if (!tState.m) return `en ${tState.y}`;
  if (!tState.d) return `en ${MOIS[+tState.m - 1].toLowerCase()} ${tState.y}`;
  return `le ${tState.d} ${MOIS[+tState.m - 1].toLowerCase()} ${tState.y}`;
}
const RANK_NAMES = ["Bronze I", "Bronze II", "Bronze III", "Argent I", "Argent II", "Argent III", "Or I", "Or II", "Or III",
  "Diamant I", "Diamant II", "Diamant III", "Mythique I", "Mythique II", "Mythique III", "Légendaire I", "Légendaire II", "Légendaire III",
  "Masters I", "Masters II", "Masters III", "Pro"];
const RANK_COL = ["#c0743b", "#c0743b", "#c0743b", "#a9b4c8", "#a9b4c8", "#a9b4c8", "#ffd23f", "#ffd23f", "#ffd23f",
  "#4dc8ff", "#4dc8ff", "#4dc8ff", "#b05cff", "#b05cff", "#b05cff", "#ff4d6d", "#ff4d6d", "#ff4d6d", "#3ddc84", "#3ddc84", "#3ddc84", "#000000"];
// seuils des rangs : 500 points par rang à partir du Diamant (rang 10 = 3000 points)
const rankBands = () => RANK_NAMES.map((name, i) => ({ from: (i + 1 - 4) * 500, to: (i + 2 - 4) * 500, label: name, color: RANK_COL[i] })).filter((b) => b.from >= 3000);

async function tabTrends(p, body) {
  body.innerHTML = loading("Chargement de l'historique…");
  const tag = cleanTag(p.tag);
  let hist, items;
  try {
    [hist, items] = await Promise.all([api(`/api/player/${tag}/history`), api(`/api/player/${tag}/battles`).then((r) => r.items || [])]);
  } catch (e) { body.innerHTML = errorBox(e.message); return; }

  const dfmt = (d) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  // Un seul jour choisi : l'axe montre les heures (« 23 h 19 »), sinon les dates
  const tfmt = tState.d
    ? (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ")
    : (d) => d.toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const since = hist.trackingSince ? new Date(hist.trackingSince) : null;
  const [from, to] = periodRange();
  const inRange = (t) => t >= from && t < to;
  const snaps = (hist.snapshots || []).filter((s) => inRange(s.t));
  // Années, mois et jours qui ont des données (relevés ou parties)
  const allTimes = [...(hist.snapshots || []).map((s) => s.t), ...items.map((b) => +parseTime(b.battleTime))];
  const years = [...new Set(allTimes.map((t) => new Date(t).getFullYear()))].sort((a, b) => b - a);
  const monthsOf = (y) => [...new Set(allTimes.map((t) => new Date(t)).filter((d) => d.getFullYear() === y).map((d) => d.getMonth() + 1))].sort((a, b) => a - b);
  const daysOf = (y, m) => [...new Set(allTimes.map((t) => new Date(t)).filter((d) => d.getFullYear() === y && d.getMonth() + 1 === m).map((d) => d.getDate()))].sort((a, b) => a - b);
  const opt = (v, l, sel) => `<option value="${v}" ${String(sel) === String(v) ? "selected" : ""}>${l}</option>`;
  const picker = `<div class="period-pick">
      <label>Année <select id="pk-y">${opt("", "Tout", tState.y)}${years.map((y) => opt(y, y, tState.y)).join("")}</select></label>
      <label>Mois <select id="pk-m" ${tState.y ? "" : "disabled"}>${opt("", "Tous", tState.m)}${tState.y ? monthsOf(+tState.y).map((m) => opt(m, MOIS[m - 1], tState.m)).join("") : ""}</select></label>
      <label>Jour <select id="pk-d" ${tState.m ? "" : "disabled"}>${opt("", "Tous", tState.d)}${tState.m ? daysOf(+tState.y, +tState.m).map((d) => opt(d, d, tState.d)).join("") : ""}</select></label>
    </div>`;
  const S = (f) => snaps.filter((s) => f(s) != null).map((s) => ({ x: new Date(s.t), y: f(s) }));

  // trophées reconstruits depuis les parties (utile au début, avant que l'historique se remplisse)
  const tb = items.filter((b) => b.battle?.trophyChange != null && catOf(b) === "trophees");
  let cur = p.trophies;
  const recon = tb.map((b) => { const pt = { x: parseTime(b.battleTime), y: cur }; cur -= b.battle.trophyChange; return pt; }).reverse().filter((pt) => inRange(+pt.x));

  const span = snaps.length ? snaps[snaps.length - 1].t - snaps[0].t : 0;
  const trophySeries = snaps.length >= 2 && (span >= 86400e3 || recon.length < 2)
    ?[{ name: "Record", color: "#4ddbff", pts: S((s) => s.highestTrophies) }, { name: "Trophées actuels", color: "#ffd23f", pts: S((s) => s.trophies) }]
    : recon.length >= 2 ? [{ name: "Trophées", color: "#ffd23f", pts: recon }] : null;
  const eloPts = S((s) => s.rankedElo);
  const avgPts = S((s) => (s.brawlers ? Math.round(s.trophies / s.brawlers) : null));
  const prestPts = S((s) => s.totalPrestigeLevel);
  const fewMsg = tState.y
    ? `<p class="muted">Pas de données ${periodLabel()}. Choisis une autre date.</p>`
    : `<p class="muted">Pas encore assez de relevés : le suivi enregistre ton compte toutes les heures, la courbe apparaîtra bientôt.</p>`;

  const byMode = {}, byBrawler = {};
  for (const b of items) {
    const r = outcome(b, p.tag);
    if (r === "draw") continue;
    const m = b.battle?.mode || b.event?.mode || "unknown";
    addT(byMode[m] ||= tally(), r);
    const me = findMe(b, p.tag);
    if (me) addT(byBrawler[me.brawler.name] ||= tally(), r);
  }
  const modeRows = Object.entries(byMode).sort((a, b) => b[1].n - a[1].n);
  const brawlerRows = Object.entries(byBrawler).sort((a, b) => b[1].n - a[1].n).slice(0, 10);

  body.innerHTML = `
    <div class="card track-card" style="margin-top:20px">
      <div class="track-dot ${hist.tracked ? "on" : ""}"></div>
      <div style="flex:1;min-width:220px">
        <strong>${hist.tracked ? "Suivi automatique activé" : "Suivi à chaque visite"}</strong>
        <div class="small muted">${hist.tracked ? "Ce compte est enregistré toutes les heures tant que le serveur tourne." : "Ce compte est enregistré à chaque visite de son profil."}
          ${since ? ` Historique depuis le ${dfmt(since)}.` : ""}</div>
      </div>
      ${picker}
      <div class="stats" style="margin:0;min-width:240px">
        <div class="stat"><div class="label">Parties gardées</div><div class="big-num">${fmt(hist.storedBattles)}</div></div>
        <div class="stat"><div class="label">Relevés</div><div class="big-num">${fmt((hist.snapshots || []).length)}</div></div>
      </div>
    </div>

    ${sec("Évolution des trophées", trophySeries ? lineChart("ch-tro", trophySeries, tfmt) : fewMsg)}
    ${sec("Points classés", eloPts.length >= 2
      ? lineChart("ch-elo", [{ name: "Points actuels", color: "#ffffff", pts: eloPts }], tfmt, { bands: rankBands(), ref: { y: p.highestAllTimeRankedElo, label: `Record ${fmt(p.highestAllTimeRankedElo)}` } })
      : `<div class="kv"><div class="kv-row"><span>Points actuels</span><strong>${fmt(p.rankedElo)} · ${esc(rankFr(p.rankedRankName))}</strong></div>
         <div class="kv-row"><span>Record</span><strong>${fmt(p.highestAllTimeRankedElo)} · ${esc(rankFr(p.highestAllTimeRankedRankName))}</strong></div></div>${fewMsg}`)}
    <div class="sec-grid">
      ${sec("Moyenne de trophées par brawler", avgPts.length >= 2 ? lineChart("ch-avg", [{ name: "Moyenne", color: "#ffb347", pts: avgPts }], tfmt) : `<p><strong class="big-num">${fmt(Math.round(p.trophies / p.brawlers.length))}</strong> <span class="muted small">trophées en moyenne</span></p>${fewMsg}`)}
      ${sec("Prestige total", prestPts.length >= 2 ? lineChart("ch-pre", [{ name: "Prestige total", color: "#34e3a1", pts: prestPts }], tfmt) : `<p><strong class="big-num">${fmt(p.totalPrestigeLevel)}</strong></p>${fewMsg}`)}
    </div>
    <div class="sec-grid">
      ${sec("Taux de victoire par mode", modeRows.length ? `<div class="bars">${modeRows.map(([m, o]) => barRow(esc(modeName(m)), o)).join("")}</div>` : `<p class="muted">Aucune donnée.</p>`)}
      ${sec("Tes brawlers les plus joués", brawlerRows.length ? `<div class="bars">${brawlerRows.map(([n, o]) => barRow(`<span class="player-cell">${img(brawlerImg(n), n)}${esc(cap(n))}</span>`, o)).join("")}</div>` : `<p class="muted">Aucune donnée.</p>`)}
    </div>
    ${sec("Historique des pseudos", hist.names?.length ? `
      <div class="table-wrap"><table><thead><tr><th>Vu à partir du</th><th>Pseudo</th></tr></thead>
      <tbody>${hist.names.map((n) => `<tr><td>${dfmt(new Date(n.t))}</td><td><strong>${esc(n.name)}</strong></td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Aucun historique.</p>`)}`;

  const pick = (k, reset) => (e) => { tState[k] = e.target.value; reset.forEach((r) => (tState[r] = "")); tabTrends(p, body); };
  document.getElementById("pk-y").onchange = pick("y", ["m", "d"]);
  document.getElementById("pk-m").onchange = pick("m", ["d"]);
  document.getElementById("pk-d").onchange = pick("d", []);
  ["ch-tro", "ch-elo", "ch-avg", "ch-pre"].forEach(bindChart);
}

const barRow = (label, o) => {
  const wr = wrOf(o);
  return `<div class="bar-row">
    <div class="bar-label">${label}</div>
    <div class="bar-track"><span style="width:${wr * 100}%" class="${wr >= 0.55 ? "good" : wr < 0.45 ? "bad" : ""}"></span></div>
    <div class="bar-val"><strong>${pct(wr)}</strong> <span class="muted small">${o.n} p.</span></div>
  </div>`;
};

// ---------- Graphique en ligne multi-courbes (SVG + survol) ----------
function lineChart(id, series, fmtX, opt = {}) {
  const W = 800, H = 260, L = 64, R = opt.bands ? 96 : 16, T = 16, B = 30;
  const allPts = series.flatMap((s) => s.pts);
  const ys = allPts.map((p) => p.y).concat(opt.ref ? [opt.ref.y] : []);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 10) { lo -= 5; hi += 5; }
  const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
  const xs = allPts.map((p) => +p.x);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const sx = (x) => L + ((+x - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const sy = (y) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
  const clampY = (y) => Math.max(T, Math.min(H - B, y));
  const bands = (opt.bands || []).filter((b) => b.to > lo && b.from < hi).map((b) => {
    const y1 = clampY(sy(b.to)), y2 = clampY(sy(b.from));
    return `<rect x="${L}" y="${y1}" width="${W - L - R}" height="${y2 - y1}" fill="${b.color}" opacity="${b.color === "#000000" ? ".55" : ".10"}"/>
      <line x1="${L}" x2="${W - R}" y1="${y2}" y2="${y2}" stroke="${b.color}" stroke-opacity=".35"/>
      <text x="${W - R + 6}" y="${(y1 + y2) / 2 + 4}" class="ch-band" fill="${b.color === "#000000" ? "#ffffff" : b.color}">${esc(b.label)}</text>`;
  }).join("");
  const grid = [0, 1, 2, 3].map((i) => {
    const v = lo + ((hi - lo) * i) / 3, y = sy(v);
    return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="ch-grid"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" class="ch-ax">${fmt(Math.round(v))}</text>`;
  }).join("");
  const base = series[series.length - 1].pts;
  const xl = [0, Math.floor(base.length / 2), base.length - 1].map((i, k) =>
    `<text x="${sx(base[i].x)}" y="${H - 8}" text-anchor="${["start", "middle", "end"][k]}" class="ch-ax">${esc(fmtX(base[i].x).replace(/\s*\d{2}:\d{2}$/, "").replace(/,\s*$/, ""))}</text>`).join("");
  const paths = series.map((s, si) => {
    const d = s.pts.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
    const area = series.length === 1 && !opt.bands ? `<path d="${d}L${sx(s.pts[s.pts.length - 1].x)},${H - B}L${sx(s.pts[0].x)},${H - B}Z" fill="${s.color}" opacity=".10"/>` : "";
    return `${area}<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="6 4"' : ""}/>`;
  }).join("");
  const ref = opt.ref ? `<line x1="${L}" x2="${W - R}" y1="${sy(opt.ref.y)}" y2="${sy(opt.ref.y)}" stroke="#fff" stroke-opacity=".5" stroke-dasharray="5 4"/>
    <text x="${L + 6}" y="${sy(opt.ref.y) - 6}" class="ch-ax">${esc(opt.ref.label)}</text>` : "";
  charts[id] = { series, sx, sy, fmtX, W, H };
  const head = series.map((s) => {
    const first = s.pts[0].y, last = s.pts[s.pts.length - 1].y, d = last - first;
    return `<span class="legend-chip"><span class="dot" style="background:${s.color}"></span>${esc(s.name)} <strong>${fmt(last)}</strong>
      <span class="${d >= 0 ? "wr-good" : "wr-bad"}">${d >= 0 ? "+" : ""}${fmt(d)}</span></span>`;
  }).join("");
  return `
    <div class="chart-head">${head}</div>
    <div class="chart" id="${id}">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(", "))}">
        ${bands}${grid}${ref}${paths}${xl}
        <line class="ch-cross" y1="${T}" y2="${H - B}" style="display:none"/>
      </svg>
      ${series.map(() => `<div class="ch-dot" style="display:none"></div>`).join("")}
      <div class="ch-tip" style="display:none"></div>
    </div>`;
}

function bindChart(id) {
  const el = document.getElementById(id);
  const c = charts[id];
  if (!el || !c) return;
  const svg = el.querySelector("svg"), cross = el.querySelector(".ch-cross"), tip = el.querySelector(".ch-tip");
  const dots = [...el.querySelectorAll(".ch-dot")];
  const hide = () => { cross.style.display = tip.style.display = "none"; dots.forEach((d) => (d.style.display = "none")); };
  el.onmouseleave = hide;
  el.onmousemove = (e) => {
    const r = svg.getBoundingClientRect(), er = el.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * c.W;
    const base = c.series[c.series.length - 1].pts;
    let bi = 0, bd = Infinity;
    base.forEach((p, i) => { const d = Math.abs(c.sx(p.x) - vx); if (d < bd) { bd = d; bi = i; } });
    const tx = +base[bi].x;
    const px = c.sx(tx);
    cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.style.display = "";
    const toPx = (vx2, vy2) => [r.left - er.left + (vx2 / c.W) * r.width, r.top - er.top + (vy2 / c.H) * r.height];
    let topMost = Infinity;
    const lines = c.series.map((s, si) => {
      let j = 0, dj = Infinity;
      s.pts.forEach((p, i) => { const d = Math.abs(+p.x - tx); if (d < dj) { dj = d; j = i; } });
      const p = s.pts[j];
      const [lx, ly] = toPx(c.sx(p.x), c.sy(p.y));
      topMost = Math.min(topMost, ly);
      dots[si].style.cssText = `left:${lx}px;top:${ly}px;background:${s.color}`;
      const prev = s.pts[j - 1], diff = prev ? p.y - prev.y : 0;
      return `<div><span class="dot" style="background:${s.color}"></span>${esc(s.name)} : <strong>${fmt(p.y)}</strong>${prev && diff ? ` <span class="${diff >= 0 ? "wr-good" : "wr-bad"}">${diff >= 0 ? "+" : ""}${fmt(diff)}</span>` : ""}</div>`;
    });
    const [lx] = toPx(px, 0);
    tip.innerHTML = `<div class="muted small">${esc(c.fmtX(new Date(tx)))}</div>${lines.join("")}`;
    tip.style.cssText = `left:${Math.min(Math.max(lx, 90), er.width - 90)}px;top:${Math.max(topMost - 70 - 18 * (c.series.length - 1), 0)}px`;
  };
}
