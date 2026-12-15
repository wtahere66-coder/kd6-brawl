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
  let A, B;
  try { [A, B] = await Promise.all([loadPlayer(tagA), loadPlayer(tagB)]); }
  catch (e) { body.innerHTML = errorBox(e.message); return; }
  const sa = cmpStats(A), sb = cmpStats(B);

  // Une ligne : valeur A | barre partagée | valeur B ; le plus grand est mis en avant
  let winsA = 0, winsB = 0;
  const line = (label, key, show = fmt, icon = "") => {
    const a = sa[key], b = sb[key];
    if (a > b) winsA++; else if (b > a) winsB++;
    const tot = a + b || 1;
    return `<div class="cmp-row">
      <span class="cmp-v ${a > b ? "win" : ""}">${show(a)}</span>
      <div class="cmp-mid"><div class="cmp-lab">${icon}${label}</div>
        <div class="cmp-bar"><span class="a" style="flex:${a / tot}"></span><span class="b" style="flex:${b / tot}"></span></div></div>
      <span class="cmp-v ${b > a ? "win" : ""}">${show(b)}</span>
    </div>`;
  };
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
    ["KD6 Score", [line("KD6 Score", "score", (x) => x.toFixed(1), "🏅")]],
  ];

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
