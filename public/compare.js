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
  const tagOf = (g) => {
    if (g.together) return `<span class="h2h-res tog">Together · ${g.res === "victory" ? "Win" : g.res === "defeat" ? "Loss" : "Draw"}</span>`;
    if (g.win === "draw") return `<span class="h2h-res draw">Draw</span>`;
    return `<span class="h2h-res ${g.win}">${esc(g.win === "a" ? A.name : B.name)} wins</span>`;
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

const cmpState = { q: "", sort: "diff" };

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
    <div id="cmp-body"></div>`;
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

  body.innerHTML = `
    <div class="cmp-heads">${head(A, "a")}<div class="cmp-score">
        <div class="cmp-big"><span class="a">${winsA}</span> – <span class="b">${winsB}</span></div>
        <div class="small muted">stats won</div><div class="cmp-verdict">${verdict}</div></div>${head(B, "b")}</div>
    <div class="cmp-duo">
      <div class="card cmp-radar-card"><h3 class="cmp-sec" style="margin-top:4px">Overview</h3>${radar}
        <div class="cmp-legend"><span><i class="a"></i>${esc(A.name)}</span><span><i class="b"></i>${esc(B.name)}</span></div>
        <div class="small muted" style="text-align:center">Each axis: the best of the two reaches the edge.</div></div>
      <div><h3 class="cmp-sec" style="margin-top:4px">Head to head</h3>${h2h}</div>
    </div>
    <div class="card cmp-table">${rowsHtml}</div>
    ${sec("Brawler by brawler", `
      <div class="toolbar">
        <input id="cmp-q" class="input" placeholder="🔍 Search a brawler" value="${esc(cmpState.q)}">
        <select id="cmp-sort">
          ${[["diff", "Sort: biggest gap"], ["a", `Sort: ${A.name}`], ["b", `Sort: ${B.name}`], ["name", "Sort: name"]]
            .map(([k, l]) => `<option value="${k}" ${cmpState.sort === k ? "selected" : ""}>${esc(l)}</option>`).join("")}
        </select>
        <span class="small muted" id="cmp-count"></span>
      </div>
      <div class="table-wrap"><table class="cmp-bt">
        <thead><tr><th class="num">${esc(A.name)}</th><th>Brawler</th><th>${esc(B.name)}</th></tr></thead>
        <tbody id="cmp-tb"></tbody></table></div>`)}`;

  const byA = Object.fromEntries((A.brawlers || []).map((b) => [b.id, b]));
  const byB = Object.fromEntries((B.brawlers || []).map((b) => [b.id, b]));
  const all = (brawlerList.length ? brawlerList : [...(A.brawlers || []), ...(B.brawlers || [])])
    .filter((b, i, arr) => arr.findIndex((x) => x.id === b.id) === i)
    .filter((b) => byA[b.id] || byB[b.id]);
  const cell = (b, other, side) => {
    if (!b) return `<td class="${side === "a" ? "num" : ""} muted">🔒</td>`;
    const win = b.trophies > (other?.trophies ?? -1);
    const badge = brawlerBadge(b, "cmp-badge");
    const val = `<span class="${win ? "wr-good" : ""}"><strong>${fmt(b.trophies)}</strong></span> <span class="muted small">P${b.power}</span>`;
    return side === "a" ? `<td class="num"><span class="cmp-cell">${val}${badge}</span></td>` : `<td><span class="cmp-cell">${badge}${val}</span></td>`;
  };
  const renderBt = () => {
    const q = cmpState.q.toLowerCase();
    const tr = (b) => (byA[b.id]?.trophies || 0), trB = (b) => (byB[b.id]?.trophies || 0);
    const sorters = {
      diff: (x, y) => Math.abs(tr(y) - trB(y)) - Math.abs(tr(x) - trB(x)),
      a: (x, y) => tr(y) - tr(x), b: (x, y) => trB(y) - trB(x),
      name: (x, y) => x.name.localeCompare(y.name),
    };
    const list = all.filter((b) => b.name.toLowerCase().includes(q)).sort(sorters[cmpState.sort]);
    const ahead = all.filter((b) => tr(b) > trB(b)).length, behind = all.filter((b) => trB(b) > tr(b)).length;
    document.getElementById("cmp-count").innerHTML = `Ahead on: <strong class="cmp-a">${esc(A.name)} ${ahead}</strong> · <strong class="cmp-b">${esc(B.name)} ${behind}</strong>`;
    document.getElementById("cmp-tb").innerHTML = list.map((b) => `<tr>
      ${cell(byA[b.id], byB[b.id], "a")}
      <td><div class="player-cell"><img src="${portraitImg(b.id)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${brawlerImg(b.id)}'"><span style="font-weight:600">${esc(cap(b.name))}</span></div></td>
      ${cell(byB[b.id], byA[b.id], "b")}</tr>`).join("") || `<tr><td colspan="3" class="muted">No brawlers.</td></tr>`;
  };
  document.getElementById("cmp-q").oninput = (e) => { cmpState.q = e.target.value; renderBt(); };
  document.getElementById("cmp-sort").onchange = (e) => { cmpState.sort = e.target.value; renderBt(); };
  renderBt();
}
