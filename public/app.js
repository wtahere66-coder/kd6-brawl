// KD6-Brawl — interface
const app = document.getElementById("app");
// « Mon compte » : chaque visiteur choisit SON compte avec le marque-page (gardé dans son navigateur)
const MY_TAG_KEY = "kd6-mon-compte";
const getMyTag = () => { try { return localStorage.getItem(MY_TAG_KEY) || ""; } catch { return ""; } };
function setMyTag(tag) {
  try { tag ? localStorage.setItem(MY_TAG_KEY, tag) : localStorage.removeItem(MY_TAG_KEY); } catch {}
  updateMyLink();
}
// Le lien « Mon profil » du menu ouvre le compte choisi, sinon l'accueil pour le chercher
function updateMyLink() {
  const a = document.querySelector('a[data-route="moi"]');
  if (!a) return;
  const t = getMyTag();
  a.href = t ? `#/profil/${t}` : "#/";
  a.title = t ? "Your account" : "Find your account, then press the bookmark on your profile";
}
const CDN = "https://cdn.brawlify.com";
let DEMO_MODE = false;
let READ_ONLY = false; // visiteur via le lien partagé : rien n'est modifiable
// Logos du jeu (dossier img/ic)
const ICON_FILES = { trophy: "trophy.png", ranked: "ranked.png", power: "power.png", power11: "power11.png", gadget: "gadget.png",
  star: "starpower.png", gear: "gear.png", hyper: "hypercharge.webp", buffie: "buffie.png", records: "records.png", highest: "highest.png", solo: "solo.png", streak: "streak.png", v3: "3v3.png", duo: "duo.png", calendar: "calendar.png", xp: "xp.png",
  card: "battlecard.png", location: "location.png", lastplayed: "lastplayed.png", credits: "credits.png", playtime: "playtime.png",
  tier35: "tier35.webp", oldprestige: "oldprestige.png" };
const IC = Object.fromEntries(Object.entries(ICON_FILES).map(([k, f]) => [k, `<img class="gi" src="img/ic/${f}" alt="">`]));
let brawlerIds = {}; // NOM -> id
let brawlerList = [];

const MODE_FR = {
  gemGrab: "Gem Grab", brawlBall: "Brawl Ball", heist: "Heist", bounty: "Bounty",
  knockout: "Knockout", hotZone: "Hot Zone", soloShowdown: "Solo Showdown",
  duoShowdown: "Duo Showdown", trioShowdown: "Trio Showdown", wipeout: "Wipeout",
  duels: "Duels", siege: "Siege", basketBrawl: "Basket Brawl", volleyBrawl: "Volley Brawl",
  payload: "Payload", bossFight: "Boss Fight", roboRumble: "Robo Rumble", bigGame: "Big Game", unknown: "Other",
};
const COUNTRIES = [["global", "🌍 Global"], ["FR", "🇫🇷 France"], ["BE", "🇧🇪 Belgium"], ["CH", "🇨🇭 Switzerland"], ["CA", "🇨🇦 Canada"],
  ["MA", "🇲🇦 Morocco"], ["DZ", "🇩🇿 Algeria"], ["TN", "🇹🇳 Tunisia"], ["US", "🇺🇸 United States"], ["DE", "🇩🇪 Germany"],
  ["ES", "🇪🇸 Spain"], ["IT", "🇮🇹 Italy"], ["BR", "🇧🇷 Brazil"], ["GB", "🇬🇧 United Kingdom"]];

