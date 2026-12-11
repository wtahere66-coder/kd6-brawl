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
  a.title = t ? "Ton compte" : "Cherche ton compte, puis appuie sur le marque-page sur ton profil";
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
  gemGrab: "Razzia de gemmes", brawlBall: "Brawlball", heist: "Braquage", bounty: "Prime",
  knockout: "Hors-jeu", hotZone: "Zone réservée", soloShowdown: "Survivant solo",
  duoShowdown: "Survivant duo", trioShowdown: "Survivant trio", wipeout: "Élimination",
  duels: "Duels", siege: "Siège", basketBrawl: "Basket Brawl", volleyBrawl: "Volley Brawl",
  payload: "Convoi", bossFight: "Boss", roboRumble: "Robo-attaque", bigGame: "Chasse au gros", unknown: "Autre",
};
const COUNTRIES = [["global", "🌍 Mondial"], ["FR", "🇫🇷 France"], ["BE", "🇧🇪 Belgique"], ["CH", "🇨🇭 Suisse"], ["CA", "🇨🇦 Canada"],
  ["MA", "🇲🇦 Maroc"], ["DZ", "🇩🇿 Algérie"], ["TN", "🇹🇳 Tunisie"], ["US", "🇺🇸 États-Unis"], ["DE", "🇩🇪 Allemagne"],
  ["ES", "🇪🇸 Espagne"], ["IT", "🇮🇹 Italie"], ["BR", "🇧🇷 Brésil"], ["GB", "🇬🇧 Royaume-Uni"]];

// ---------- Utilitaires ----------
// Échappe le texte, et retire les codes couleur du jeu dans les pseudos/clubs (ex. « <c5>Elox</c> »)
const esc = (s) => String(s ?? "").replace(/<\/?c\d*>/gi, "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => Number(n || 0).toLocaleString("fr-FR");
const pct = (x) => (x * 100).toFixed(1) + " %";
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
  if (m < 60) return `il y a ${m} min`;
  if (m < 1440) return `il y a ${Math.round(m / 60)} h`;
  return `il y a ${Math.round(m / 1440)} j`;
};
const nameColor = (p) => (p.nameColor ? "#" + p.nameColor.slice(-6) : "#ffffff");
const rankClass = (t) => (t >= 2000 ? "r-ultra" : t >= 1500 ? "r-legend" : t >= 1000 ? "r-mythic" : t >= 750 ? "r-epic" : t >= 500 ? "r-rare" : "r-common");
const loading = (msg = "Chargement…") => `<div class="loading"><div class="spinner"></div>${msg}</div>`;
const errorBox = (msg) => `<div class="error">⚠ ${esc(msg)}</div>`;

async function api(path) {
  if (DEMO_MODE) {
    await new Promise((r) => setTimeout(r, 250));
    return window.DEMO.get(path);
  }
  const res = await fetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 404 ? "Introuvable. Vérifie le tag." : data.error || `Erreur ${res.status}`);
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
    : `<div class="sug-empty">Aucun joueur nommé « ${esc(q)} » parmi les ${fmt(r.known)} joueurs connus du site. Essaie avec son <strong>#tag</strong>.</div>`;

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
    if (!q) { input.focus(); show(`<div class="sug-empty">Tape un <strong>#tag</strong> (par exemple #2Y2L0UC0LL) ou un pseudo.</div>`); return; }
    if (looksLikeTag(q)) { go(q); return; }
    btn.disabled = true; btn.textContent = "Recherche…";
    try {
      const r = await results(q);
      const exact = r.items.filter((p) => p.name.toLowerCase() === q.toLowerCase());
      if (exact.length === 1) go(exact[0].tag);
      else show(renderList(r, q));
    } catch (err) { show(`<div class="sug-empty">${esc(err.message)}</div>`); }
    finally { btn.disabled = false; btn.textContent = "Rechercher"; }
  };
}

