// KD6-Brawl — onglet Compare : deux comptes côte à côte
// Adresse : #/compare/TAG1/TAG2

// Tag ou pseudo -> tag (le pseudo passe par la recherche du site)
async function resolveTag(q) {
  q = String(q || "").trim();
  if (!q) return "";
  if (looksLikeTag(q) || DEMO_MODE) return cleanTag(q);
  const r = await api(`/api/search?q=${encodeURIComponent(q)}`);
  const exact = r.items.find((p) => p.name.toLowerCase() === q.toLowerCase()) || r.items[0];
  if (!exact) throw new Error(`No player named "${q}" found. Use their #tag.`);
  return cleanTag(exact.tag);
}

// Chiffres d'un compte utilisés pour la comparaison
function cmpStats(p) {
  const bs = p.brawlers || [];
  const sum = (f) => bs.reduce((s, b) => s + f(b), 0);
  const best = bs.reduce((m, b) => ((b.maxWinStreak || 0) > (m?.maxWinStreak || 0) ? b : m), null);
  return {
    trophies: p.trophies,
    highest: p.highestTrophies,
    ranked: p.rankedElo || 0,
    rankedBest: p.highestAllTimeRankedElo || 0,
    prestige: p.totalPrestigeLevel || 0,
    prestTro: sum((b) => Math.max(0, b.trophies - 1000)),
    fame: p.fame || 0,
    xp: p.expLevel,
    wins3: p["3vs3Victories"],
    solo: p.soloVictories,
    duo: p.duoVictories,
    brawlers: bs.length,
    p11: bs.filter((b) => b.power === 11).length,
    avgPower: bs.length ? sum((b) => b.power) / bs.length : 0,
    gadgets: sum((b) => b.gadgets?.length || 0),
    sp: sum((b) => b.starPowers?.length || 0),
    gears: sum((b) => b.gears?.length || 0),
    hc: sum((b) => b.hyperCharges?.length || 0),
    buffies: sum((b) => Object.values(b.buffies || {}).filter(Boolean).length),
    streak: best?.maxWinStreak || 0,
    pr3: bs.filter((b) => b.prestigeLevel >= 3).length,
    pr2: bs.filter((b) => b.prestigeLevel === 2).length,
    pr1: bs.filter((b) => b.prestigeLevel === 1).length,
    score: kd6Score(p, null).score,
  };
}

// Forme du moment : les 25 derniers matchs d'un joueur
function cmpForm(list, tag) {
  const t = "#" + cleanTag(tag);
  const recent = list.slice(0, 25);
  const o = tally();
  let tro = 0, kills = 0, deaths = 0, star = 0;
  for (const b of recent) {
    addT(o, outcome(b, t));
    tro += b.battle?.trophyChange || 0;
    const me = findMe(b, t);
    if (me?.stats) { kills += me.stats.kills || 0; deaths += me.stats.deaths || 0; }
    if (b.battle?.starPlayer?.tag === t) star++;
  }
  return { games: recent.length, wr: wrOf(o) * 100, tro, kills, deaths, kd: deaths ? kills / deaths : kills, star };
}