// ---------- Utilitaires ----------
// Échappe le texte, et retire les codes couleur du jeu dans les pseudos/clubs (ex. « <c5>Elox</c> »)
const esc = (s) => String(s ?? "").replace(/<\/?c\d*>/gi, "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const pct = (x) => (x * 100).toFixed(1) + "%";
const cap = (s) => String(s).toLowerCase().replace(/(^|[\s.-])\S/g, (c) => c.toUpperCase());
const modeName = (m) => {
  if (MODE_FR[m]) return MODE_FR[m];
  const five = String(m).match(/^(.*?)5[vV]5$/); // ex. brawlBall5V5 -> « Brawlball 5v5 »
  if (five) return `${modeName(five[1])} 5v5`;
  return cap(String(m).replace(/([A-Z])/g, " $1"));
};
const cleanTag = (t) => String(t).replace(/^#/, "").toUpperCase().replace(/O/g, "0").trim();
const brawlerImg = (nameOrId) => {
  const id = typeof nameOrId === "number" ? nameOrId : brawlerIds[nameOrId];
  if (LOCAL_PORTRAITS.has(id)) return `img/portraits/${id}.png`;
  return id ? `${CDN}/brawlers/borderless/${id}.png` : "";
};
const iconImg = (id) => `${CDN}/profile-icons/regular/${id}.png`;
const img = (src, alt, cls = "") => `<img ${cls ? `class="${cls}"` : ""} src="${src}" alt="${esc(alt)}" loading="lazy" onerror="this.style.visibility='hidden'">`;
const parseTime = (t) => new Date(t.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, "$1-$2-$3T$4:$5:$6"));
const ago = (d) => {
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};
const nameColor = (p) => (p.nameColor ? "#" + p.nameColor.slice(-6) : "#ffffff");
const rankClass = (t) => (t >= 2000 ? "r-ultra" : t >= 1500 ? "r-legend" : t >= 1000 ? "r-mythic" : t >= 750 ? "r-epic" : t >= 500 ? "r-rare" : "r-common");
const loading = (msg = "Loading…") => `<div class="loading"><div class="spinner"></div>${msg}</div>`;
const errorBox = (msg) => `<div class="error">⚠ ${esc(msg)}</div>`;

async function api(path) {
  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 250));
    return window.DEMO.get(path);
  }
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 404 ? "Not found. Check the tag." : data.error || `Error ${res.status}`);
  return data;
}

function getRecent() { try { return JSON.parse(localStorage.getItem("recent") || "[]"); } catch { return []; } }
function addRecent(p) {
  try {
    const list = [{ tag: p.tag, name: p.name }, ...getRecent().filter((r) => r.tag !== p.tag)].slice(0, 6);
    localStorage.setItem("recent", JSON.stringify(list));
  } catch {}
}

// ---------- Recherche par tag ou pseudo ----------
const looksLikeTag = (v) => v.trim().startsWith("#") || /^[0289PYLQGRJCUV]{6,}$/.test(cleanTag(v));

function setupSearch() {
  const input = document.getElementById("tag");
  const box = document.getElementById("suggest");
  let timer, lastQ = "";
  const show = (html) => { box.innerHTML = html; box.hidden = !html; };
  const results = async (q) => {
    if (DEMO_MODE) return { items: [], known: 0 };
    return api(`/api/search?q=${encodeURIComponent(q)}`);
  };
  const renderList = (r, q) => r.items.length
    ? r.items.map((p) => `<a class="sug" href="#/profil/${cleanTag(p.tag)}">
        ${img(iconImg(p.icon || 28000000), "")}
        <span class="sug-name">${esc(p.name)}<span class="muted small"> ${esc(p.tag)}</span></span>
        ${p.trophies ? `<span class="small trophy">${fmt(p.trophies)}</span>` : ""}</a>`).join("")
    : `<div class="sug-empty">No player named "${esc(q)}" among the ${fmt(r.known)} players the site knows. Try their <strong>#tag</strong>.</div>`;

  input.oninput = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2 || looksLikeTag(q)) { show(""); return; }
    timer = setTimeout(async () => {
      lastQ = q;
      try { const r = await results(q); if (lastQ === q) show(renderList(r, q)); } catch { show(""); }
    }, 250);
  };
  if (!window._sugClose) {
    window._sugClose = true;
    document.addEventListener("click", (e) => {
      const b = document.getElementById("suggest");
      if (b && !e.target.closest(".search-wrap")) b.hidden = true;
    });
  }
  // Va au profil, même si c'est déjà la page ouverte (sinon rien ne bougeait)
  const go = (tag) => {
    const h = `#/profil/${cleanTag(tag)}`;
    if (location.hash === h) route(); else location.hash = h;
  };
  document.getElementById("search").onsubmit = async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    const btn = e.target.querySelector("button");
    if (!q) { input.focus(); show(`<div class="sug-empty">Type a <strong>#tag</strong> (for example #2Y2L0UC0LL) or a player name.</div>`); return; }
    if (looksLikeTag(q)) { go(q); return; }
    btn.disabled = true; btn.textContent = "Searching…";
    try {
      const r = await results(q);
      const exact = r.items.filter((p) => p.name.toLowerCase() === q.toLowerCase());
      if (exact.length === 1) go(exact[0].tag);
      else show(renderList(r, q));
    } catch (err) { show(`<div class="sug-empty">${esc(err.message)}</div>`); }
    finally { btn.disabled = false; btn.textContent = "Search"; }
  };
}