// ---------- Pages ----------
function pageHome() {
  const recent = getRecent();
  app.innerHTML = `
    <section class="hero">
      <div class="hero-kicker">Stats · Classements · Méta</div>
      <h1>Domine l'arène avec <span class="grad-text">KD6-Brawl</span></h1>
      <p>Entre un tag ou un pseudo pour voir le profil, les brawlers et les dernières parties d'un joueur.</p>
      <div class="search-wrap">
        <form class="search" id="search">
          <span class="search-hash">🔍</span>
          <input id="tag" placeholder="#TAG ou pseudo du joueur" autocomplete="off" />
          <button class="btn">Rechercher</button>
        </form>
        <div class="suggest" id="suggest" hidden></div>
      </div>
      ${recent.length ? `<div class="chips">${recent.map((r) => `<a class="chip" href="#/profil/${cleanTag(r.tag)}">${esc(r.name)}</a>`).join("")}</div>` : ""}
      <p class="small muted" style="margin-top:18px">Avec le <strong>#tag</strong>, tous les comptes sont trouvables. Par pseudo, le site trouve les joueurs qu'il connaît : tous ceux à 45 000 trophées et plus qu'il a explorés, plus ceux déjà croisés.</p>
      <p class="small" id="crawl-info" style="margin-top:6px"></p>
    </section>
    <h2 class="section-title">⭐ Mon compte</h2>
    <div id="my-card">${loading()}</div>
    `;
  setupSearch();
  if (!DEMO_MODE) api("/api/crawl").then((c) => {
    const el = document.getElementById("crawl-info");
    if (!el) return;
    el.innerHTML = `🔎 <strong>${fmt(c.known45)}</strong> joueurs à ${fmt(c.minTrophies)}+ trophées connus (${fmt(c.known)} au total) · ` +
      (c.running ? `<span class="wr-good">exploration en cours : pays ${c.country + 1}/${c.countries}</span>`
        : c.lastFinished ? `dernière exploration complète ${ago(new Date(c.lastFinished))}` : `exploration bientôt lancée`);
  }).catch(() => {});
  const MY_TAG = getMyTag();
  if (!MY_TAG) {
    document.getElementById("my-card").innerHTML = `<div class="card mine-hint"><img src="img/bookmark.png" alt="">
      <span>Cherche ton compte avec ton <strong>tag</strong> ou ton <strong>pseudo</strong>, puis appuie sur le marque-page
      <strong>« C'est mon compte »</strong> sur ton profil. Il s'ouvrira ensuite directement avec <strong>Mon profil</strong>.</span></div>`;
    return;
  }
  api(`/api/player/${MY_TAG}`).then((p) => {
    document.getElementById("my-card").innerHTML = `
      <a class="card featured" href="#/profil/${MY_TAG}">
        <div class="featured-glow"></div>
        ${img(iconImg(p.icon?.id), "icône", "avatar")}
        <div class="featured-info">
          <div class="owner-badge">MON COMPTE</div>
          <h3 style="color:${esc(nameColor(p))}">${esc(p.name)}</h3>
          <div class="muted small">${esc(p.tag)} · Niveau ${p.expLevel}${p.club?.name ? ` · <img class="club-ico" src="img/club.webp" alt=""> ${esc(p.club.name)}` : ""}</div>
        </div>
        <div class="featured-trophies">
          <div class="big-num trophy">${fmt(p.trophies)}</div>
          <div class="small muted">Record ${fmt(p.highestTrophies)}</div>
          <span class="chip" style="margin-top:8px;display:inline-block">Voir le profil →</span>
        </div>
      </a>`;
  }).catch((e) => (document.getElementById("my-card").innerHTML = errorBox(e.message)));
}

const rankState = { type: "players", country: "global", brawler: "" };
async function pageRankings() {
  const s = rankState;
  if (!s.brawler && brawlerList[0]) s.brawler = String(brawlerList[0].id);
  app.innerHTML = `
    <h1>Classements</h1>
    <p class="muted">Top 200 des joueurs, clubs et brawlers — mondial ou par pays.</p>
    <div class="toolbar">
      <div class="tabs" id="rtabs">
        ${[["players", "Joueurs"], ["clubs", "Clubs"], ["brawlers", "Par brawler"]].map(([k, l]) =>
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
    const data = await api(url);
    const rows = data.items || [];
    const isClub = s.type === "clubs";
    document.getElementById("rtable").innerHTML = rows.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>#</th><th>${isClub ? "Club" : "Joueur"}</th><th>${isClub ? "Membres" : "Club"}</th><th class="num">Trophées</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td class="pos p${r.rank}">${r.rank}</td>
          <td><div class="player-cell">
            ${isClub ? img(`${CDN}/club-badges/regular/${r.badgeId}.png`, "badge") : img(iconImg(r.icon?.id), "icône")}
            ${isClub ? `<span style="font-weight:600">${esc(r.name)}</span>` : `<a href="#/profil/${cleanTag(r.tag)}" style="color:#${(r.nameColor || "0xffffffff").slice(-6)}">${esc(r.name)}</a>`}
          </div></td>
          <td class="muted">${isClub ? `${r.memberCount}/30` : esc(r.club?.name || "—")}</td>
          <td class="num trophy">${fmt(r.trophies)}</td>
        </tr>`).join("")}</tbody>
      </table></div>` : `<p class="muted">Aucune donnée pour ce classement.</p>`;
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
        <div class="tl-item ${b.lowData ? "low" : ""}" title="${esc(cap(b.name))} — ${b.picks ? `${pct(b.winRate)} de victoires · ${fmt(b.picks)} parties` : "pas joué par les meilleurs joueurs"}${b.picks && b.lowData ? " (peu de données)" : ""}">
          <img src="${portraitImg(b.name)}" alt="${esc(cap(b.name))}" loading="lazy" onerror="this.src='${brawlerImg(b.name)}'">
          <span class="tl-wr">${b.picks ? Math.round(b.winRate * 100) + " %" : "?"}</span>
        </div>`).join("")}</div>
    </div>`).join("")}
  </div>`;
}