// Graphique radar : chaque axe est rapporté au meilleur des deux
function radarSvg(axes) {
  const W = 380, H = 330, cx = W / 2, cy = 160, R = 115, n = axes.length;
  const pt = (i, r) => { const g = -Math.PI / 2 + (2 * Math.PI * i) / n; return [cx + r * Math.cos(g), cy + r * Math.sin(g)]; };
  const ring = (f) => axes.map((_, i) => pt(i, R * f).map((v) => v.toFixed(1)).join(",")).join(" ");
  const shape = (k) => axes.map((ax, i) => {
    const m = Math.max(ax.a, ax.b, 0);
    return pt(i, R * Math.max(0.04, m > 0 ? Math.max(0, ax[k]) / m : 0)).map((v) => v.toFixed(1)).join(",");
  }).join(" ");
  const labels = axes.map((ax, i) => {
    const [x, y] = pt(i, R + 20);
    const anchor = x < cx - 5 ? "end" : x > cx + 5 ? "start" : "middle";
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${esc(ax.label)}</text>`;
  }).join("");
  return `<svg class="cmp-radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar chart">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<polygon class="rg" points="${ring(f)}"/>`).join("")}
    ${axes.map((_, i) => { const [x, y] = pt(i, R); return `<line class="rg" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("")}
    <polygon class="ra" points="${shape("a")}"/><polygon class="rb" points="${shape("b")}"/>
    ${labels}</svg>`;
}

// Face-à-face : les matchs où les deux joueurs étaient présents
function cmpH2H(LA, LB, tagA, tagB) {
  const ta = "#" + cleanTag(tagA), tb = "#" + cleanTag(tagB);
  const seen = new Set(), games = [];
  const scan = (list, owner) => {
    const ownerTag = owner === "a" ? ta : tb;
    for (const b of list) {
      const bt = b.battle || {};
      const all = bt.teams?.flat() || bt.players || [];
      const pa = all.find((x) => x.tag === ta), pb = all.find((x) => x.tag === tb);
      if (!pa || !pb) continue;
      const key = b.battleTime + "|" + (b.event?.map || "");
      if (seen.has(key)) continue;
      seen.add(key);
      let together = false, win = null;
      if (bt.teams) {
        const ia = bt.teams.findIndex((t) => t.some((x) => x.tag === ta));
        const ib = bt.teams.findIndex((t) => t.some((x) => x.tag === tb));
        together = ia === ib;
        if (!together) {
          if (bt.teams.length === 2) {
            const r = outcome(b, ownerTag);
            win = r === "draw" ? "draw" : (r === "victory") === (owner === "a") ? "a" : "b";
          } else win = ia < ib ? "a" : "b"; // Survie en duo/trio : équipes rangées par place
        }
      } else win = bt.players.indexOf(pa) < bt.players.indexOf(pb) ? "a" : "b"; // Survie solo : joueurs rangés par place
      games.push({ b, pa, pb, together, win, res: together ? outcome(b, ownerTag) : null, star: bt.starPlayer?.tag });
    }
  };
  scan(LA, "a");
  scan(LB, "b");
  return games.sort((x, y) => (x.b.battleTime < y.b.battleTime ? 1 : -1));
}

// Graphique « course » : une flèche par joueur sur les 25 derniers matchs, pour la stat choisie
const RACE_METRICS = [
  ["trophies", "Trophies"], ["wins", "Wins"], ["wr", "Win rate"], ["kills", "Kills"],
  ["deaths", "Deaths"], ["kd", "K/D"], ["star", "Star Player"], ["damage", "Damage"],
];
const cmpRace = { metric: "trophies", data: null };
function raceSeries(list, tag, metric) {
  const t = "#" + cleanTag(tag);
  const pts = [];
  let tro = 0, w = 0, l = 0, k = 0, d = 0, star = 0, dmg = 0;
  if (["trophies", "wins", "kills", "deaths", "star", "damage"].includes(metric)) pts.push(0);
  for (const b of list.slice(0, 25).reverse()) {
    const r = outcome(b, t), me = findMe(b, t), s = me?.stats;
    tro += b.battle?.trophyChange || 0;
    if (r === "victory") w++; else if (r === "defeat") l++;
    if (s) { k += s.kills || 0; d += s.deaths || 0; dmg += s.damageDealt || 0; }
    if (b.battle?.starPlayer?.tag === t) star++;
    pts.push({ trophies: tro, wins: w, wr: w + l ? (w / (w + l)) * 100 : 0, kills: k, deaths: d, kd: d ? k / d : k, star, damage: dmg }[metric]);
  }
  return pts;
}
function raceSvg(sa, sb, metric) {
  if (sa.length < 2 && sb.length < 2) return `<p class="muted" style="text-align:center">No recent games.</p>`;
  const W = 900, H = 320, L = 64, R = 120, T = 24, Bm = 36;
  const n = Math.max(sa.length, sb.length) - 1 || 1;
  let lo = Math.min(0, ...sa, ...sb), hi = Math.max(...sa, ...sb, 0);
  if (metric === "wr") { lo = 0; hi = 100; }
  if (hi - lo < 4) hi = lo + 4;
  const pad = metric === "wr" ? 0 : (hi - lo) * 0.08; hi += pad; if (lo < 0) lo -= pad;
  const x = (i) => L + (i / n) * (W - L - R);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - Bm);
  const path = (pts) => pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const show = (v) => metric === "wr" ? v.toFixed(0) + "%" : metric === "kd" ? v.toFixed(2)
    : metric === "trophies" ? (v > 0 ? "+" : "") + fmt(Math.round(v)) : fmt(Math.round(v));
  const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const step = metric === "kd" ? Math.max(0.25, Math.ceil(raw / 0.25) * 0.25) : Math.max(1, Math.ceil(raw / mag) * mag);
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(+v.toFixed(2));
  const end = (pts, cls) => pts.length > 1 ? `<text class="re ${cls}" x="${(x(pts.length - 1) + 14).toFixed(1)}" y="${(y(pts[pts.length - 1]) + 5).toFixed(1)}">${show(pts[pts.length - 1])}</text>` : "";
  return `<svg class="cmp-race" viewBox="0 0 ${W} ${H}" role="img" aria-label="Race chart">
    <defs>
      <marker id="arr-a" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#4ddbff"/></marker>
      <marker id="arr-b" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ff5c7a"/></marker>
    </defs>
    <rect class="rbox" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - Bm}" rx="8"/>
    ${ticks.map((v) => `<line class="${v === 0 && metric === "trophies" ? "rzero" : "rgrid"}" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="rtick" x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${show(v)}</text>`).join("")}
    <text class="rtick" x="${L}" y="${H - 10}">oldest</text><text class="rtick" x="${W - R}" y="${H - 10}" text-anchor="end">latest game</text>
    ${sa.length > 1 ? `<path class="rl a" d="${path(sa)}" marker-end="url(#arr-a)"/>` : ""}
    ${sb.length > 1 ? `<path class="rl b" d="${path(sb)}" marker-end="url(#arr-b)"/>` : ""}
    ${end(sa, "a")}${end(sb, "b")}
  </svg>`;
}
function raceHtml(LA, LB, A, B) {
  cmpRace.data = { LA, LB, A, B };
  return `<h3 class="cmp-sec" style="margin-top:22px">Race · last 25 games</h3>
    <div class="card cmp-race-card">
      <div class="tabs cmp-race-tabs" id="race-tabs">${RACE_METRICS.map(([k, l]) =>
        `<button data-k="${k}" class="${cmpRace.metric === k ? "active" : ""}">${l}</button>`).join("")}</div>
      <div id="race-chart"></div>
      <div class="cmp-legend"><span><i class="a"></i>${esc(A.name)}</span><span><i class="b"></i>${esc(B.name)}</span></div>
    </div>`;
}
function bindRace() {
  const box = document.getElementById("race-chart");
  if (!box || !cmpRace.data) return;
  const { LA, LB, A, B } = cmpRace.data;
  const draw = () => {
    box.innerHTML = raceSvg(raceSeries(LA, A.tag, cmpRace.metric), raceSeries(LB, B.tag, cmpRace.metric), cmpRace.metric);
    document.querySelectorAll("#race-tabs button").forEach((b) => b.classList.toggle("active", b.dataset.k === cmpRace.metric));
  };
  document.querySelectorAll("#race-tabs button").forEach((b) => (b.onclick = () => { cmpRace.metric = b.dataset.k; draw(); }));
  draw();
}

function h2hHtml(games, A, B) {
  const vs = games.filter((g) => !g.together), tog = games.filter((g) => g.together);
  const wa = vs.filter((g) => g.win === "a").length, wb = vs.filter((g) => g.win === "b").length;
  const draws = vs.length - wa - wb;
  const togWins = tog.filter((g) => g.res === "victory").length;
  const sumStat = (list, side, k) => list.reduce((s, g) => s + (g[side].stats?.[k] || 0), 0);
  const hasStats = vs.some((g) => g.pa.stats || g.pb.stats);
  const kRow = (label, icon, a, b, low = false) => {
    const better = low ? a < b : a > b, worse = low ? a > b : a < b, tot = a + b || 1;
    return `<div class="cmp-row"><span class="cmp-v ${better ? "win" : ""}">${fmt(a)}</span>
      <div class="cmp-mid"><div class="cmp-lab">${icon} ${label}</div>
      <div class="cmp-bar"><span class="a" style="flex:${a / tot}"></span><span class="b" style="flex:${b / tot}"></span></div></div>
      <span class="cmp-v ${worse ? "win" : ""}">${fmt(b)}</span></div>`;
  };
  const side = (p, cls) => {
    const s = p.stats;
    return `<div class="h2h-p ${cls}">${img(brawlerImg(p.brawler.id), p.brawler.name)}
      <div><div class="h2h-bn">${esc(cap(p.brawler.name))}</div>
      ${s ? `<div class="small muted">⚔ ${s.kills ?? 0} · 💀 ${s.deaths ?? 0}</div>` : `<div class="small muted">${IC.trophy}${fmt(p.brawler.trophies)}</div>`}</div></div>`;
  };
  const emote = (p) => `<img class="h2h-emote" src="${emojiImg(p.brawler.id)}" alt="" onerror="this.remove()">`;
  const tagOf = (g) => {
    if (g.together) return `<span class="h2h-res tog">${g.res === "victory" ? emote(g.pa) + emote(g.pb) : ""}Together · ${g.res === "victory" ? "Win" : g.res === "defeat" ? "Loss" : "Draw"}</span>`;
    if (g.win === "draw") return `<span class="h2h-res draw">Draw</span>`;
    const w = g.win === "a" ? g.pa : g.pb;
    return `<span class="h2h-res ${g.win}">${emote(w)}${esc(g.win === "a" ? A.name : B.name)} wins with ${esc(cap(w.brawler.name))}</span>`;
  };
  const list = games.slice(0, 30).map((g) => {
    const mode = g.b.battle?.mode || g.b.event?.mode;
    const star = g.star === g.pa.tag ? " ⭐" + esc(A.name) : g.star === g.pb.tag ? " ⭐" + esc(B.name) : "";
    return `<div class="h2h-game ${g.together ? "tog" : g.win}">
      ${side(g.pa, "a")}
      <div class="h2h-mid"><div class="h2h-mode">${esc(modeName(mode))} <span class="muted">· ${esc(FORMAT_FR[formatOf(g.b)] || "")}</span></div>
        <div class="small muted">${esc(g.b.event?.map || "")} · ${ago(parseTime(g.b.battleTime))}${star}</div>${tagOf(g)}</div>
      ${side(g.pb, "b")}</div>`;
  }).join("");
  if (!games.length) return `<div class="card mine-hint"><span style="font-size:1.6rem">🤺</span>
    <span>No games found between <strong>${esc(A.name)}</strong> and <strong>${esc(B.name)}</strong> yet. The game only keeps each player's last 25 matches, so play a friendly 1v1 and come back right after!</span></div>`;
  return `<div class="card h2h">
    <div class="h2h-score">
      ${!vs.length ? `<div class="small muted">Never faced each other in recent games.</div>` : `<div><div class="cmp-big"><span class="a">${wa}</span> – <span class="b">${wb}</span></div>
        <div class="small muted">wins against each other${draws ? ` · ${draws} draw${draws > 1 ? "s" : ""}` : ""}</div></div>`}
      ${tog.length ? `<div class="h2h-tog">🤝 Together: <strong>${tog.length}</strong> game${tog.length > 1 ? "s" : ""} · <strong>${togWins}</strong> won</div>` : ""}
    </div>
    ${vs.length && hasStats ? `<div class="cmp-table" style="padding:0 0 6px">
      ${kRow("Kills", "⚔", sumStat(vs, "pa", "kills"), sumStat(vs, "pb", "kills"))}
      ${kRow("Deaths", "💀", sumStat(vs, "pa", "deaths"), sumStat(vs, "pb", "deaths"), true)}
      ${kRow("Damage dealt", "💥", sumStat(vs, "pa", "damageDealt"), sumStat(vs, "pb", "damageDealt"))}</div>` : ""}
    <div class="h2h-list">${list}</div></div>`;
}