// ---------- Pages ----------
function pageHome() {
  const recent = getRecent();
  app.innerHTML = `
    <section class="hero">
      <div class="hero-kicker">Stats · Rankings · Meta</div>
      <h1>Rule the arena with <span class="grad-text">KD6-Brawl</span></h1>
      <p>Enter a tag or a player name to see a player's profile, brawlers and latest battles.</p>
      <div class="search-wrap">
        <form class="search" id="search">
          <span class="search-hash">🔍</span>
          <input id="tag" placeholder="#TAG or player name" autocomplete="off" />
          <button class="btn">Search</button>
        </form>
        <div class="suggest" id="suggest" hidden></div>
      </div>
      ${recent.length ? `<div class="chips">${recent.map((r) => `<a class="chip" href="#/profil/${cleanTag(r.tag)}">${esc(r.name)}</a>`).join("")}</div>` : ""}
      <p class="small muted" style="margin-top:18px">With the <strong>#tag</strong>, every account can be found. By name, the site only finds players it already knows: the 45,000+ trophy players it has explored, plus the ones it has already seen.</p>
      <p class="small" id="crawl-info" style="margin-top:6px"></p>
    </section>
    <h2 class="section-title">⭐ My account</h2>
    <div id="my-card">${loading()}</div>
    `;
  setupSearch();
  if (!DEMO_MODE) api("/api/crawl").then((c) => {
    const el = document.getElementById("crawl-info");
    if (!el) return;
    el.innerHTML = `🔎 <strong>${fmt(c.known45)}</strong> known players with ${fmt(c.minTrophies)}+ trophies (${fmt(c.known)} in total) · ` +
      (c.running ? `<span class="wr-good">exploring: country ${c.country + 1}/${c.countries}</span>`
        : c.lastFinished ? `last full exploration ${ago(new Date(c.lastFinished))}` : `exploration starting soon`);
  }).catch(() => {});
  const MY_TAG = getMyTag();
  if (!MY_TAG) {
    document.getElementById("my-card").innerHTML = `<div class="card mine-hint"><img src="img/bookmark.png" alt="">
      <span>Find your account with your <strong>tag</strong> or your <strong>name</strong>, then press the
      <strong>"This is my account"</strong> bookmark on your profile. It will then open straight from <strong>My profile</strong>.</span></div>`;
    return;
  }
  api(`/api/player/${MY_TAG}`).then((p) => {
    document.getElementById("my-card").innerHTML = `
      <a class="card featured" href="#/profil/${MY_TAG}">
        <div class="featured-glow"></div>
        ${img(iconImg(p.icon?.id), "icon", "avatar")}
        <div class="featured-info">
          <div class="owner-badge">MY ACCOUNT</div>
          <h3 style="color:${esc(nameColor(p))}">${esc(p.name)}</h3>
          <div class="muted small">${esc(p.tag)} · Level ${p.expLevel}${p.club?.name ? ` · <img class="club-ico" src="img/club.webp" alt=""> ${esc(p.club.name)}` : ""}</div>
        </div>
        <div class="featured-trophies">
          <div class="big-num trophy">${fmt(p.trophies)}</div>
          <div class="small muted">Best ${fmt(p.highestTrophies)}</div>
          <span class="chip" style="margin-top:8px;display:inline-block">View profile →</span>
        </div>
      </a>`;
  }).catch((e) => (document.getElementById("my-card").innerHTML = errorBox(e.message)));
}