const metaState = { mode: "all", sort: "score" };
async function pageMeta() {
  app.innerHTML = `<h1>Méta actuelle</h1><div id="meta">${loading("Analyse des parties des meilleurs joueurs… (peut prendre ~30 s la première fois)")}</div>`;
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
      <p class="muted">Basé sur <strong>${fmt(meta.battles)}</strong> parties classées des <strong>${meta.sampledPlayers}</strong> meilleurs joueurs mondiaux · mis à jour ${ago(new Date(meta.updatedAt))}.</p>
      <div class="toolbar">
        <select id="mmode">
          <option value="all">Tous les modes</option>
          ${Object.keys(meta.modes).sort().map((m) => `<option value="${m}" ${m === s.mode ? "selected" : ""}>${esc(modeName(m))}</option>`).join("")}
        </select>
      </div>
      <h2>Tier list</h2>
      ${tierListHtml(tiers, `Tier list · ${s.mode === "all" ? "Tous les modes" : modeName(s.mode)}`)}
      <p class="small muted" style="margin-top:8px">Passe la souris sur un brawler pour voir son nom et son taux de victoire. Les ${tiers.reduce((n, t) => n + t.members.length, 0)} brawlers sont tous classés : ceux qui sont peu joués (légèrement grisés) sont placés avec prudence, faute de données.</p>
      <h2>Statistiques détaillées</h2>
      <div class="toolbar"><div class="tabs" id="msort">
        ${[["score", "Score méta"], ["winRate", "Taux de victoire"], ["picks", "Popularité"]].map(([k, l]) =>
          `<button data-k="${k}" class="${s.sort === k ? "active" : ""}">${l}</button>`).join("")}
      </div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Tier</th><th>Brawler</th><th class="num">Victoires</th><th>Popularité</th><th class="num">Parties</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td><strong style="color:var(--t-${r.tier.toLowerCase()})">${r.tier}</strong></td>
          <td><div class="player-cell">${img(brawlerImg(r.name), r.name)}<span style="font-weight:600">${esc(cap(r.name))}</span></div></td>
          <td class="num ${!r.picks ? "muted" : r.winRate >= 0.55 ? "wr-good" : r.winRate < 0.45 ? "wr-bad" : ""}">${r.picks ? pct(r.winRate) : "—"}</td>
          <td>${pct(r.pickRate)}<span class="pct-bar"><span style="width:${(r.pickRate / maxPick) * 100}%"></span></span></td>
          <td class="num muted">${fmt(r.picks)}</td>
        </tr>`).join("")}</tbody>
      </table></div>
      <p class="small muted">Score méta = taux de victoire lissé (pour éviter qu'un brawler peu joué soit surévalué) + petit bonus de popularité.</p>`;
    document.getElementById("mmode").onchange = (e) => { s.mode = e.target.value; render(); };
    document.querySelectorAll("#msort button").forEach((b) => (b.onclick = () => { s.sort = b.dataset.k; render(); }));
  };
  render();
}

// Ouvre une map en grand (clic n'importe où pour fermer)
function openMap(src, name) {
  const modal = document.createElement("div");
  modal.className = "modal map-modal";
  modal.innerHTML = `<div class="map-view"><h3>${name}</h3><img src="${src}" alt=""><div class="small muted">Clique n'importe où pour fermer</div></div>`;
  modal.onclick = () => modal.remove();
  document.body.appendChild(modal);
}

