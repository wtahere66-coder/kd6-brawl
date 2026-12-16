// KD6-Brawl — serveur proxy pour l'API officielle Brawl Stars
// Node.js 18+ requis (fetch intégré). Aucune dépendance npm.
const http = require("http");
const fs = require("fs");
const path = require("path");

// --- Chargement du fichier .env (simple) ---
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = process.env.PORT || 3000;
// Nettoie la clé : espaces, retours à la ligne ou guillemets collés par erreur
const API_KEY = (process.env.BRAWL_API_KEY || "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
// En ligne (Render…), l'adresse IP change : on passe alors par le proxy RoyaleAPI
// en mettant BRAWL_API_BASE=https://bsproxy.royaleapi.dev/v1 (clé API créée avec l'IP du proxy).
const API_BASE = (process.env.BRAWL_API_BASE || "https://api.brawlstars.com/v1").replace(/\/$/, "");
const PUBLIC_DIR = path.join(__dirname, "public");

// --- Cache mémoire ---
const cache = new Map();
function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = fn().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

async function bs(endpoint) {
  const res = await fetch(API_BASE + endpoint, {
    headers: { Authorization: `Bearer ${API_KEY}`, Accept: "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.message || body.reason || `Erreur API ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const tagEnc = (tag) => encodeURIComponent("#" + String(tag).replace(/^#/, "").toUpperCase().replace(/O/g, "0"));

// --- Annuaire des pseudos (l'API ne permet pas de chercher par pseudo) ---
// On mémorise chaque joueur croisé : profils, parties, classements.
const NAMES_FILE = path.join(__dirname, "data", "players.json");
fs.mkdirSync(path.dirname(NAMES_FILE), { recursive: true });
let nameIndex = {};
try { nameIndex = JSON.parse(fs.readFileSync(NAMES_FILE, "utf8")); } catch {}
let saveTimer = null;
function indexPlayers(list, cc) {
  let changed = false;
  for (const p of list) {
    if (!p?.tag || !p?.name) continue;
    const prev = nameIndex[p.tag];
    const trophies = p.trophies ?? prev?.trophies;
    const icon = p.icon?.id ?? prev?.icon;
    const country = cc || prev?.cc;
    if (!prev || prev.name !== p.name || prev.trophies !== trophies || prev.icon !== icon || prev.cc !== country) {
      nameIndex[p.tag] = { name: p.name, trophies, icon, seen: Date.now(), ...(country ? { cc: country } : {}) };
      changed = true;
    }
  }
  if (changed && !saveTimer) saveTimer = setTimeout(() => { saveTimer = null; fs.writeFile(NAMES_FILE, JSON.stringify(nameIndex), () => {}); }, 5000);
}
const playersOfLog = (log) => (log.items || []).flatMap((b) => [...(b.battle?.teams?.flat() || []), ...(b.battle?.players || [])])
  .map((x) => ({ tag: x.tag, name: x.name }));
const norm = (s) => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

function searchPlayers(q) {
  const nq = norm(q).trim();
  if (nq.length < 2) return [];
  const out = [];
  for (const [tag, p] of Object.entries(nameIndex)) {
    const n = norm(p.name);
    const i = n.indexOf(nq);
    if (i >= 0) out.push({ tag, ...p, score: (n === nq ? 0 : i === 0 ? 1 : 2) });
  }
  return out.sort((a, b) => a.score - b.score || (b.trophies || 0) - (a.trophies || 0)).slice(0, 25);
}

// --- Explorateur : remplit l'annuaire avec les joueurs à 45 000 trophées et plus ---
// Parcourt les classements (joueurs + clubs) de chaque pays, puis les membres de chaque club.
const MIN_TROPHIES = Number(process.env.MIN_TROPHIES || 45000);
const COUNTRIES = ("AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CK CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FO FR GA GB GD GE GF GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MQ MR MS MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VC VE VG VI VN VU WS XK YE YT ZA ZM ZW").split(" ");
const CRAWL_FILE = path.join(__dirname, "data", "crawl.json");
const crawl = (() => { try { return JSON.parse(fs.readFileSync(CRAWL_FILE, "utf8")); } catch { return { round: 0, countryIndex: 0, clubsDone: 0, lastFinished: null }; } })();
crawl.running = false;
const saveCrawl = () => fs.writeFile(CRAWL_FILE, JSON.stringify({ ...crawl, running: undefined }), () => {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Pays des clubs vus dans les classements nationaux (pour estimer le pays d'un joueur)
const CLUBCC_FILE = path.join(__dirname, "data", "club-country.json");
const clubCountry = (() => { try { return JSON.parse(fs.readFileSync(CLUBCC_FILE, "utf8")); } catch { return {}; } })();
setInterval(() => fs.writeFile(CLUBCC_FILE, JSON.stringify(clubCountry), () => {}), 60e3);
// Version 2 de l'explorateur : on refait un tour complet pour enregistrer les pays
if (!crawl.v2) { crawl.v2 = true; crawl.countryIndex = 0; }

async function bsSafe(endpoint) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try { return await bs(endpoint); }
    catch (e) {
      if (e.status === 429 || e.status === 503) { await sleep(3000 * (attempt + 1)); continue; }
      if (e.status === 404 || e.status === 400) return null;
      await sleep(1000);
    }
  }
  return null;
}

async function runCrawler() {
  if (!API_KEY || crawl.running) return;
  crawl.running = true;
  console.log(`Explorateur : départ au pays ${crawl.countryIndex + 1}/${COUNTRIES.length}`);
  try {
    for (; crawl.countryIndex < COUNTRIES.length; crawl.countryIndex++) {
      const cc = COUNTRIES[crawl.countryIndex].toLowerCase();
      const players = await bsSafe(`/rankings/${cc}/players?limit=200`);
      if (players?.items) indexPlayers(players.items.filter((x) => x.trophies >= MIN_TROPHIES), cc.toUpperCase());
      const clubs = await bsSafe(`/rankings/${cc}/clubs?limit=200`);
      const list = clubs?.items || [];
      // 4 clubs à la fois, avec une petite pause pour rester sous la limite de l'API
      for (let i = 0; i < list.length; i += 4) {
        const res = await Promise.all(list.slice(i, i + 4).map((c) => bsSafe(`/clubs/${encodeURIComponent(c.tag)}/members?limit=30`)));
        res.forEach((r, j) => {
          if (!r?.items) return;
          indexPlayers(r.items.filter((x) => x.trophies >= MIN_TROPHIES), cc.toUpperCase());
          const club = list[i + j];
          if (club?.tag) clubCountry[club.tag] = cc.toUpperCase();
        });
        crawl.clubsDone += res.length;
        await sleep(250);
      }
      saveCrawl();
    }
    crawl.round++;
    crawl.countryIndex = 0;
    crawl.lastFinished = Date.now();
    saveCrawl();
    console.log(`Explorateur : tour ${crawl.round} terminé, ${Object.keys(nameIndex).length} joueurs connus`);
  } catch (e) { console.log("Explorateur : " + e.message); }
  crawl.running = false;
}

// --- Calcul de la méta à partir des parties des meilleurs joueurs ---
async function computeMeta(country = "global", sample = 200) {
  const ranking = await bs(`/rankings/${country}/players?limit=${sample}`);
  indexPlayers(ranking.items);
  const tags = ranking.items.map((p) => p.tag);
  const logs = [];
  // 10 requêtes en parallèle maximum
  for (let i = 0; i < tags.length; i += 10) {
    const batch = await Promise.allSettled(tags.slice(i, i + 10).map((t) => bs(`/players/${tagEnc(t)}/battlelog`)));
    batch.forEach((r, j) => r.status === "fulfilled" && logs.push({ tag: tags[i + j], items: r.value.items || [] }));
  }
  for (const l of logs) indexPlayers(playersOfLog(l));

  const seen = new Set();
  const brawlers = {}; // nom -> { picks, wins }
  const modes = {};    // mode -> { nom -> { picks, wins } }
  let battles = 0;

  const add = (mode, name, win) => {
    for (const bucket of [brawlers, (modes[mode] ||= {})]) {
      const b = (bucket[name] ||= { picks: 0, wins: 0 });
      b.picks++;
      if (win) b.wins++;
    }
  };

  for (const log of logs) {
    for (const entry of log.items) {
      noteEvent(entry.event, entry.battleTime);
      const b = entry.battle || {};
      const mode = b.mode || entry.event?.mode || "unknown";
      if (b.type && !["ranked", "soloRanked"].includes(b.type)) continue;
      if (Array.isArray(b.teams) && b.teams.length === 2 && b.result) {
        const allTags = b.teams.flat().map((p) => p.tag).sort().join(",");
        const id = entry.battleTime + allTags;
        if (seen.has(id)) continue;
        seen.add(id);
        const myTeam = b.teams.findIndex((t) => t.some((p) => p.tag === log.tag));
        if (myTeam < 0 || b.result === "draw") continue;
        const winner = b.result === "victory" ? myTeam : 1 - myTeam;
        battles++;
        b.teams.forEach((team, idx) => team.forEach((p) => add(mode, p.brawler.name, idx === winner)));
      } else if (Array.isArray(b.players) && b.rank) {
        // Survivant solo : top 4 = victoire
        const me = b.players.find((p) => p.tag === log.tag);
        if (!me) continue;
        const id = entry.battleTime + log.tag;
        if (seen.has(id)) continue;
        seen.add(id);
        battles++;
        add(mode, me.brawler.name, b.rank <= 4);
      }
    }
  }

  const toList = (obj) => Object.entries(obj)
    .map(([name, s]) => ({ name, picks: s.picks, wins: s.wins, winRate: s.wins / s.picks }))
    .sort((a, b) => b.picks - a.picks);

  return {
    sampledPlayers: logs.length,
    battles,
    updatedAt: new Date().toISOString(),
    brawlers: toList(brawlers),
    modes: Object.fromEntries(Object.entries(modes).map(([m, o]) => [m, toList(o)])),
  };
}

// --- Historique (stocké dans data/) ---
const DATA_DIR = path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const clean = (t) => String(t).replace(/^#/, "").toUpperCase().replace(/O/g, "0").replace(/[^0-9A-Z]/g, "");
const histFile = (tag) => path.join(DATA_DIR, `${clean(tag)}.json`);
const MAX_BATTLES = 2000;

function loadHist(tag) {
  try { return JSON.parse(fs.readFileSync(histFile(tag), "utf8")); }
  catch { return { snapshots: [], battles: [] }; }
}
function saveHist(tag, h) { fs.writeFileSync(histFile(tag), JSON.stringify(h)); }

function recordPlayer(p) {
  indexPlayers([p]);
  const h = loadHist(p.tag);
  const snap = {
    t: Date.now(), name: p.name, trophies: p.trophies, highestTrophies: p.highestTrophies,
    rankedElo: p.rankedElo, rankedRankName: p.rankedRankName, fame: p.fame,
    totalPrestigeLevel: p.totalPrestigeLevel, expLevel: p.expLevel, brawlers: p.brawlers?.length,
    v3: p["3vs3Victories"], solo: p.soloVictories, duo: p.duoVictories,
  };
  const last = h.snapshots[h.snapshots.length - 1];
  const changed = !last || ["name", "trophies", "rankedElo", "fame", "totalPrestigeLevel", "brawlers"].some((k) => last[k] !== snap[k]);
  // une photo par 20 min max, sauf si quelque chose a changé
  if (!last || changed || snap.t - last.t > 20 * 60e3) {
    h.snapshots.push(snap);
    saveHist(p.tag, h);
  }
  return p;
}

// ---------- Maps déjà vues (pour « anciennes maps » et « prochaines maps probables ») ----------
// L'API officielle ne donne que la rotation actuelle : on retient chaque map vue
// (rotation + parties des joueurs suivis et du top 200) avec la première et la dernière fois.
const EVENTS_FILE = path.join(DATA_DIR, "events-seen.json");
let seenEvents = (() => { try { return JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8")); } catch { return {}; } })();
let eventsSaveTimer = null;
const apiTime = (t) => Date.parse(String(t).replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, "$1-$2-$3T$4:$5:$6"));
function noteEvent(ev, time) {
  if (!ev?.id || !ev.map || !ev.mode) return;
  const t = apiTime(time);
  if (!t || t > Date.now() + 60e3) return;
  const e = (seenEvents[ev.id] ||= { id: ev.id, mode: ev.mode, map: ev.map, first: t, last: t });
  if (t < e.first) e.first = t;
  if (t > e.last) e.last = t;
  clearTimeout(eventsSaveTimer);
  eventsSaveTimer = setTimeout(() => fs.writeFile(EVENTS_FILE, JSON.stringify(seenEvents), () => {}), 2000);
}

// Au démarrage : relire les parties déjà enregistrées des joueurs suivis
try {
  for (const f of fs.readdirSync(DATA_DIR)) {
    if (!/^[0-9A-Z]{3,15}\.json$/.test(f)) continue;
    try { for (const b of JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8")).battles || []) noteEvent(b.event, b.battleTime); } catch {}
  }
} catch {}

function recordBattles(tag, log) {
  indexPlayers(playersOfLog(log));
  for (const b of log.items || []) noteEvent(b.event, b.battleTime);
  const h = loadHist(tag);
  const known = new Set(h.battles.map((b) => b.battleTime));
  const fresh = (log.items || []).filter((b) => !known.has(b.battleTime));
  if (fresh.length) {
    h.battles = [...fresh, ...h.battles].sort((a, b) => (a.battleTime < b.battleTime ? 1 : -1)).slice(0, MAX_BATTLES);
    saveHist(tag, h);
  }
  return log;
}

function historySummary(tag) {
  const h = loadHist(tag);
  const names = [];
  for (const s of h.snapshots) if (!names.length || names[names.length - 1].name !== s.name) names.push({ t: s.t, name: s.name });
  return {
    trackingSince: h.snapshots[0]?.t || null,
    snapshots: h.snapshots,
    names,
    storedBattles: h.battles.length,
    oldestBattle: h.battles[h.battles.length - 1]?.battleTime || null,
    tracked: TRACK_TAGS.includes(clean(tag)),
  };
}

const getPlayer = (tag) => cached("p" + clean(tag), 60e3, () => bs(`/players/${tagEnc(tag)}`).then(recordPlayer));
const getBattlelog = (tag) => cached("b" + clean(tag), 60e3, () => bs(`/players/${tagEnc(tag)}/battlelog`).then((l) => recordBattles(tag, l)));

// Suivi automatique des comptes listés (toutes les heures)
const TRACK_TAGS = (process.env.TRACK_TAGS || "2Y2L0UC0LL").split(",").map(clean).filter(Boolean);
async function trackAll() {
  for (const t of TRACK_TAGS) {
    try { await Promise.all([getPlayer(t), getBattlelog(t)]); }
    catch (e) { console.log(`Suivi ${t} : ${e.message}`); }
  }
}

// L'API liste aussi les brawlers pas encore sortis. On garde seulement ceux
// qui ont au moins un joueur au classement mondial (on vérifie les 10 plus récents).
async function releasedBrawlers() {
  const all = await bs("/brawlers");
  const items = [...all.items].sort((a, b) => a.id - b.id);
  const recent = items.slice(-10);
  const checks = await Promise.allSettled(recent.map((b) => bs(`/rankings/global/brawlers/${b.id}?limit=1`)));
  const unreleased = new Set(recent.filter((b, i) => checks[i].status === "fulfilled" && !(checks[i].value.items || []).length).map((b) => b.id));
  return { items: items.filter((b) => !unreleased.has(b.id)), unreleased: [...unreleased] };
}

// --- Méta : on renvoie tout de suite la dernière version (gardée sur le disque) et on recalcule en arrière-plan ---
const META_FILE = path.join(DATA_DIR, "meta.json");
let metaValue = (() => { try { return JSON.parse(fs.readFileSync(META_FILE, "utf8")); } catch { return null; } })();
let metaRunning = null;
function refreshMeta() {
  if (!metaRunning) {
    metaRunning = computeMeta()
      .then((m) => { metaValue = m; fs.writeFile(META_FILE, JSON.stringify(m), () => {}); return m; })
      .finally(() => { metaRunning = null; });
  }
  return metaRunning;
}
async function getMeta() {
  const fresh = metaValue && Date.now() - new Date(metaValue.updatedAt) < 3600e3;
  if (metaValue) { if (!fresh) refreshMeta().catch(() => {}); return metaValue; }
  return refreshMeta();
}

// --- Skins saisis à la main ---
const SKINS_FILE = path.join(DATA_DIR, "skins.json");
function loadSkins() {
  try { return JSON.parse(fs.readFileSync(SKINS_FILE, "utf8")); } catch { return {}; }
}
// Pré-remplissage pour KD6-3.7 avec les chiffres de sa capture Brawl Insights
if (!fs.existsSync(SKINS_FILE)) {
  fs.writeFileSync(SKINS_FILE, JSON.stringify({ "#2Y2L0UC0LL": {
    total: { have: 663, total: 1261 }, nonexcl: { have: 602, total: 1063 }, excl: { have: 61, total: 198 },
    other: { have: 111, total: 116 }, rare: { have: 98, total: 120 }, superrare: { have: 110, total: 146 },
    epic: { have: 223, total: 427 }, mythic: { have: 30, total: 88 }, legendary: { have: 21, total: 61 },
    hyper: { have: 7, total: 25 }, propass: { have: 52, total: 58 }, silver: { have: 5, total: 110 }, gold: { have: 6, total: 110 },
    updated: Date.now() } }));
}

// --- Favoris ---
const FAV_FILE = path.join(DATA_DIR, "favorites.json");
function loadFavs() {
  try { return JSON.parse(fs.readFileSync(FAV_FILE, "utf8")); } catch { return []; }
}

// --- Classement Ranked ---
// L'API n'a pas de classement Ranked. On le reconstruit : on part de joueurs connus, on lit leurs
// parties classées, et on ajoute tous les joueurs Masters/Pro croisés (plusieurs tours).
// Dans une partie classée, brawler.trophies = rang du joueur (0 = Bronze I … 18 = Masters I … 21 = Pro).
const RANKED_MIN_TIER = 18;
const rankedSeeds = new Set();
const rankedBoards = {}; // pays -> { items, updated, building }
async function buildRanked(cc) {
  const prof = (t) => cached("rp" + clean(t), 30 * 60e3, () => bs(`/players/${tagEnc(t)}`));
  const logOf = (t) => cached("rl" + clean(t), 30 * 60e3, () => bs(`/players/${tagEnc(t)}/battlelog`));
  const pool = new Map(), scanned = new Set();
  const inCountry = (p) => cc === "global" || nameIndex[p.tag]?.cc === cc.toUpperCase() || clubCountry[p.club?.tag] === cc.toUpperCase();
  const load = async (tags) => {
    tags = [...new Set(tags)].filter((t) => !pool.has(t));
    for (let i = 0; i < tags.length; i += 10) {
      const res = await Promise.allSettled(tags.slice(i, i + 10).map(prof));
      res.forEach((r, j) => pool.set(tags[i + j], r.status === "fulfilled" && r.value.rankedElo ? r.value : null));
    }
  };
  const top = await bs(`/rankings/${cc}/players?limit=200`).catch(() => ({ items: [] }));
  await load([...(top.items || []).map((x) => x.tag), ...rankedSeeds]);
  for (let round = 0; round < 4; round++) {
    const best = [...pool.values()].filter(Boolean).sort((x, y) => y.rankedElo - x.rankedElo)
      .filter((p) => !scanned.has(p.tag)).slice(0, 50);
    if (!best.length) break;
    const found = [];
    for (let i = 0; i < best.length; i += 10) {
      const res = await Promise.allSettled(best.slice(i, i + 10).map((p) => { scanned.add(p.tag); return logOf(p.tag); }));
      for (const r of res) {
        if (r.status !== "fulfilled") continue;
        for (const e of r.value.items || []) {
          const bt = e.battle || {};
          if (bt.type !== "soloRanked" && bt.type !== "teamRanked") continue;
          for (const x of bt.teams?.flat() || []) if ((x.brawler?.trophies ?? 0) >= RANKED_MIN_TIER) found.push(x.tag);
        }
      }
    }
    await load(found);
  }
  const all = [...pool.values()].filter(Boolean);
  for (const p of all) if (p.rankedElo >= 10000) rankedSeeds.add(p.tag);
  return all.filter(inCountry).sort((x, y) => y.rankedElo - x.rankedElo || (y.highestAllTimeRankedElo || 0) - (x.highestAllTimeRankedElo || 0))
    .slice(0, 200).map((p, i) => ({ rank: i + 1, tag: p.tag, name: p.name, nameColor: p.nameColor, icon: p.icon, club: p.club,
      trophies: p.trophies, rankedElo: p.rankedElo, highestAllTimeRankedElo: p.highestAllTimeRankedElo,
      rankedRank: p.rankedRank, rankedRankName: p.rankedRankName }));
}
async function getRanked(cc) {
  const b = (rankedBoards[cc] ||= { items: null, updated: 0, building: null });
  const stale = Date.now() - b.updated > 30 * 60e3;
  if (stale && !b.building) {
    b.building = buildRanked(cc).then((items) => { b.items = items; b.updated = Date.now(); })
      .catch((e) => console.log("Ranked : " + e.message)).finally(() => { b.building = null; });
  }
  if (!b.items) await b.building;
  if (!b.items) throw new Error("Could not build the Ranked leaderboard, try again in a minute.");
  return { updated: b.updated, scanned: b.items.length, items: b.items };
}

// --- Routes API ---
const routes = [
  [/^\/api\/player\/([^/]+)$/, (m) => getPlayer(m[1])],
  [/^\/api\/player\/([^/]+)\/battlelog$/, (m) => getBattlelog(m[1])],
  [/^\/api\/player\/([^/]+)\/battles$/, async (m) => {
    await getBattlelog(m[1]).catch(() => {});
    return { items: loadHist(m[1]).battles };
  }],
  [/^\/api\/player\/([^/]+)\/history$/, async (m) => historySummary(m[1])],
  [/^\/api\/club\/([^/]+)$/, (m) => cached("c" + m[1], 120e3, () => bs(`/clubs/${tagEnc(m[1])}`))],
  [/^\/api\/rankings\/([a-zA-Z]+)\/ranked$/, (m) => getRanked(m[1].toLowerCase())],
  [/^\/api\/rankings\/([a-zA-Z]+)\/(players|clubs)$/, (m) =>
    cached(`r${m[1]}${m[2]}`, 600e3, () => bs(`/rankings/${m[1].toLowerCase()}/${m[2]}?limit=200`)
      .then((r) => { if (m[2] === "players") indexPlayers(r.items || []); return r; }))],
  [/^\/api\/rankings\/([a-zA-Z]+)\/brawlers\/(\d+)$/, (m) =>
    cached(`rb${m[1]}${m[2]}`, 600e3, () => bs(`/rankings/${m[1].toLowerCase()}/brawlers/${m[2]}?limit=200`)
      .then((r) => { indexPlayers((r.items || []).map((x) => ({ tag: x.tag, name: x.name, icon: x.icon }))); return r; }))],
  [/^\/api\/search$/, async (m, url) => ({ known: Object.keys(nameIndex).length, items: searchPlayers(url.searchParams.get("q") || "") })],
  [/^\/api\/region\/([^/]+)$/, async (m) => {
    const tag = "#" + clean(m[1]);
    let cc = nameIndex[tag]?.cc || null, source = cc ? "classement" : null;
    if (!cc) {
      try { const pl = await getPlayer(tag); if (pl.club?.tag && clubCountry[pl.club.tag]) { cc = clubCountry[pl.club.tag]; source = "club"; } } catch {}
    }
    return { cc, source, crawling: crawl.running, country: crawl.countryIndex, countries: COUNTRIES.length };
  }],
  [/^\/api\/crawl$/, async () => ({
    known: Object.keys(nameIndex).length,
    known45: Object.values(nameIndex).filter((x) => (x.trophies || 0) >= MIN_TROPHIES).length,
    minTrophies: MIN_TROPHIES, running: crawl.running, round: crawl.round,
    country: crawl.countryIndex, countries: COUNTRIES.length, clubsDone: crawl.clubsDone, lastFinished: crawl.lastFinished,
  })],
  [/^\/api\/brawlers$/, () => cached("brawlers", 6 * 3600e3, releasedBrawlers)],
  [/^\/api\/events$/, () => cached("events", 300e3, async () => {
    const rot = await bs("/events/rotation");
    for (const e of rot || []) noteEvent(e.event, e.startTime);
    return rot;
  })],
  [/^\/api\/events\/seen$/, () => Object.values(seenEvents).sort((a, b) => b.last - a.last).slice(0, 400)],
  [/^\/api\/meta$/, () => getMeta()],
  [/^\/api\/status$/, async (m, url, req) => ({ live: Boolean(API_KEY), readOnly: isRemote(req) })],
];

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg" };

// --- Accès des visiteurs (ton copain via le lien) ---
// Une requête est « distante » si elle passe par le tunnel (en-têtes ajoutés par Cloudflare) ou vient d'un autre appareil.
const SITE_PASSWORD = process.env.SITE_PASSWORD || "";
const crypto = require("crypto");
function isRemote(req) {
  const addr = req.socket.remoteAddress || "";
  const loopback = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(addr);
  return !loopback || Boolean(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"]);
}
function passwordOk(req) {
  const m = (req.headers.authorization || "").match(/^Basic (.+)$/);
  if (!m) return false;
  const pass = Buffer.from(m[1], "base64").toString().split(":").slice(1).join(":");
  const a = crypto.createHash("sha256").update(pass).digest();
  const b = crypto.createHash("sha256").update(SITE_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = decodeURIComponent(url.pathname);
  const remote = isRemote(req);

  // PUBLIC=on : site en ligne ouvert à tous (toujours en lecture seule), sans mot de passe
  if (remote && process.env.PUBLIC !== "on") {
    if (!SITE_PASSWORD) { res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Outside access disabled (no password set)."); }
    if (!passwordOk(req)) {
      res.writeHead(401, { "WWW-Authenticate": 'Basic realm="KD6-Brawl", charset="UTF-8"', "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Password required.");
    }
  }
  // Lecture seule pour tous les visiteurs extérieurs : ils ne peuvent rien modifier
  if (remote && req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(403, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "Read only: only the site owner can make changes." }));
  }

  // Proxy d'images (pour pouvoir dessiner les images dans le générateur de carte)
  if (p === "/img") {
    const u = url.searchParams.get("u") || "";
    // Images autorisées : le CDN Brawlify + les logos de Fame (brawlify.com/images/fame/tier-X-Y.png)
    if (!/^https:\/\/cdn\.brawlify\.com\/[\w\-/.]+\.png$/.test(u) && !/^https:\/\/brawlify\.com\/images\/fame\/tier-\d{1,2}-[1-3]\.png$/.test(u)) { res.writeHead(400); return res.end(); }
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) { res.writeHead(r.status); return res.end(); }
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" });
      return res.end(Buffer.from(await r.arrayBuffer()));
    } catch { res.writeHead(502); return res.end(); }
  }

  if (p.startsWith("/api/")) {
    const send = (code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
    if (!API_KEY && p !== "/api/status") return send(503, { error: "No API key set (BRAWL_API_KEY)." });
    // Skins (l'API ne les donne pas : chiffres saisis à la main, stockés dans data/skins.json)
    const sm = p.match(/^\/api\/skins\/([^/]+)$/);
    if (sm) {
      const tag = "#" + clean(sm[1]);
      const all = loadSkins();
      if (req.method === "POST") {
        let raw = "";
        for await (const chunk of req) { raw += chunk; if (raw.length > 10000) break; }
        let data;
        try { data = JSON.parse(raw); } catch { return send(400, { error: "Invalid data" }); }
        const cleanData = {};
        for (const [k, v] of Object.entries(data || {})) {
          if (!/^[a-z]{2,12}$/.test(k) || !v || typeof v !== "object") continue;
          const have = Math.max(0, Math.min(99999, parseInt(v.have, 10) || 0));
          const total = Math.max(0, Math.min(99999, parseInt(v.total, 10) || 0));
          cleanData[k] = { have, total };
        }
        all[tag] = { ...cleanData, updated: Date.now() };
        fs.writeFileSync(SKINS_FILE, JSON.stringify(all));
      }
      return send(200, all[tag] || null);
    }
    // Favoris (stockés dans data/favorites.json)
    if (p === "/api/favorites") return send(200, { items: loadFavs() });
    const fm = p.match(/^\/api\/favorites\/([^/]+)$/);
    if (fm && req.method === "POST") {
      const tag = "#" + clean(fm[1]);
      let favs = loadFavs();
      if (favs.some((f) => f.tag === tag)) favs = favs.filter((f) => f.tag !== tag);
      else {
        try {
          const pl = await getPlayer(tag);
          favs.unshift({ tag: pl.tag, name: pl.name, icon: pl.icon?.id, trophies: pl.trophies, nameColor: pl.nameColor, added: Date.now() });
        } catch (e) { return send(e.status || 500, { error: e.message }); }
      }
      fs.writeFileSync(FAV_FILE, JSON.stringify(favs));
      return send(200, { items: favs, saved: favs.some((f) => f.tag === tag) });
    }
    for (const [re, handler] of routes) {
      const m = p.match(re);
      if (m) {
        try { return send(200, await handler(m, url, req)); }
        catch (e) { return send(e.status || 500, { error: e.message }); }
      }
    }
    return send(404, { error: "Unknown route" });
  }

  let file = path.normalize(path.join(PUBLIC_DIR, p === "/" ? "index.html" : p));
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUBLIC_DIR, "index.html");
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`KD6-Brawl démarré sur http://localhost:${PORT}`);
  if (!API_KEY) console.log("⚠  Pas de BRAWL_API_KEY : le site tourne en mode démo.");
  else {
    console.log(`Suivi automatique : ${TRACK_TAGS.map((t) => "#" + t).join(", ")} (toutes les heures)`);
    trackAll();
    setInterval(trackAll, 60 * 60e3);
    // Classement Ranked mondial prêt à l'avance, refait toutes les 30 min
    setTimeout(() => getRanked("global").catch(() => {}), 10e3);
    setInterval(() => getRanked("global").catch(() => {}), 31 * 60e3);
    // L'explorateur démarre 30 s après le lancement, puis repasse toutes les 12 h
    // CRAWL=off désactive l'explorateur (utile sur un petit serveur gratuit)
    if (process.env.CRAWL !== "off") {
      setTimeout(runCrawler, 30e3);
      setInterval(runCrawler, 12 * 3600e3);
    }
  }
});