const rankState = { type: "players", country: "global", brawler: "" };
async function pageRankings() {
  const s = rankState;
  if (!s.brawler && brawlerList[0]) s.brawler = String(brawlerList[0].id);
  app.innerHTML = `
    <h1>Rankings</h1>
    <p class="muted">${s.type === "ranked" ? "Best Ranked players by points. The game has no official Ranked leaderboard, so KD6-Brawl builds this one by scanning the Ranked games of top players (Masters and Pro). Updated every 30 min; the first load can take up to a minute." : "Top 200 players, clubs and brawlers, global or by country."}</p>
    <div class="toolbar">
      <div class="tabs" id="rtabs">
        ${[["players", "Players"], ["ranked", "Ranked"], ["clubs", "Clubs"], ["brawlers", "By brawler"]].map(([k, l]) =>
          `<button data-k="${k}" class="${s.type === k ? "active" : ""}">${l}</button>`).join("")}
      </div>
      <select id="country">${COUNTRIES.map(([c, l]) => `<option value="${c}" ${c === s.country ? "selected" : ""}>${l}</option>`).join("")}</select>
      ${s.type === "brawlers" ? `<select id="rbrawler">${[...brawlerList].sort((a, b) => a.name.localeCompare(b.name))
        .map((b) => `<option value="${b.id}" ${String(b.id) === s.brawler ? "selected" : ""}>${esc(cap(b.name))}</option>`).join("")}</select>` : ""}
    </div>
    <div id="rtable">${loading()}</div>`;
  document.querySelectorAll("#rtabs button").forEach((b) => (b.onclick = () => { s.type = b.dataset.k; pageRankings(); }));
  document.getElementById("country").onchange = (e) => { s.country = e.target.value; pageRankings(); };
  const rb = document.getElementById("rbrawler");
  if (rb) rb.onchange = (e) => { s.brawler = e.target.value; pageRankings(); };

  const url = s.type === "brawlers" ? `/api/rankings/${s.country}/brawlers/${s.brawler}` : `/api/rankings/${s.country}/${s.type}`;
  try {
    if (s.type === "ranked") {
      document.getElementById("rtable").innerHTML = loading("Building the Ranked leaderboard…");
      const data = await api(`/api/rankings/${s.country}/ranked`);
      const rows = data.items || [];
      document.getElementById("rtable").innerHTML = rows.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Player</th><th>Rank</th><th class="num">Best</th><th class="num">Points</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td class="pos p${r.rank}">${r.rank}</td>
          <td><div class="player-cell">${img(iconImg(r.icon?.id), "icon")}
            <div><a href="#/profil/${cleanTag(r.tag)}" style="color:#${(r.nameColor || "0xffffffff").slice(-6)}">${esc(r.name)}</a>
            <div class="small muted">${esc(r.club?.name || "—")}</div></div></div></td>
          <td><span class="rk-tier">${r.rankedRank ? `<img src="${rankedIcon(r.rankedRank)}" alt="">` : ""}${esc(rankFr(r.rankedRankName || ""))}</span></td>
          <td class="num muted">${fmt(r.highestAllTimeRankedElo)}</td>
          <td class="num" style="font-weight:700;color:var(--accent)">${fmt(r.rankedElo)}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="muted">No ranked data for this region.</p>`;
      return;
    }
    const data = await api(url);
    const rows = data.items || [];
    const isClub = s.type === "clubs";
    document.getElementById("rtable").innerHTML = rows.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>${isClub ? "Club" : "Player"}</th><th>${isClub ? "Members" : "Club"}</th><th class="num">Trophies</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td class="pos p${r.rank}">${r.rank}</td>
          <td><div class="player-cell">
            ${isClub ? img(`${CDN}/club-badges/regular/${r.badgeId}.png`, "badge") : img(iconImg(r.icon?.id), "icon")}
            ${isClub ? `<span style="font-weight:600">${esc(r.name)}</span>` : `<a href="#/profil/${cleanTag(r.tag)}" style="color:#${(r.nameColor || "0xffffffff").slice(-6)}">${esc(r.name)}</a>`}
          </div></td>
          <td class="muted">${isClub ? `${r.memberCount}/30` : esc(r.club?.name || "—")}</td>
          <td class="num trophy">${fmt(r.trophies)}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="muted">No data for this ranking.</p>`;
  } catch (e) {
    document.getElementById("rtable").innerHTML = errorBox(e.message);
  }
}

// ---------- Méta ----------
function computeTiers(list) {
  // Tous les brawlers sortis sont classés, même ceux que personne ne joue.
  const byName = Object.fromEntries(list.map((b) => [b.name, b]));
  const names = brawlerList.length ? brawlerList.map((b) => b.name) : list.map((b) => b.name);
  const full = names.map((n) => byName[n] || { name: n, picks: 0, wins: 0, winRate: 0 });
  const total = full.reduce((s, b) => s + b.picks, 0) || 1;
  // Lissage bayésien : un brawler peu joué est ramené vers 47 % tant qu'il n'a pas prouvé qu'il est fort.
  const K = 35, PRIOR = 0.47;
  const scored = full.map((b) => ({
    ...b, lowData: b.picks < 10, pickRate: b.picks / total,
    score: (b.wins + K * PRIOR) / (b.picks + K) + Math.min(0.03, (b.picks / total) * 0.5),
  })).sort((a, b) => b.score - a.score);
  const cuts = [["S", 0.08], ["A", 0.22], ["B", 0.45], ["C", 0.67], ["D", 0.87], ["F", 1]];
  return cuts.map(([tier, upTo], i) => {
    const from = Math.floor((cuts[i - 1]?.[1] || 0) * scored.length);
    return { tier, members: scored.slice(from, Math.floor(upTo * scored.length)) };
  });
}

// Portrait carré du brawler (pour la tier list)
// Portraits officiels du Fan Kit pour les brawlers dont l'icône Brawlify est dépassée (Colt, Jessie)
const LOCAL_PORTRAITS = new Set([16000001, 16000007]);
const portraitImg = (nameOrId) => {
  const id = typeof nameOrId === "number" ? nameOrId : brawlerIds[nameOrId];
  if (LOCAL_PORTRAITS.has(id)) return `img/portraits/${id}.png`;
  return id ? `${CDN}/brawlers/borders/${id}.png` : "";
};

function tierListHtml(tiers, title = "") {
  return `<div class="tl">
    ${title ? `<div class="tl-head"><span>${esc(title)}</span><span class="tl-brand"><b>KD6</b>-Brawl</span></div>` : ""}
    ${tiers.map((t) => `
    <div class="tl-row">
      <div class="tl-label" style="background:var(--t-${t.tier.toLowerCase()})">${t.tier}</div>
      <div class="tl-items">${t.members.map((b) => `
        <div class="tl-item ${b.lowData ? "low" : ""}" title="${esc(cap(b.name))} — ${b.picks ? `${pct(b.winRate)} win rate · ${fmt(b.picks)} battles` : "not played by top players"}${b.picks && b.lowData ? " (little data)" : ""}">
          <img src="${portraitImg(b.name)}" alt="${esc(cap(b.name))}" loading="lazy" onerror="this.src='${brawlerImg(b.name)}'">
          <span class="tl-wr">${b.picks ? Math.round(b.winRate * 100) + "%" : "?"}</span>
        </div>`).join("")}</div>
    </div>`).join("")}
  </div>`;
}

const metaState = { mode: "all", sort: "score" };
async function pageMeta() {
  app.innerHTML = `<h1>Current meta</h1><div id="meta">${loading("Analyzing top players' battles… (can take ~30 s the first time)")}</div>`;
  let meta;
  try { meta = await api("/api/meta"); } catch (e) { document.getElementById("meta").innerHTML = errorBox(e.message); return; }
  const render = () => {
    const s = metaState;
    const list = s.mode === "all" ? meta.brawlers : meta.modes[s.mode] || [];
    const tiers = computeTiers(list);
    const rows = tiers.flatMap((t) => t.members.map((m) => ({ ...m, tier: t.tier })));
    const sorters = { score: (a, b) => b.score - a.score, winRate: (a, b) => b.winRate - a.winRate, picks: (a, b) => b.picks - a.picks };
    rows.sort(sorters[s.sort]);
    const maxPick = Math.max(...rows.map((r) => r.pickRate), 0.0001);
    document.getElementById("meta").innerHTML = `
      <p class="muted">Based on <strong>${fmt(meta.battles)}</strong> ranked battles from the <strong>${meta.sampledPlayers}</strong> best players in the world · updated ${ago(new Date(meta.updatedAt))}.</p>
      <div class="toolbar">
        <select id="mmode">
          <option value="all">All modes</option>
          ${Object.keys(meta.modes).sort().map((m) => `<option value="${m}" ${m === s.mode ? "selected" : ""}>${esc(modeName(m))}</option>`).join("")}
        </select>
      </div>
      <h2>Tier list</h2>
      ${tierListHtml(tiers, `Tier list · ${s.mode === "all" ? "All modes" : modeName(s.mode)}`)}
      <p class="small muted" style="margin-top:8px">Hover a brawler to see its name and win rate. All ${tiers.reduce((n, t) => n + t.members.length, 0)} brawlers are ranked: rarely played ones (slightly greyed out) are placed carefully because of the lack of data.</p>
      <h2>Detailed stats</h2>
      <div class="toolbar"><div class="tabs" id="msort">
        ${[["score", "Meta score"], ["winRate", "Win rate"], ["picks", "Popularity"]].map(([k, l]) =>
          `<button data-k="${k}" class="${s.sort === k ? "active" : ""}">${l}</button>`).join("")}
      </div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Tier</th><th>Brawler</th><th class="num">Win rate</th><th>Popularity</th><th class="num">Battles</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td><strong style="color:var(--t-${r.tier.toLowerCase()})">${r.tier}</strong></td>
          <td><div class="player-cell">${img(brawlerImg(r.name), r.name)}<span style="font-weight:600">${esc(cap(r.name))}</span></div></td>
          <td class="num ${!r.picks ? "muted" : r.winRate >= 0.55 ? "wr-good" : r.winRate < 0.45 ? "wr-bad" : ""}">${r.picks ? pct(r.winRate) : "—"}</td>
          <td>${pct(r.pickRate)}<span class="pct-bar"><span style="width:${(r.pickRate / maxPick) * 100}%"></span></span></td>
          <td class="num muted">${fmt(r.picks)}</td>
        </tr>`).join("")}</tbody>
      </table></div>
      <p class="small muted">Meta score = smoothed win rate (so a rarely played brawler isn't overrated) + a small popularity bonus.</p>`;
    document.getElementById("mmode").onchange = (e) => { s.mode = e.target.value; render(); };
    document.querySelectorAll("#msort button").forEach((b) => (b.onclick = () => { s.sort = b.dataset.k; render(); }));
  };
  render();
}