// Historique des comparaisons (gardé dans ce navigateur)
const CMP_HIST_KEY = "kd6-compare-history";
const getCmpHist = () => { try { return JSON.parse(localStorage.getItem(CMP_HIST_KEY) || "[]"); } catch { return []; } };
const setCmpHist = (l) => { try { localStorage.setItem(CMP_HIST_KEY, JSON.stringify(l)); } catch {} };
function addCmpHist(A, B) {
  const a = cleanTag(A.tag), b = cleanTag(B.tag);
  const list = getCmpHist().filter((h) => !((h.a === a && h.b === b) || (h.a === b && h.b === a)));
  list.unshift({ a, b, an: A.name, bn: B.name, ai: A.icon?.id, bi: B.icon?.id, t: Date.now() });
  setCmpHist(list.slice(0, 15));
}
function renderCmpHist() {
  const box = document.getElementById("cmp-hist");
  if (!box) return;
  const list = getCmpHist();
  if (!list.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="cmp-hist-head"><h3 class="cmp-sec" style="margin:0">Recent comparisons</h3>
      <button class="btn btn-ghost btn-sm" id="cmp-hist-clear">Clear</button></div>
    <div class="cmp-hist-list">${list.map((h, i) => `<a class="cmp-hist-item" href="#/compare/${h.a}/${h.b}">
      ${img(iconImg(h.ai), "")}<span class="cmp-a">${esc(h.an)}</span><span class="muted small">vs</span>
      <span class="cmp-b">${esc(h.bn)}</span>${img(iconImg(h.bi), "")}
      <span class="muted small">· ${Date.now() - h.t < 60e3 ? "just now" : ago(h.t)}</span>
      <button class="cmp-hist-x" data-i="${i}" title="Remove">✕</button></a>`).join("")}</div>`;
  box.querySelectorAll(".cmp-hist-x").forEach((x) => (x.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    const l = getCmpHist(); l.splice(+x.dataset.i, 1); setCmpHist(l); renderCmpHist();
  }));
  document.getElementById("cmp-hist-clear").onclick = () => { setCmpHist([]); renderCmpHist(); };
}

async function pageCompare(tagA, tagB) {
  tagA = tagA ? cleanTag(tagA) : getMyTag();
  tagB = tagB ? cleanTag(tagB) : "";
  app.innerHTML = `
    <h1>Compare</h1>
    <p class="muted">Put two accounts side by side: trophies, ranked, prestige, progress and every brawler.</p>
    <form class="card cmp-form" id="cmp-form">
      <input class="input" id="cmp-a" placeholder="#TAG or name (player 1)" value="${tagA ? "#" + esc(tagA) : ""}" autocomplete="off">
      <span class="cmp-vs">VS</span>
      <input class="input" id="cmp-b" placeholder="#TAG or name (player 2)" value="${tagB ? "#" + esc(tagB) : ""}" autocomplete="off">
      <button class="btn">Compare</button>
      <button type="button" class="btn btn-ghost" id="cmp-swap" title="Swap players">⇄</button>
    </form>
    <div id="cmp-msg"></div>
    <div id="cmp-hist" class="cmp-hist"></div>
    <div id="cmp-body"></div>`;
  renderCmpHist();
  const form = document.getElementById("cmp-form");
  const msg = document.getElementById("cmp-msg");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector(".btn");
    btn.disabled = true; btn.textContent = "Searching…";
    try {
      const [a, b] = await Promise.all([resolveTag(document.getElementById("cmp-a").value), resolveTag(document.getElementById("cmp-b").value)]);
      if (!a || !b) throw new Error("Enter two accounts to compare.");
      const h = `#/compare/${a}/${b}`;
      if (location.hash === h) route(); else location.hash = h;
    } catch (err) { msg.innerHTML = errorBox(err.message); }
    finally { btn.disabled = false; btn.textContent = "Compare"; }
  };
  document.getElementById("cmp-swap").onclick = () => {
    const a = document.getElementById("cmp-a"), b = document.getElementById("cmp-b");
    [a.value, b.value] = [b.value, a.value];
  };
  if (!tagA || !tagB) {
    document.getElementById("cmp-body").innerHTML = `<div class="card mine-hint"><span style="font-size:1.6rem">⚔️</span>
      <span>Enter two <strong>#tags</strong> (or names) and press <strong>Compare</strong>.${getMyTag() ? " Your account is already filled in as player 1." : ""}</span></div>`;
    return;
  }
  const body = document.getElementById("cmp-body");
  body.innerHTML = loading("Loading both accounts…");
  const loadB = (t) => api(`/api/player/${t}/battles`).then((r) => r.items || []).catch(() => []);
  let A, B, LA, LB;
  try { [A, B, LA, LB] = await Promise.all([loadPlayer(tagA), loadPlayer(tagB), loadB(tagA), loadB(tagB)]); }
  catch (e) { body.innerHTML = errorBox(e.message); return; }
  addCmpHist(A, B);
  renderCmpHist();
  const sa = { ...cmpStats(A), ...cmpForm(LA, A.tag) }, sb = { ...cmpStats(B), ...cmpForm(LB, B.tag) };

  // Une ligne : valeur A | barre partagée | valeur B ; le meilleur est mis en avant (low = plus petit c'est mieux)
  let winsA = 0, winsB = 0;
  const line = (label, key, show = fmt, icon = "", low = false) => {
    const a = sa[key], b = sb[key];
    const aBest = low ? a < b : a > b, bBest = low ? b < a : b > a;
    if (aBest) winsA++; else if (bBest) winsB++;
    const pa = Math.max(0, a), pb = Math.max(0, b), tot = pa + pb || 1;
    return `<div class="cmp-row">
      <span class="cmp-v ${aBest ? "win" : ""}">${show(a)}</span>
      <div class="cmp-mid"><div class="cmp-lab">${icon}${label}</div>
        <div class="cmp-bar"><span class="a" style="flex:${pa / tot}"></span><span class="b" style="flex:${pb / tot}"></span></div></div>
      <span class="cmp-v ${bBest ? "win" : ""}">${show(b)}</span>
    </div>`;
  };
  const signed = (x) => (x > 0 ? "+" : "") + fmt(x);
  const gi = (src) => `<img class="gi" src="${src}" alt="">`;
  const sections = [
    ["Trophies", [
      line("Trophies", "trophies", fmt, IC.trophy),
      line("Highest trophies", "highest", fmt, IC.highest),
      line("Prestige trophies", "prestTro", fmt, gi("img/ic/prestige-trophy.webp")),
    ]],
    ["Ranked", [
      line(`Current points`, "ranked", fmt, IC.ranked),
      line(`Best of all time`, "rankedBest", fmt, IC.ranked),
    ]],
    ["Prestige & Fame", [
      line("Total prestige", "prestige", fmt, gi("img/prestige-total.png")),
      line("Prestige 3 brawlers", "pr3", fmt, prestigeBadge(3)),
      line("Prestige 2 brawlers", "pr2", fmt, prestigeBadge(2)),
      line("Prestige 1 brawlers", "pr1", fmt, prestigeBadge(1)),
      line("Fame credits", "fame", fmt, IC.credits),
      line("XP level", "xp", fmt, IC.xp),
    ]],
    ["Wins", [
      line("3v3 wins", "wins3", fmt, IC.v3),
      line("Solo wins", "solo", fmt, IC.solo),
      line("Duo wins", "duo", fmt, IC.duo),
      line("Longest win streak", "streak", fmt, IC.streak),
    ]],
    ["Brawler progress", [
      line("Brawlers unlocked", "brawlers", fmt, gi("img/ic/unlock.png")),
      line("Power 11 brawlers", "p11", fmt, IC.power11),
      line("Average power", "avgPower", (x) => x.toFixed(2), IC.power),
      line("Gadgets", "gadgets", fmt, IC.gadget),
      line("Star Powers", "sp", fmt, IC.star),
      line("Gears", "gears", fmt, IC.gear),
      line("Hypercharges", "hc", fmt, IC.hyper),
      line("Buffies", "buffies", fmt, IC.buffie),
    ]],
    ...(sa.games || sb.games ? [["Recent form · last 25 games", [
      line("Win rate", "wr", (x) => x.toFixed(0) + "%", "🏆"),
      line("Trophies won", "tro", signed, IC.trophy),
      line("Star Player", "star", fmt, "⭐ "),
      line("Kills", "kills", fmt, "⚔ "),
      line("Deaths", "deaths", fmt, "💀 ", true),
      line("Kills per death", "kd", (x) => x.toFixed(2), "🎯 "),
    ]]] : []),
    ["KD6 Score", [line("KD6 Score", "score", (x) => x.toFixed(1), "🏅")]],
  ];
  const radar = radarSvg([
    { label: "Trophies", a: sa.trophies, b: sb.trophies },
    { label: "Ranked", a: sa.rankedBest, b: sb.rankedBest },
    { label: "Prestige", a: sa.prestige, b: sb.prestige },
    { label: "Fame", a: sa.fame, b: sb.fame },
    { label: "Wins", a: sa.wins3 + sa.solo + sa.duo, b: sb.wins3 + sb.solo + sb.duo },
    { label: "Collection", a: sa.gadgets + sa.sp + sa.gears + sa.hc + sa.buffies, b: sb.gadgets + sb.sp + sb.gears + sb.hc + sb.buffies },
    { label: "Win rate", a: sa.wr, b: sb.wr },
    { label: "K/D", a: sa.kd, b: sb.kd },
  ]);
  const h2h = h2hHtml(cmpH2H(LA, LB, A.tag, B.tag), A, B);

  const head = (p, side) => `<a class="card cmp-head ${side}" href="#/profil/${cleanTag(p.tag)}">
      ${img(iconImg(p.icon?.id), "icon", "avatar")}
      <div style="min-width:0"><h2 style="color:${esc(nameColor(p))}">${esc(p.name)}</h2>
        <div class="muted small">${esc(p.tag)} · Level ${p.expLevel}</div>
        <div class="head-badges">
          ${p.rankedRank ? `<span class="hb"><img src="${rankedIcon(p.rankedRank)}" alt="">${esc(rankFr(p.rankedRankName))}</span>` : ""}
          ${p.fameTierName ? `<span class="hb">${fameIcon(p.fameTierName)}${esc(fameName(p.fameTierName))}</span>` : ""}
        </div>
        <div class="big-num trophy" style="margin-top:6px">${fmt(p.trophies)}</div></div>
    </a>`;

  const rowsHtml = sections.map(([t, rows]) => `<h3 class="cmp-sec">${t}</h3>${rows.join("")}`).join("");
  const verdict = winsA === winsB ? "It's a tie!" : `${esc(winsA > winsB ? A.name : B.name)} wins`;

  const sig = (p, list, side) => {
    const t = "#" + cleanTag(p.tag);
    const top = [...(p.brawlers || [])].sort((x, y) => y.trophies - x.trophies).slice(0, 5);
    const use = {}, modes = {};
    for (const b of list.slice(0, 25)) {
      const me = findMe(b, t);
      if (me?.brawler) {
        const u = (use[me.brawler.id] ||= { id: me.brawler.id, name: me.brawler.name, ...tally() });
        addT(u, outcome(b, t));
      }
      const m = b.battle?.mode || b.event?.mode;
      if (m) modes[m] = (modes[m] || 0) + 1;
    }
    const main = Object.values(use).sort((x, y) => y.n - x.n)[0];
    const fav = Object.entries(modes).sort((x, y) => y[1] - x[1])[0];
    const p11 = (p.brawlers || []).filter((b) => b.trophies >= 1000).length;
    return `<div class="card sig ${side}">
      <h3 class="sig-name ${side === "a" ? "cmp-a" : "cmp-b"}">${esc(p.name)}</h3>
      <div class="sig-top">${top.map((b, i) => `<div class="sig-row">
        <span class="sig-n">${i + 1}</span>
        <img src="${portraitImg(b.id)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${brawlerImg(b.id)}'">
        <span class="sig-bn">${esc(cap(b.name))}</span>${brawlerBadge(b, "cmp-badge")}
        <strong class="sig-t">${IC.trophy}${fmt(b.trophies)}</strong></div>`).join("")}</div>
      <div class="sig-facts">
        <div><span class="muted small">Main right now</span><strong>${main ? `${esc(cap(main.name))} <span class="muted small">· ${main.n} games · ${(wrOf(main) * 100).toFixed(0)}% WR</span>` : "—"}</strong></div>
        <div><span class="muted small">Favorite mode</span><strong>${fav ? `${esc(modeName(fav[0]))} <span class="muted small">· ${fav[1]} / ${Math.min(25, list.length)} games</span>` : "—"}</strong></div>
        <div><span class="muted small">Brawlers at 1000+</span><strong>${p11}</strong></div>
      </div></div>`;
  };

  body.innerHTML = `
    <div class="cmp-heads">${head(A, "a")}<div class="cmp-score">
        <div class="cmp-big"><span class="a">${winsA}</span> – <span class="b">${winsB}</span></div>
        <div class="small muted">stats won</div><div class="cmp-verdict">${verdict}</div></div>${head(B, "b")}</div>
    <div class="card cmp-table">${rowsHtml}</div>
    <h3 class="cmp-sec" style="margin-top:22px">Signature brawlers</h3>
    <div class="cmp-sigs">${sig(A, LA, "a")}${sig(B, LB, "b")}</div>
    <div class="cmp-duo" style="margin-top:22px">
      <div class="card cmp-radar-card"><h3 class="cmp-sec" style="margin-top:4px">Overview</h3>${radar}
        <div class="cmp-legend"><span><i class="a"></i>${esc(A.name)}</span><span><i class="b"></i>${esc(B.name)}</span></div>
        <div class="small muted" style="text-align:center">Each axis: the best of the two reaches the edge.</div></div>
      <div><h3 class="cmp-sec" style="margin-top:4px">Head to head</h3>${h2h}</div>
    </div>
    ${raceHtml(LA, LB, A, B)}`;
  bindRace();
}