async function pageEvents() {
  app.innerHTML = `<h1>Événements en cours</h1><p class="muted">Rotation actuelle des modes et des cartes, avec les brawlers les plus forts pour chaque mode.</p><div id="ev">${loading()}</div>`;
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
      <div class="ev-map" data-map="${CDN}/maps/regular/${e.event.id}.png" data-name="${esc(e.event.map || "")}" title="Clique pour voir la map en grand"
        style="--bg:url('${CDN}/maps/regular/${e.event.id}.png')">
        <img src="${CDN}/maps/regular/${e.event.id}.png" alt="${esc(e.event.map || "")}" loading="lazy" onerror="this.parentNode.classList.add('none')">
        <span class="ev-zoom">🔍</span>
      </div>
      <div class="ev-body">
        <div class="mode">${esc(modeName(e.event.mode))}</div>
        <h3>${esc(e.event.map || "—")}</h3>
        <div class="small muted">⏳ Se termine dans ${left(endOf(e))}</div>
        <div class="ev-best" id="ev-best-${i}"><span class="muted small">Calcul des meilleurs choix…</span></div>
        <div class="ev-next" id="ev-next-${i}"></div>
      </div>
    </div>`).join("")}</div>
    <h2 style="margin-top:34px">Anciennes maps</h2>
    <p class="muted small">Les maps passées récemment, retrouvées dans les parties enregistrées par le site.</p>
    <div id="ev-past">${loading()}</div>`;
  // Maps déjà vues : prochaines maps probables (par mode) + anciennes maps
  const mapThumb = (e) => `${CDN}/maps/regular/${e.id}.png`;
  const agoTxt = (t) => { const h = Math.round((Date.now() - t) / 3600e3); return h < 1 ? "il y a moins d'1 h" : h < 48 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`; };
  api("/api/events/seen").then((seen) => {
    const active = new Set(events.map((e) => e.event.id));
    events.forEach((e, i) => {
      const el = document.getElementById(`ev-next-${i}`);
      if (!el) return;
      // Les maps du même mode pas vues depuis le plus longtemps reviennent en général les premières
      const next = seen.filter((s) => s.mode === e.event.mode && !active.has(s.id)).sort((a, b) => a.last - b.last).slice(0, 3);
      el.innerHTML = next.length ? `<div class="small muted">Prochaines maps :</div>
        <div class="ev-next-list">${next.map((s) => `<div class="ev-mini" data-map="${mapThumb(s)}" data-name="${esc(s.map)}"><img src="${mapThumb(s)}" alt="" loading="lazy"><span>${esc(s.map)}</span></div>`).join("")}</div>` : "";
    });
    const past = seen.filter((s) => !active.has(s.id) && Date.now() - s.last < 3 * 86400e3).slice(0, 24);
    document.getElementById("ev-past").innerHTML = past.length ? `<div class="ev-past">${past.map((s) => `
      <div class="card ev-past-card ev-mini" data-map="${mapThumb(s)}" data-name="${esc(s.map)}">
        <div class="ev-past-img" style="--bg:url('${mapThumb(s)}')"><img src="${mapThumb(s)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></div>
        <div class="ev-body"><div class="mode">${esc(modeName(s.mode))}</div><h3>${esc(s.map)}</h3><div class="small muted">Vue ${agoTxt(s.last)}</div></div>
      </div>`).join("")}</div>` : `<p class="muted">Pas encore de maps passées enregistrées. La liste se remplit toute seule avec le temps.</p>`;
    document.querySelectorAll(".ev-mini[data-map]").forEach((m) => (m.onclick = () => openMap(m.dataset.map, m.dataset.name)));
  }).catch(() => (document.getElementById("ev-past").innerHTML = `<p class="muted">Anciennes maps indisponibles.</p>`));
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
      ? `<div class="small muted">Meilleurs choix :</div><div class="ev-picks">${best.map((b) => `<span title="${esc(cap(b.name))} — ${pct(b.winRate)} de victoires">${img(portraitImg(b.name), b.name)}</span>`).join("")}</div>`
      : `<span class="muted small">Pas assez de parties classées pour ce mode.</span>`;
  });
}

// ---------- Routeur ----------
function route() {
  const [, page, arg, sub] = location.hash.split("/");
  const active = ["classements", "meta", "evenements", "brawlers"].includes(page) ? page
    : page === "profil" && arg && cleanTag(arg) === getMyTag() ? "moi" : "accueil";
  updateMyLink();
  document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === active));
  window.scrollTo(0, 0);
  if (page === "profil" && arg) return pageProfile(cleanTag(arg), sub || "profil");
  if (page === "classements") return pageRankings();
  if (page === "meta") return pageMeta();
  if (page === "evenements") return pageEvents();
  if (page === "brawlers") return pageBrawlers();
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