// Ouvre une map en grand (clic n'importe où pour fermer)
function openMap(src, name) {
  const modal = document.createElement("div");
  modal.className = "modal map-modal";
  modal.innerHTML = `<div class="map-view"><h3>${name}</h3><img src="${src}" alt=""><div class="small muted">Click anywhere to close</div></div>`;
  modal.onclick = () => modal.remove();
  document.body.appendChild(modal);
}

async function pageEvents() {
  app.innerHTML = `<h1>Current events</h1><p class="muted">Current mode and map rotation, with the strongest brawlers for each mode.</p><div id="ev">${loading()}</div>`;
  let events;
  try { events = await api("/api/events"); } catch (e) { document.getElementById("ev").innerHTML = errorBox(e.message); return; }
  const endOf = (e) => new Date(e.endTime.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, "$1-$2-$3T$4:$5:$6"));
  events.sort((a, b) => endOf(a) - endOf(b));
  const left = (d) => {
    const m = Math.max(0, Math.round((d - Date.now()) / 60000));
    return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
  };
  // Les événements s'affichent tout de suite, les meilleurs choix arrivent quand la méta est prête
  document.getElementById("ev").innerHTML = `<div class="events">${events.map((e, i) => `
    <div class="card event">
      <div class="ev-map" data-map="${CDN}/maps/regular/${e.event.id}.png" data-name="${esc(e.event.map || "")}" title="Click to see the full map"
        style="--bg:url('${CDN}/maps/regular/${e.event.id}.png')">
        <img src="${CDN}/maps/regular/${e.event.id}.png" alt="${esc(e.event.map || "")}" loading="lazy" onerror="this.parentNode.classList.add('none')">
        <span class="ev-zoom">🔍</span>
      </div>
      <div class="ev-body">
        <div class="mode">${esc(modeName(e.event.mode))}</div>
        <h3>${esc(e.event.map || "—")}</h3>
        <div class="small muted">⏳ Ends in ${left(endOf(e))}</div>
        <div class="ev-best" id="ev-best-${i}"><span class="muted small">Finding the best picks…</span></div>
        <div class="ev-next" id="ev-next-${i}"></div>
      </div>
    </div>`).join("")}</div>
    <h2 style="margin-top:34px">Past maps</h2>
    <p class="muted small">Maps that were recently in rotation, found in the battles saved by the site.</p>
    <div id="ev-past">${loading()}</div>`;
  // Maps déjà vues : prochaines maps probables (par mode) + anciennes maps
  const mapThumb = (e) => `${CDN}/maps/regular/${e.id}.png`;
  const agoTxt = (t) => { const h = Math.round((Date.now() - t) / 3600e3); return h < 1 ? "less than 1 h ago" : h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`; };
  api("/api/events/seen").then((seen) => {
    const active = new Set(events.map((e) => e.event.id));
    events.forEach((e, i) => {
      const el = document.getElementById(`ev-next-${i}`);
      if (!el) return;
      // Les maps du même mode pas vues depuis le plus longtemps reviennent en général les premières
      const next = seen.filter((s) => s.mode === e.event.mode && !active.has(s.id)).sort((a, b) => a.last - b.last).slice(0, 3);
      el.innerHTML = next.length ? `<div class="small muted">Next maps:</div>
        <div class="ev-next-list">${next.map((s) => `<div class="ev-mini" data-map="${mapThumb(s)}" data-name="${esc(s.map)}"><img src="${mapThumb(s)}" alt="" loading="lazy"><span>${esc(s.map)}</span></div>`).join("")}</div>` : "";
    });
    const past = seen.filter((s) => !active.has(s.id) && Date.now() - s.last < 3 * 86400e3).slice(0, 24);
    document.getElementById("ev-past").innerHTML = past.length ? `<div class="ev-past">${past.map((s) => `
      <div class="card ev-past-card ev-mini" data-map="${mapThumb(s)}" data-name="${esc(s.map)}">
        <div class="ev-past-img" style="--bg:url('${mapThumb(s)}')"><img src="${mapThumb(s)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></div>
        <div class="ev-body"><div class="mode">${esc(modeName(s.mode))}</div><h3>${esc(s.map)}</h3><div class="small muted">Seen ${agoTxt(s.last)}</div></div>
      </div>`).join("")}</div>` : `<p class="muted">No past maps saved yet. The list fills up by itself over time.</p>`;
    document.querySelectorAll(".ev-mini[data-map]").forEach((m) => (m.onclick = () => openMap(m.dataset.map, m.dataset.name)));
  }).catch(() => (document.getElementById("ev-past").innerHTML = `<p class="muted">Past maps unavailable.</p>`));
  // Clic sur une map = elle s'ouvre en grand
  document.querySelectorAll(".ev-map[data-map]").forEach((m) => (m.onclick = () => {
    if (!m.classList.contains("none")) openMap(m.dataset.map, m.dataset.name);
  }));
  const meta = await api("/api/meta").catch(() => null);
  events.forEach((e, i) => {
    const el = document.getElementById(`ev-best-${i}`);
    if (!el) return;
    const list = meta?.modes[e.event.mode];
    const best = list ? computeTiers(list).flatMap((t) => t.members).filter((b) => b.picks >= 5).slice(0, 5) : [];
    el.innerHTML = best.length
      ? `<div class="small muted">Best picks:</div><div class="ev-picks">${best.map((b) => `<span title="${esc(cap(b.name))} — ${pct(b.winRate)} win rate">${img(portraitImg(b.name), b.name)}</span>`).join("")}</div>`
      : `<span class="muted small">Not enough ranked battles for this mode.</span>`;
  });
}

// ---------- Routeur ----------
function route() {
  const [, page, arg, sub] = location.hash.split("/");
  const active = ["classements", "meta", "evenements", "brawlers", "compare"].includes(page) ? page
    : page === "profil" && arg && cleanTag(arg) === getMyTag() ? "moi" : "accueil";
  updateMyLink();
  document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === active));
  window.scrollTo(0, 0);
  if (page === "profil" && arg) return pageProfile(cleanTag(arg), sub || "profil");
  if (page === "classements") return pageRankings();
  if (page === "meta") return pageMeta();
  if (page === "evenements") return pageEvents();
  if (page === "brawlers") return pageBrawlers();
  if (page === "compare") return pageCompare(arg, sub);
  pageHome();
}

async function start() {
  try {
    const res = await fetch("/api/status");
    const st = await res.json();
    DEMO_MODE = !st.live;
    READ_ONLY = Boolean(st.readOnly);
    document.body.classList.toggle("read-only", READ_ONLY);
  } catch { DEMO_MODE = true; }
  document.getElementById("demo-banner").hidden = !DEMO_MODE;
  try {
    const b = await api("/api/brawlers");
    brawlerList = b.items || [];
    brawlerIds = Object.fromEntries(brawlerList.map((x) => [x.name, x.id]));
  } catch {}
  window.addEventListener("hashchange", route);
  route();
}
