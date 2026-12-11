// KD6-Brawl — page profil (onglets Profil / Parties / Tendances + image de profil)
const RANK_FR = { BRONZE: "Bronze", SILVER: "Argent", GOLD: "Or", DIAMOND: "Diamant", MYTHIC: "Mythique", LEGENDARY: "Légendaire", MASTERS: "Masters", MASTER: "Masters", PRO: "Pro" };
const rankFr = (n) => (n ? n.split(" ").map((w) => RANK_FR[w] || w).join(" ") : "—");
const fameFr = (n) => (n ? cap(n.replace(/\bFAME\b/, "").replace(/\s+/g, " ").trim()) : "—");
const profCache = {};
const charts = {};

const sec = (title, body, open = true) => `
  <details class="sec" ${open ? "open" : ""}>
    <summary><h2>${title}</h2><span class="chev">▾</span></summary>
    <div class="sec-body">${body}</div>
  </details>`;
const kv = (rows) => `<div class="kv">${rows.map(([k, v]) => `<div class="kv-row"><span>${k}</span><strong>${v}</strong></div>`).join("")}</div>`;
const prestigeBadge = (lvl, cls = "prestige-ico") =>
  `<img class="${cls}" src="img/prestige-${Math.min(3, Math.max(1, lvl))}.png" alt="Prestige ${lvl}" title="Prestige ${lvl}">`;
// Logo de prestige avec le chiffre dessus
const prestigeNum = (lvl, cls = "") =>
  `<span class="pbadge ${cls}" title="Prestige ${lvl}"><img src="img/prestige-${Math.min(3, Math.max(1, lvl))}.png" alt=""><b>${lvl}</b></span>`;
// Logo de rang d'un brawler sans prestige : 1 bois, 2 bronze, 3 argent, 4 or
const BRAWLER_RANK_NAMES = ["", "Bois", "Bronze", "Argent", "Or"];
const rankBadge = (rank, cls = "") => {
  const r = Math.min(4, Math.max(1, rank || 1));
  return `<span class="pbadge rbadge ${cls}" title="Rang ${BRAWLER_RANK_NAMES[r]}"><img src="img/rank-${r}.png" alt="Rang ${BRAWLER_RANK_NAMES[r]}"></span>`;
};
// Prestige si le brawler en a un, sinon son logo de rang
const brawlerBadge = (b, cls = "") => (b.prestigeLevel ? prestigeNum(b.prestigeLevel, cls) : rankBadge(b.rank, cls));
// Grandes images 3D : celles que tu as ajoutées dans img/models/ (Brawlify ne les a pas encore), sinon Brawlify
// Nori, Cosmo, Vince (envoyées par toi) + Thunder Frogs (Fan Kit officiel)
const LOCAL_MODELS = { 16000007: "png", 16000107: "webp", 16000108: "png", 16000109: "webp", 16000110: "webp", 16000111: "png" }; // + Wendy (Fan Kit)
const modelImg = (id) => (LOCAL_MODELS[id] ? `img/models/${id}.${LOCAL_MODELS[id]}` : `${CDN}/brawlers/model/${id}.png`);
// Emote (pin) d'un brawler, utilisée pour la plus longue série
const emojiImg = (id) => `${CDN}/brawlers/emoji/${id}.png`;
// Vue Liste par défaut (nouvelle clé pour que la liste s'affiche en premier)
let brawlerView = (() => { try { return localStorage.getItem("brawlerView2") || "list"; } catch { return "list"; } })();

// Logos normaux ou arc-en-ciel (buffie débloqué)
const buffIc = (kind, on) => {
  const f = { gadget: on ? "gadget-buffie.png" : "gadget.png", star: on ? "starpower-buffie.png" : "starpower.png", hyper: on ? "hypercharge-buffie.png" : "hypercharge.webp" }[kind];
  return `<img class="gi ${on ? "buffed" : ""}" src="img/ic/${f}" alt="">`;
};

// Vue liste d'un brawler (clic = fiche détaillée)
function brawlerRow(b) {
  const n = (arr) => arr?.length || 0;
  const bf = b.buffies || {};
  const pl = Math.min(3, b.prestigeLevel || 0);
  return `<details class="brow-d prest-${pl}">
    <summary class="brow ${rankClass(b.trophies)}">
      <div class="brow-img">${img(brawlerImg(b.id), b.name)}</div>
      <div class="brow-main">
        <div class="brow-name">${esc(cap(b.name))}${b.currentWinStreak ? ` <span class="pill-ic">${IC.streak}${b.currentWinStreak}</span>` : ""}</div>
        <div class="brow-icons">
          <span class="ic pw" title="Puissance ${b.power}">${b.power === 11 ? IC.power11 : IC.power + b.power}</span>
          <span class="ic ${n(b.hyperCharges) ? "" : "off"}" title="Hypercharge${bf.hyperCharge ? " + buffie" : ""}">${buffIc("hyper", bf.hyperCharge)}</span>
          <span class="ic ${n(b.gadgets) ? "" : "off"}" title="Gadgets${bf.gadget ? " + buffie" : ""}">${buffIc("gadget", bf.gadget)}${n(b.gadgets)}</span>
          <span class="ic ${n(b.starPowers) ? "" : "off"}" title="Pouvoirs stars${bf.starPower ? " + buffie" : ""}">${buffIc("star", bf.starPower)}${n(b.starPowers)}</span>
          <span class="ic ${n(b.gears) ? "" : "off"}" title="Gears">${IC.gear}${n(b.gears)}</span>
        </div>
      </div>
      ${brawlerBadge(b)}
      <div class="brow-tro">
        <div title="Record">${IC.highest}${fmt(b.highestTrophies)}</div>
        <div title="Trophées actuels"><span class="trophy">${fmt(b.trophies)}</span></div>
      </div>
      <span class="brow-chev">▾</span>
    </summary>
    <div class="bd" data-id="${b.id}"></div>
  </details>`;
}

// Fiche détaillée d'un brawler (remplie à l'ouverture)
function brawlerDetailHtml(b, playerTag) {
  const ref = brawlerList.find((x) => x.id === b.id) || {};
  const bf = b.buffies || {};
  const has = (list, id) => (list || []).some((x) => x.id === id);
  const itemList = (all, owned, url, kind, buff) => (all || []).map((g) => {
    const on = has(owned, g.id);
    return `<div class="bd-item ${on ? "" : "off"}">
      <img src="${CDN}/${url}/${g.id}.png" alt="" onerror="this.src='img/ic/${kind === "gadget" ? "gadget.png" : "starpower.png"}';this.onerror=null">
      <span>${esc(cap(g.name))}</span>${on && buff ? `<img class="gi buffed" src="img/ic/${kind === "gadget" ? "gadget-buffie.png" : "starpower-buffie.png"}" alt="" title="Buffie débloqué">` : ""}
    </div>`;
  }).join("") || `<div class="muted small">—</div>`;
  const hc = (ref.hyperCharges || [])[0];
  const gears = ref.gears || [];
  return `
    <div class="bd-grid">
      <div class="bd-left">
        <div class="bd-actions">
          <a class="bd-btn" href="#/brawlers" data-bp="${esc(b.name)}">📘 Fiche du brawler</a>
          <a class="bd-btn" href="#/profil/${cleanTag(playerTag)}/parties" data-bl="${esc(b.name)}">${IC.v3} Ses parties</a>
        </div>
        <div class="bd-skin">
          <img src="${b.skin?.id ? `img/skins/${b.skin.id}.png` : modelImg(b.id)}" alt="${esc(cap(b.name))}"
            data-fallbacks="${modelImg(b.id)}|${brawlerImg(b.id)}" onerror="skinFallback(this)">
        </div>
        <div class="bd-skin-name">${b.skin?.name ? esc(cap(b.skin.name)) : esc(cap(b.name))}</div>
        ${b.skin?.id ? `<div class="bd-skin-note small muted" hidden>Image de ce skin pas encore ajoutée (fichier img/skins/${b.skin.id}.png)</div>` : ""}
      </div>
      <div class="bd-right">
        <div class="bd-box hc ${has(b.hyperCharges, hc?.id) ? "" : "off"}">
          ${hc ? `<div class="bd-item">${buffIc("hyper", bf.hyperCharge)}<span>${esc(cap(hc.name))}</span></div>` : `<div class="muted small">Pas d'hypercharge</div>`}
        </div>
        <div class="bd-box g">${itemList(ref.gadgets, b.gadgets, "gadgets/borderless", "gadget", bf.gadget)}</div>
        <div class="bd-box sp">${itemList(ref.starPowers, b.starPowers, "star-powers/borderless", "star", bf.starPower)}</div>
        <div class="bd-box ge"><div class="bd-gears">${gears.map((g) => {
          const on = has(b.gears, g.id);
          return `<span class="bd-gear ${on ? "on" : ""}" title="${esc(cap(g.name))}${on ? "" : " (pas débloqué)"}"><img src="${CDN}/gears/regular/${g.id}.png" alt="" onerror="this.style.visibility='hidden'"></span>`;
        }).join("") || `<div class="muted small">Aucun gear</div>`}</div></div>
      </div>
    </div>`;
}

// Nom du rang de Fame bien écrit (ex. « METEORIC FAME III » -> « Meteoric III »)
const fameName = (t) => (t ? t.replace(/\bFAME\b/, "").trim().split(/\s+/).map((w) => (/^[IVX]+$/.test(w) ? w : cap(w))).join(" ") : "—");

// Dernière partie, temps de jeu estimé et pays estimé
function fillExtraStats(p, items) {
  const set = (id, html) => { const el = document.getElementById(id); if (el) { el.innerHTML = html; el.classList.remove("muted"); } };
  if (items.length) {
    const last = parseTime(items[0].battleTime);
    set("last-played", ago(last));
  } else set("last-played", "—");
  // Estimation : nombre de parties ≈ victoires / 50 % (moyenne sur toute la vie du compte),
  // × durée moyenne d'une partie (au moins 100 s) + 25 s de chargement et d'écrans
  const durs = items.map((b) => b.battle?.duration).filter(Boolean);
  const avg = Math.max(100, durs.length >= 5 ? durs.reduce((a, b) => a + b, 0) / durs.length : 100);
  const wins = p["3vs3Victories"] + p.soloVictories + p.duoVictories;
  const hours = Math.round(((wins / 0.5) * (avg + 25)) / 3600);
  set("playtime", `≈ ${fmt(hours)} h`);
  api(`/api/region/${cleanTag(p.tag)}`).then((r) => {
    if (r.cc) {
      let name = r.cc;
      try { name = new Intl.DisplayNames(["fr"], { type: "region" }).of(r.cc); } catch {}
      const flag = r.cc.replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
      set("region", `${flag} ${esc(name)}`);
    } else set("region", `<span class="muted small">${r.crawling ? `recherche en cours (pays ${r.country + 1}/${r.countries})` : "inconnu"}</span>`);
  }).catch(() => set("region", "—"));
}

// Image du skin : img/skins/<id du skin>.png si tu l'as ajoutée, sinon l'image normale du brawler
function skinFallback(el) {
  const list = (el.dataset.fallbacks || "").split("|").filter(Boolean);
  const next = list.shift();
  el.dataset.fallbacks = list.join("|");
  if (!next) { el.onerror = null; return; }
  if (!el.dataset.noted) {
    el.dataset.noted = "1";
    const note = el.closest(".bd-left")?.querySelector(".bd-skin-note");
    if (note) note.hidden = false;
  }
  el.src = next;
}

// Fiche d'un brawler dans une fenêtre (depuis la grille)
function openBrawlerSheet(p, id) {
  const b = p.brawlers.find((x) => x.id === id);
  if (!b) return;
  const pl = Math.min(3, b.prestigeLevel || 0);
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-box brow-d prest-${pl}" style="width:min(760px,100%)">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">${esc(cap(b.name))}</h3><button class="btn btn-ghost" id="bs-close">Fermer</button></div>
    <div class="bd" style="border-radius:14px;border-top:2px solid var(--pc)">${brawlerDetailHtml(b, p.tag)}</div></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelector("#bs-close").onclick = close;
  m.querySelector("[data-bp]").onclick = (e) => { bpState.q = e.currentTarget.dataset.bp.toLowerCase(); close(); };
  m.querySelector("[data-bl]").onclick = (e) => { bState.brawler = e.currentTarget.dataset.bl; close(); };
}

// Ouvre la fiche au clic et branche les boutons
function bindBrawlerRows(p) {
  document.querySelectorAll(".brow-d").forEach((d) => d.addEventListener("toggle", () => {
    const box = d.querySelector(".bd");
    if (!d.open || box.dataset.ready) return;
    const b = p.brawlers.find((x) => x.id === +box.dataset.id);
    box.innerHTML = brawlerDetailHtml(b, p.tag);
    box.dataset.ready = "1";
    box.querySelector("[data-bp]").onclick = (e) => { bpState.q = e.currentTarget.dataset.bp.toLowerCase(); };
    box.querySelector("[data-bl]").onclick = (e) => { bState.brawler = e.currentTarget.dataset.bl; };
  }));
}

// Nombre total de buffies dans le jeu (l'API ne le donne pas) — à mettre à jour quand il en sort de nouveaux
const BUFFIES_TOTAL = 99;

// Logos du Classé (Brawlify CDN) : rang 1 = Bronze I … rang 22 = Pro
// Logos officiels du Fan Kit Supercell, un par palier (rangs 1-3 Bronze … 19-21 Masters, 22 Pro)
const RANK_TIERS = ["bronze", "silver", "gold", "diamond", "mythic", "legendary", "masters", "pro"];
const rankedIcon = (rank) => `img/ranked-tiers/${RANK_TIERS[Math.min(7, Math.floor((Math.max(1, rank) - 1) / 3))]}.png`;
// Logos de Fame disponibles (ajoute un fichier dans img/ et une ligne ici pour un autre palier)
const FAME_ICONS = {};
// Les 8 rangs de Fame, du plus bas au plus haut (logos Brawlify : tier-<rang>-<I/II/III>.png).
// Ordre trouvé en lisant la Fame de ~350 joueurs de tous niveaux (20/11/2026).
const FAME_ORDER = ["GLOBAL", "LUNAR", "MARTIAN", "SATURNIAN", "SOLAR", "METEORIC", "ALIEN", "STARR FORCE"];
// Logos de Fame présents dans img/fame/ (rang-niveau). Ajoute ici les prochains que tu mets.
const LOCAL_FAME = new Set(["1-1", "1-2", "1-3", "2-1", "2-2", "2-3", "3-1", "3-2", "3-3", "4-1", "4-2", "4-3",
  "5-1", "5-2", "5-3", "6-1", "6-2", "6-3", "7-1", "7-2", "7-3", "8-1", "8-2", "8-3"]);
const fameUrl = (tierName) => {
  if (!tierName) return "";
  if (FAME_ICONS[tierName]) return FAME_ICONS[tierName];
  const m = String(tierName).toUpperCase().match(/^(.+?)\s+FAME\s+(I{1,3})$/);
  const t = m ? FAME_ORDER.indexOf(m[1].trim()) : -1;
  if (t < 0) return "";
  const key = `${t + 1}-${m[2].length}`;
  // Tes logos (img/fame/) en priorité, sinon ceux de Brawlify pour les rangs qui manquent encore
  if (LOCAL_FAME.has(key)) return `img/fame/tier-${key}.png`;
  const u = `https://brawlify.com/images/fame/tier-${key}.png`;
  return DEMO_MODE ? u : "/img?u=" + encodeURIComponent(u);
};
const fameIcon = (tier) => { const u = fameUrl(tier); return u ? `<img class="fame-ico" src="${u}" alt="" title="${esc(fameFr(tier))}">` : "⭐"; };
const fmtDur = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

async function loadPlayer(tag) {
  const hit = profCache[tag];
  if (hit && Date.now() - hit.t < 60e3) return hit.p;
  const p = await api(`/api/player/${tag}`);
  profCache[tag] = { p, t: Date.now() };
  return p;
}

async function pageProfile(tag, tab) {
  if (!profCache[tag]) app.innerHTML = loading("Recherche du joueur…");
  let p;
  try { p = await loadPlayer(tag); } catch (e) {
    app.innerHTML = errorBox(e.message) + `<p style="text-align:center"><a class="chip" href="#/">← Nouvelle recherche</a></p>`;
    return;
  }
  addRecent(p);
  const isMe = cleanTag(p.tag) === getMyTag();
  const base = `#/profil/${cleanTag(p.tag)}`;
  app.innerHTML = `
    <div class="card profile-card">
      <div class="profile-head">
        ${img(iconImg(p.icon?.id), "icône", "avatar")}
        <div style="flex:1;min-width:200px">
          ${isMe ? `<div class="owner-badge">MON COMPTE</div>` : ""}
          <h1 style="color:${esc(nameColor(p))}">${esc(p.name)}</h1>
          <div class="tag">${esc(p.tag)} · Niveau ${p.expLevel}</div>
          ${p.club?.name ? `<div class="small club-line"><img class="club-ico" src="img/club.webp" alt=""> Club : <strong>${esc(p.club.name)}</strong> <span class="muted">${esc(p.club.tag)}</span></div>` : `<div class="small muted">Pas de club</div>`}
          <div class="head-badges">
            ${p.rankedRank ? `<span class="hb" title="Rang classé actuel"><img src="${rankedIcon(p.rankedRank)}" alt="">${esc(rankFr(p.rankedRankName))}</span>` : ""}
            ${p.fameTierName ? `<span class="hb" title="Rang de Fame">${fameIcon(p.fameTierName)}${esc(fameName(p.fameTierName))}</span>` : ""}
            <span class="hb" title="Prestige total"><img src="img/prestige-total.png" alt="">${fmt(p.totalPrestigeLevel)}</span>
          </div>
        </div>
        <div class="head-side">
          <div class="big-num trophy" style="color:var(--accent);font-size:2rem">${fmt(p.trophies)}</div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="btn btn-ghost mine-btn ${isMe ? "on" : ""}" id="minebtn" title="${isMe ? "Ce compte est enregistré comme le tien" : "Enregistrer ce compte comme le tien : il s'ouvrira avec Mon profil"}">
              <img src="img/bookmark.png" alt="">${isMe ? "Mon compte ✓" : "C'est mon compte"}</button>
            <button class="btn btn-violet" id="mkcard">📸 Créer une image</button>
          </div>
        </div>
      </div>
      <nav class="ptabs">
        <a href="${base}" class="${tab === "profil" ? "active" : ""}">Profil</a>
        <a href="${base}/parties" class="${tab === "parties" ? "active" : ""}">Parties</a>
        <a href="${base}/tendances" class="${tab === "tendances" ? "active" : ""}">Tendances</a>
      </nav>
    </div>
    <div id="tab-body"></div>`;
  document.getElementById("mkcard").onclick = () => makeCard(p);
  // Marque-page : enregistre (ou retire) ce compte comme « mon compte » pour ce visiteur
  document.getElementById("minebtn").onclick = () => {
    setMyTag(isMe ? "" : cleanTag(p.tag));
    pageProfile(cleanTag(p.tag), tab);
  };
  const body = document.getElementById("tab-body");
  if (tab === "parties") return tabBattles(p, body);
  if (tab === "tendances") return tabTrends(p, body);
  return tabProfile(p, body);
}

// ---------- Infos importantes : brawlers à débloquer + ce qui manque ----------
function importantHtml(p) {
  const bs = p.brawlers || [];
  const owned = new Set(bs.map((b) => b.id));
  const locked = brawlerList.filter((b) => !owned.has(b.id));
  const notMax = bs.filter((b) => b.power < 11).length;
  const noHC = bs.filter((b) => !(b.hyperCharges?.length)).length;
  const noGadget = bs.filter((b) => !(b.gadgets?.length)).length;
  const noSP = bs.filter((b) => !(b.starPowers?.length)).length;
  return `
    ${kv([
      [`<img class="gi" src="img/ic/unlock.png" alt=""> Brawlers à débloquer`, fmt(locked.length)],
      [`${IC.power11} Pas encore puissance 11`, fmt(notMax)],
      [`${IC.gadget} Sans gadget`, fmt(noGadget)],
      [`${IC.star} Sans pouvoir star`, fmt(noSP)],
      [`${IC.hyper} Sans hypercharge`, fmt(noHC)],
    ])}
    ${locked.length
      ? `<div class="small muted" style="margin:14px 0 8px">Encore à débloquer :</div>
         <div class="locked-list">${locked.map((b) => `<div class="locked-b" title="${esc(cap(b.name))}">
           <img src="${portraitImg(b.id)}" alt="${esc(cap(b.name))}" loading="lazy" onerror="this.src='${brawlerImg(b.id)}'">
           <span>${esc(cap(b.name))}</span></div>`).join("")}</div>`
      : `<p class="muted" style="margin-top:12px">Tous les brawlers sont débloqués 🎉</p>`}`;
}

// ---------- Paliers de trophées des brawlers ----------
function milestonesHtml(p) {
  const bs = p.brawlers || [];
  const steps = [300, 500, 750, 1000, 1250, 1500, 2000, 2500];
  const total = brawlerList.length || bs.length;
  return `<div class="rar-list">${steps.map((s) => {
    const n = bs.filter((b) => b.trophies >= s).length;
    return `<div class="ms-row"><span class="ms-lab">${IC.trophy} ${fmt(s)}+</span>
      <span class="ms-bar"><span style="width:${(n / total) * 100}%"></span></span>
      <strong>${n}<span class="muted small"> / ${total}</span></strong></div>`;
  }).join("")}</div>`;
}

// ---------- Skins équipés (l'API donne le skin choisi pour chaque brawler) ----------
function equippedSkinsHtml(p) {
  const norm = (s) => (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const list = (p.brawlers || []).filter((b) => b.skin?.name && norm(b.skin.name) !== norm(b.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!list.length) return `<p class="muted">Aucun skin équipé (tous les brawlers ont leur skin de base).</p>`;
  return `<div class="small muted" style="margin-bottom:10px"><strong style="color:var(--text)">${list.length}</strong> brawlers avec un skin équipé sur ${(p.brawlers || []).length}</div>
    <div class="skin-eq">${list.map((b) => `<div class="skin-eq-row">
      <img src="${portraitImg(b.id)}" alt="" loading="lazy" onerror="this.src='${brawlerImg(b.id)}'">
      <div><div class="skin-eq-name">${esc(cap(b.skin.name))}</div><div class="small muted">${esc(cap(b.name))}</div></div></div>`).join("")}</div>`;
}

// ---------- Activité sur 28 jours + meilleurs horaires ----------
function activityHtml(items, tag) {
  if (!items.length) return `<p class="muted">Aucune partie enregistrée.</p>`;
  const day = (d) => d.toISOString().slice(0, 10);
  const counts = {}, hours = Array.from({ length: 12 }, () => ({ w: 0, n: 0 }));
  for (const b of items) {
    const d = parseTime(b.battleTime);
    counts[day(d)] = (counts[day(d)] || 0) + 1;
    const o = outcome(b, tag);
    if (o === "draw") continue;
    const h = hours[Math.floor(d.getHours() / 2)];
    h.n++; if (o === "victory") h.w++;
  }
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const days = Array.from({ length: 28 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 27 + i); return d; });
  const max = Math.max(1, ...days.map((d) => counts[day(d)] || 0));
  const active = days.filter((d) => counts[day(d)]).length;
  const peak = Math.max(...days.map((d) => counts[day(d)] || 0));
  const best = hours.map((h, i) => ({ ...h, i })).filter((h) => h.n >= 5).sort((a, b) => b.w / b.n - a.w / a.n).slice(0, 3);
  const pad = (n) => String(n).padStart(2, "0");
  return `<div class="cal-head small muted">${["L", "M", "M", "J", "V", "S", "D"].map((x) => `<span>${x}</span>`).join("")}</div>
    <div class="cal">${Array.from({ length: (days[0].getDay() + 6) % 7 }, () => `<span class="cal-d empty"></span>`).join("")}${days.map((d) => {
      const n = counts[day(d)] || 0;
      return `<span class="cal-d" style="--a:${n ? 0.2 + 0.8 * (n / max) : 0}" title="${d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} : ${n} partie${n > 1 ? "s" : ""}">${d.getDate()}</span>`;
    }).join("")}</div>
    <div class="kv" style="margin-top:12px">
      <div class="kv-row"><span>Jours actifs</span><strong>${active} / 28</strong></div>
      <div class="kv-row"><span>Record en un jour</span><strong>${peak} parties</strong></div>
    </div>
    ${best.length ? `<div class="small muted" style="margin:12px 0 6px">Tes meilleurs horaires :</div>
      ${best.map((h, k) => `<div class="kv-row"><span>#${k + 1} · ${pad(h.i * 2)}h – ${pad((h.i * 2 + 2) % 24)}h</span><strong class="${h.w / h.n >= 0.55 ? "wr-good" : ""}">${pct(h.w / h.n)}</strong></div>`).join("")}` : ""}
    <div class="small muted" style="margin-top:10px">Basé sur les ${items.length} parties enregistrées par le site.</div>`;
}

// ---------- Coéquipiers les plus fréquents et adversaires recroisés ----------
function matesHtml(items, tag) {
  const mates = {}, rivals = {};
  const isBot = (x) => !x.tag || /^bot\s*\d*$/i.test(x.name || "");
  for (const b of items) {
    const teams = b.battle?.teams;
    if (!teams) continue;
    const mine = teams.find((t) => t.some((x) => x.tag === tag));
    if (!mine) continue;
    const o = outcome(b, tag);
    const add = (map, x) => {
      if (isBot(x)) return;
      const m = (map[x.tag] ||= { name: x.name, tag: x.tag, n: 0, w: 0, l: 0 });
      m.n++; if (o === "victory") m.w++; else if (o === "defeat") m.l++;
    };
    mine.filter((x) => x.tag !== tag).forEach((x) => add(mates, x));
    teams.filter((t) => t !== mine).flat().forEach((x) => add(rivals, x));
  }
  const list = (map, min) => Object.values(map).filter((m) => m.n >= min).sort((a, b) => b.n - a.n).slice(0, 5);
  const rows = (arr, empty) => arr.length ? arr.map((m, i) => `<div class="kv-row"><span>#${i + 1} <a href="#/profil/${cleanTag(m.tag)}">${esc(m.name)}</a> <span class="muted small">${m.n}×</span></span>
    <strong><span class="wr-good">${m.w} V</span> · <span class="wr-bad">${m.l} D</span></strong></div>`).join("") : `<p class="muted small">${empty}</p>`;
  return `<h3 style="margin:0 0 8px">Coéquipiers</h3>${rows(list(mates, 2), "Pas encore de coéquipier régulier.")}
    <h3 style="margin:16px 0 8px">Rivaux</h3>${rows(list(rivals, 2), "Aucun adversaire croisé plusieurs fois.")}`;
}

// ---------- Records : niveau d'après les points (seuils du wiki ; 11 et 12 pas encore atteignables) ----------
const RECORDS_LEVELS = [0, 50, 300, 1000, 2000, 7000, 20000, 45000, 70000, 95000, 120000];
const recordsLevel = (pts) => RECORDS_LEVELS.reduce((l, need, i) => (pts >= need ? i : l), 0);
function recordsProgress(pts) {
  const l = recordsLevel(pts), next = RECORDS_LEVELS[l + 1];
  if (next == null) return `<div class="small muted" style="margin-top:8px">Niveau maximum atteignable 🎉</div>`;
  const from = RECORDS_LEVELS[l], ratio = (pts - from) / (next - from);
  return `<div class="rec-prog"><img src="img/records/level-${l}.png" alt="">
    <span class="ms-bar"><span style="width:${Math.round(ratio * 100)}%"></span></span>
    <img src="img/records/level-${l + 1}.png" alt=""></div>
    <div class="small muted">Encore ${fmt(next - pts)} points pour le niveau ${l + 1}</div>`;
}

// ---------- Anciens rangs (rang 35 et ancien prestige) ----------
// L'API officielle ne les donne plus : chiffres entrés à la main, gardés avec les données du joueur sur le serveur.
async function renderLegacy(p) {
  const el = document.getElementById("legacy");
  if (!el) return;
  const url = `/api/skins/${cleanTag(p.tag)}`;
  let data = null;
  try { data = await api(url); } catch {}
  const v = (k) => (data?.[k] ? data[k].have : null);
  const show = () => {
    const r35 = v("rangtrente"), op = v("prestold"), rp = v("records");
    const lvl = rp == null ? null : recordsLevel(rp);
    // Même info dans la vue d'ensemble en haut du profil
    const ov = document.getElementById("ov-legacy");
    if (ov) ov.innerHTML = [
      [`img/records/level-${lvl ?? 0}.png`, "Records", rp == null ? "—" : `Niv. ${lvl} · ${fmt(rp)}`],
      ["img/ic/tier35.webp", "Brawlers rang 35", r35 == null ? "—" : fmt(r35)],
    ].map(([src, l, val]) => `<div class="ov-row"><img class="gi" src="${src}" alt=""><div class="ov-bar"><em>${l}</em><b>${val}</b></div></div>`).join("");
    el.innerHTML = kv([
      [`<img class="gi" src="img/ic/tier35.webp" alt=""> Brawlers rang 35`, r35 == null ? `<span class="muted">—</span>` : fmt(r35)],
      [`<img class="gi" src="img/ic/oldprestige.png" alt=""> Ancien prestige`, op == null ? `<span class="muted">—</span>` : fmt(op)],
      [`<img class="gi" src="img/records/level-${lvl ?? 0}.png" alt=""> Records`, rp == null ? `<span class="muted">—</span>`
        : `Niveau ${lvl} <span class="muted small">· ${fmt(rp)} points</span>`],
    ]) + (rp == null ? "" : recordsProgress(rp)) + `<div class="legacy-foot"><span class="small muted">L'API ne donne pas ces chiffres, ils sont entrés à la main.</span>
      <button class="btn btn-ghost legacy-edit" id="legacy-edit">✏️ ${r35 == null && op == null && rp == null ? "Remplir" : "Modifier"}</button></div>`;
    document.getElementById("legacy-edit").onclick = edit;
  };
  const edit = () => {
    el.innerHTML = `<form class="legacy-form" id="legacy-form">
      <label><img class="gi" src="img/ic/tier35.webp" alt=""> Brawlers rang 35 <input class="input" type="number" min="0" max="999" name="rangtrente" max="${brawlerList.length || 120}" value="${v("rangtrente") ?? ""}"></label>
      <label><img class="gi" src="img/ic/oldprestige.png" alt=""> Ancien prestige <input class="input" type="number" min="0" max="99999" name="prestold" value="${v("prestold") ?? ""}"></label>
      <label><img class="gi" src="img/records/level-6.png" alt=""> Points de Records <input class="input" type="number" min="0" max="99999" name="records" value="${v("records") ?? ""}"></label>
      <div class="legacy-foot"><span class="small" id="legacy-msg"></span>
        <button type="button" class="btn btn-ghost" id="legacy-cancel">Annuler</button><button class="btn">Enregistrer</button></div></form>`;
    document.getElementById("legacy-cancel").onclick = show;
    document.getElementById("legacy-form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const body = { ...(data || {}) };
      delete body.updated;
      // Valeurs impossibles refusées (ex. plus de brawlers rang 35 qu'il n'existe de brawlers)
      const limits = { rangtrente: brawlerList.length || 120, records: 150000 };
      const bad = Object.entries(limits).find(([k, max]) => f.get(k) !== "" && +f.get(k) > max);
      if (bad) { document.getElementById("legacy-msg").innerHTML = `<span class="wr-bad">Chiffre trop grand (maximum ${fmt(bad[1])}).</span>`; return; }
      for (const k of ["rangtrente", "prestold", "records"]) {
        const n = f.get(k);
        if (n === "") delete body[k]; else body[k] = { have: +n, total: 0 };
      }
      try {
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error("Enregistrement impossible");
        data = await r.json();
        show();
      } catch (err) { document.getElementById("legacy-msg").innerHTML = `<span class="wr-bad">${esc(err.message)}</span>`; }
    };
  };
  show();
}

// ---------- Vue d'ensemble façon « carte de joueur » : gros blocs + 3 colonnes avec barres ----------
function overviewHtml(p) {
  const bs = p.brawlers || [], all = brawlerList.length || bs.length;
  const sum = (f) => bs.reduce((s, b) => s + f(b), 0);
  const tot = (k) => brawlerList.reduce((s, b) => s + (b[k]?.length || 0), 0);
  const best = bs.reduce((m, b) => ((b.maxWinStreak || 0) > (m?.maxWinStreak || 0) ? b : m), null);
  const big = (icon, label, val) => `<div class="ov-big"><img src="${icon}" alt=""><div><div class="ov-lab">${label}</div><div class="ov-val">${val}</div></div></div>`;
  const row = (icon, label, val, ratio, col) => `<div class="ov-row">${icon}<div class="ov-bar">
      ${ratio != null ? `<span style="width:${Math.max(3, Math.min(100, ratio * 100))}%;background:${col}"></span>` : ""}
      <em>${label}</em><b>${val}</b></div></div>`;
  const ic = (src) => `<img class="gi" src="${src}" alt="">`;
  const of = (a, b) => `${fmt(a)} / ${fmt(b)}`;
  const prog = (icon, label, a, b, col) => row(icon, label, of(a, b), b ? a / b : 0, col);
  return `<div class="ov card">
    <div class="ov-top">
      <div class="ov-pair">
        ${big("img/ic/trophy.png", "Trophées actuels", fmt(p.trophies))}
        ${big("img/ic/highest.png", "Record", fmt(p.highestTrophies))}
      </div>
      <div class="ov-pair">
        ${p.rankedRank ? big(rankedIcon(p.rankedRank), `Classé · ${esc(rankFr(p.rankedRankName))}`, fmt(p.rankedElo)) : ""}
        ${p.highestAllTimeRankedRank ? big(rankedIcon(p.highestAllTimeRankedRank), `Meilleur · ${esc(rankFr(p.highestAllTimeRankedRankName))}`, fmt(p.highestAllTimeRankedElo)) : ""}
      </div>
    </div>
    <div class="ov-cols">
      <div><div class="ov-title">Stats de base</div>
        ${row(ic("img/prestige-total.png"), "Prestige total", fmt(p.totalPrestigeLevel))}
        ${row(ic("img/ic/prestige-trophy.webp"), "Trophées de prestige", fmt(sum((b) => Math.max(0, b.trophies - 1000))))}
        ${row(IC.xp, "Niveau d'XP", p.expLevel)}
        ${row(best ? img(emojiImg(best.id), best.name, "gi") : IC.streak, "Plus longue série", best ? best.maxWinStreak : "—")}
        ${row(IC.v3, "Victoires 3c3", fmt(p["3vs3Victories"]))}
        ${row(IC.solo, "Victoires solo", fmt(p.soloVictories))}
        ${row(IC.duo, "Victoires duo", fmt(p.duoVictories))}
      </div>
      <div><div class="ov-title">Progression</div>
        ${prog(ic("img/ic/unlock.png"), "Brawlers", bs.length, all, "#9ca3af")}
        ${prog(IC.power11, "Puissance 11", bs.filter((b) => b.power === 11).length, all, "#e64aa8")}
        ${prog(IC.gadget, "Gadgets", sum((b) => b.gadgets?.length || 0), tot("gadgets"), "#34d058")}
        ${prog(IC.star, "Pouvoirs stars", sum((b) => b.starPowers?.length || 0), tot("starPowers"), "#f5c518")}
        ${prog(IC.gear, "Gears", sum((b) => b.gears?.length || 0), tot("gears"), "#38bdf8")}
        ${prog(IC.hyper, "Hypercharges", sum((b) => b.hyperCharges?.length || 0), tot("hyperCharges"), "#c084fc")}
        ${prog(IC.buffie, "Buffies", sum((b) => Object.values(b.buffies || {}).filter(Boolean).length), BUFFIES_TOTAL, "#fb7185")}
      </div>
      <div><div class="ov-title">Fame et prestige</div>
        ${row(fameIcon(p.fameTierName), "Rang de Fame", esc(fameName(p.fameTierName)))}
        ${row(IC.credits, "Crédits de Fame", fmt(p.fame))}
        ${row(IC.power, "Puissance moyenne", (sum((b) => b.power) / Math.max(1, bs.length)).toFixed(2))}
        ${row(prestigeBadge(3), "Brawlers prestige 3", fmt(bs.filter((b) => b.prestigeLevel >= 3).length))}
        ${row(prestigeBadge(2), "Brawlers prestige 2", fmt(bs.filter((b) => b.prestigeLevel === 2).length))}
        ${row(prestigeBadge(1), "Brawlers prestige 1", fmt(bs.filter((b) => b.prestigeLevel === 1).length))}
      </div>
    </div>
  </div>`;
}

// Tuile compacte d'un brawler (grille façon carte de joueur) : portrait + prestige ou logo de rang
function brawlerTile(b, own) {
  const pl = Math.min(3, own?.prestigeLevel || 0);
  const cls = !own ? "t-locked" : pl ? `t-p${pl}` : `t-r${Math.min(4, Math.max(1, own.rank || 1))}`;
  return `<div class="btile ${cls}" ${own ? `data-id="${b.id}"` : ""} title="${esc(cap(b.name))}${own ? ` · ${fmt(own.trophies)} trophées` : " · pas débloqué"}">
    <img class="bt-img" src="${portraitImg(b.id)}" alt="" loading="lazy" onerror="this.src='${brawlerImg(b.id)}'">
    <span class="bt-badge">${!own ? `<img src="img/ic/unlock.png" alt="">` : brawlerBadge(own)}</span>
  </div>`;
}

// ---------- Onglet Profil ----------
function tabProfile(p, body) {
  const bs = p.brawlers || [];
  const total = brawlerList.length;
  const totalGadgets = brawlerList.reduce((s, b) => s + (b.gadgets?.length || 0), 0);
  const totalSP = brawlerList.reduce((s, b) => s + (b.starPowers?.length || 0), 0);
  const totalGears = brawlerList.reduce((s, b) => s + (b.gears?.length || 0), 0);
  const totalHC = brawlerList.reduce((s, b) => s + (b.hyperCharges?.length || 0), 0);
  const sum = (f) => bs.reduce((s, b) => s + f(b), 0);
  const avgPower = bs.length ? sum((b) => b.power) / bs.length : 0;
  const prest = (n) => bs.filter((b) => (b.prestigeLevel || 0) === n).length;
  const best = bs.reduce((m, b) => ((b.maxWinStreak || 0) > (m?.maxWinStreak || 0) ? b : m), null);
  const buffies = sum((b) => Object.values(b.buffies || {}).filter(Boolean).length);
  const of = (a, b) => `${fmt(a)}${b ? `<span class="muted small"> / ${fmt(b)}</span>` : ""}`;

  body.innerHTML = `
    ${overviewHtml(p)}
    <div id="score-card">${scoreHtml(p, null)}</div>
    <div class="sec-grid">
      <div class="sec-col">
      ${sec("Stats de base", kv([
        [`${IC.trophy} Trophées`, fmt(p.trophies)],
        [`<img class="gi" src="img/ic/prestige-trophy.webp" alt=""> Trophées de prestige`, fmt(sum((b) => Math.max(0, b.trophies - 1000)))],
        [`<img class="prestige-ico" src="img/prestige-total.png" alt=""> Prestige total`, fmt(p.totalPrestigeLevel)],
        [`${prestigeBadge(1)} Brawlers Prestige 1`, fmt(prest(1))],
        [`${prestigeBadge(2)} Brawlers Prestige 2`, fmt(prest(2))],
        [`${prestigeBadge(3)} Brawlers Prestige 3`, fmt(prest(3))],
        [`${fameIcon(p.fameTierName)} Rang de Fame`, esc(fameName(p.fameTierName))],
        [`${IC.credits} Crédits de Fame`, fmt(p.fame)],
        [`${IC.xp} Niveau d'XP`,`${p.expLevel}`],
        [`${IC.lastplayed} Dernière partie`, `<span id="last-played" class="muted">…</span>`],
        [`${IC.streak} Plus longue série`, best ? `<span class="streak-val" title="${esc(cap(best.name))}">${img(emojiImg(best.id), best.name, "streak-head")}${best.maxWinStreak}</span>` : "—"],      ]))}
      </div>
      <div class="sec-col">
      ${sec("Progression des brawlers", kv([
        ["Brawlers débloqués", of(bs.length, total)],
        [`${IC.power} Puissance moyenne`, avgPower.toFixed(2)],
        [`${IC.power11} Brawlers puissance 11`, fmt(bs.filter((b) => b.power === 11).length)],
        [`${IC.gadget} Gadgets`, of(sum((b) => b.gadgets?.length || 0), totalGadgets)],
        [`${IC.star} Pouvoirs stars`, of(sum((b) => b.starPowers?.length || 0), totalSP)],
        [`${IC.gear} Gears`, of(sum((b) => b.gears?.length || 0), totalGears)],
        [`${IC.hyper} Hypercharges`, of(sum((b) => b.hyperCharges?.length || 0), totalHC)],
        [`${IC.buffie} Buffies`, of(buffies, BUFFIES_TOTAL)],
        [`<img class="gi" src="img/ic/unlock.png" alt=""> Brawlers à débloquer`, fmt(Math.max(0, total - bs.length))],
        [`${IC.power11} Pas encore puissance 11`, fmt(bs.filter((b) => b.power < 11).length)],
        [`${IC.solo} Brawler le plus joué`, `<span id="most-played" class="muted">…</span>`],      ]))}
      </div>
    </div>

    <div class="sec-grid">
      ${sec("Par rareté", rarityHtml(p))}
      ${sec(`${IC.power} Par niveau de puissance`, powerHtml(p))}
    </div>
    ${sec(`${IC.trophy} Paliers de trophées`, milestonesHtml(p))}

    ${sec(`${IC.ranked} Classé`, `
      <div class="stats" style="margin-top:0">
        ${[["Rang actuel", p.rankedRank, p.rankedRankName, p.rankedElo, ""],
          ["Meilleur cette saison", p.highestSeasonRankedRank, p.highestSeasonRankedRankName, p.highestSeasonRankedElo, ""],
          ["Meilleur de tous les temps", p.highestAllTimeRankedRank, p.highestAllTimeRankedRankName, p.highestAllTimeRankedElo, "gold"]]
          .map(([label, rank, name, elo, cls]) => `
          <div class="stat ranked ${cls}">
            ${rank ? `<img class="rank-ico" src="${rankedIcon(rank)}" alt="" onerror="this.remove()">` : ""}
            <div><div class="label">${label}</div><div class="big-num">${esc(rankFr(name))}</div><div class="muted small">${fmt(elo)} points</div></div>
          </div>`).join("")}
      </div>`)}

    ${sec("Victoires", `
      <div class="stats" style="margin-top:0">
        <div class="stat"><div class="label">${IC.v3} 3 contre 3</div><div class="big-num">${fmt(p["3vs3Victories"])}</div></div>
        <div class="stat"><div class="label">${IC.solo} Survivant solo</div><div class="big-num">${fmt(p.soloVictories)}</div></div>
        <div class="stat"><div class="label">${IC.duo} Survivant duo</div><div class="big-num">${fmt(p.duoVictories)}</div></div>
        <div class="stat"><div class="label">${IC.trophy} Total</div><div class="big-num">${fmt(p["3vs3Victories"] + p.soloVictories + p.duoVictories)}</div></div>
      </div>`)}

    ${sec(`Forme récente`, `<div id="form">${loading()}</div>`)}

    <div class="sec-grid">
      ${sec(`${IC.calendar} Activité`, `<div id="activity">${loading()}</div>`)}
      ${sec("Coéquipiers et rivaux", `<div id="mates">${loading()}</div>`)}
    </div>

    ${sec(`Brawlers`, `
      <div class="toolbar">
        <input id="bsearch" class="input" placeholder="🔍 Chercher un brawler" />
        <select id="bview">
          <option value="tiles">Affichage : tuiles</option>
          <option value="cards">Affichage : cartes</option>
        </select>
        <select id="bsort">
          <option value="trophies">Trier : trophées</option>
          <option value="power">Trier : puissance</option>
          <option value="prestige">Trier : prestige</option>
          <option value="streak">Trier : meilleure série</option>
          <option value="name">Trier : nom</option>
        </select>
        <span class="small muted">Clique sur un brawler pour voir sa fiche</span>
      </div>
      <div class="brawler-grid" id="bgrid"></div>
      <div class="legend small muted">
        <span>${IC.gadget} gadgets</span><span>${IC.star} pouvoirs stars</span>
        <span>${IC.hyper} hypercharge</span><span>${IC.gear} gears</span><span>${IC.power11} puissance 11</span><span>${IC.streak} série en cours</span>
      </div>`)}`;

  const renderGrid = () => {
    const q = document.getElementById("bsearch").value.trim().toLowerCase();
    const s = document.getElementById("bsort").value;
    const sorters = {
      trophies: (a, b) => b.trophies - a.trophies,
      power: (a, b) => b.power - a.power || b.trophies - a.trophies,
      prestige: (a, b) => (b.prestigeLevel || 0) - (a.prestigeLevel || 0) || b.trophies - a.trophies,
      streak: (a, b) => (b.maxWinStreak || 0) - (a.maxWinStreak || 0),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    const list = bs.filter((b) => b.name.toLowerCase().includes(q)).sort(sorters[s]);
    const g = document.getElementById("bgrid");
    const tiles = document.getElementById("bview").value === "tiles";
    g.className = tiles ? "btile-grid" : "brawler-grid";
    if (tiles) {
      // Grille façon carte de joueur : prestige d'abord, puis rangs, puis brawlers pas débloqués
      const locked = brawlerList.filter((b) => !bs.some((o) => o.id === b.id) && b.name.toLowerCase().includes(q));
      g.innerHTML = [...list.map((b) => brawlerTile(b, b)), ...locked.map((b) => brawlerTile(b, null))].join("") || `<p class="muted">Aucun brawler.</p>`;
      g.querySelectorAll(".btile[data-id]").forEach((c) => (c.onclick = () => openBrawlerSheet(p, +c.dataset.id)));
      return;
    }
    g.innerHTML = list.map(brawlerCard).join("") || `<p class="muted">Aucun brawler.</p>`;
    // Clic sur une carte = fiche détaillée dans une fenêtre
    g.querySelectorAll(".brawler[data-id]").forEach((c) => (c.onclick = () => openBrawlerSheet(p, +c.dataset.id)));
  };
  document.getElementById("bsearch").oninput = renderGrid;
  document.getElementById("bsort").onchange = renderGrid;
  document.getElementById("bview").onchange = renderGrid;
  document.getElementById("bsort").value = "prestige";
  renderGrid();

  api(`/api/player/${cleanTag(p.tag)}/battles`).then((log) => {
    const items = log.items || [];
    document.getElementById("form").innerHTML = formHtml(items.slice(0, 25), p.tag) +
      (items.length ? `<h3 style="margin:18px 0 8px">Dernières parties</h3>
        <div class="battles">${items.slice(0, 5).map((b) => battleDetail(b, p.tag)).join("")}</div>
        <p style="margin:10px 0 0"><a class="chip" href="#/profil/${cleanTag(p.tag)}/parties">Voir toutes les parties →</a></p>` : "");
    document.getElementById("score-card").innerHTML = scoreHtml(p, items);
    fillExtraStats(p, items);
    // Brawler le plus joué, d'après les parties enregistrées par le site
    const use = {};
    for (const b of items) { const me = findMe(b, p.tag); if (me) use[me.brawler.id] = (use[me.brawler.id] || 0) + 1; }
    const top = Object.entries(use).sort((a, b) => b[1] - a[1])[0];
    const mp = document.getElementById("most-played");
    if (mp) {
      mp.classList.remove("muted");
      mp.innerHTML = top ? `<span class="streak-val" title="${top[1]} parties">${img(portraitImg(+top[0]), "", "streak-head")}${esc(cap(brawlerList.find((x) => x.id === +top[0])?.name || ""))} <span class="muted small">${top[1]} parties</span></span>` : "—";
    }
    document.getElementById("activity").innerHTML = activityHtml(items, p.tag);
    document.getElementById("mates").innerHTML = matesHtml(items, p.tag);
  }).catch(() => (document.getElementById("form").innerHTML = `<p class="muted">Parties indisponibles.</p>`));
}

function brawlerCard(b) {
  const tip = [
    `Record : ${fmt(b.highestTrophies)}`,
    b.skin?.name ? `Skin : ${cap(b.skin.name)}` : "",
    `Meilleure série : ${b.maxWinStreak || 0}`,
    b.gadgets?.length ? `Gadgets : ${b.gadgets.map((x) => cap(x.name)).join(", ")}` : "",
    b.starPowers?.length ? `Pouvoirs stars : ${b.starPowers.map((x) => cap(x.name)).join(", ")}` : "",
    b.hyperCharges?.length ? `Hypercharge : ${b.hyperCharges.map((x) => cap(x.name)).join(", ")}` : "",
    b.gears?.length ? `Gears : ${b.gears.map((x) => cap(x.name)).join(", ")}` : "",
  ].filter(Boolean).join("\n");
  return `
    <div class="brawler ${rankClass(b.trophies)} prest-${Math.min(3, b.prestigeLevel || 0)}" data-id="${b.id}" title="${esc(tip)}" style="cursor:pointer">
      <span class="power-ic">${b.power === 11 ? IC.power11 : `${IC.power}<b>${b.power}</b>`}</span>
      ${brawlerBadge(b, "pbadge-card")}
      <div class="brawler-art">${img(brawlerImg(b.id), b.name)}</div>
      <div class="name">${esc(cap(b.name))}</div>
      <div class="b-tro"><span title="Trophées actuels">${IC.trophy}${fmt(b.trophies)}</span><span title="Record">${IC.highest}${fmt(b.highestTrophies)}</span></div>
      <div class="tbar"><span style="width:${Math.min(100, (b.trophies / Math.max(1, b.highestTrophies)) * 100)}%"></span></div>
      <div class="pills">
        ${b.gadgets?.length ? `<i class="pill-ic">${buffIc("gadget", b.buffies?.gadget)}${b.gadgets.length}</i>` : ""}
        ${b.starPowers?.length ? `<i class="pill-ic">${buffIc("star", b.buffies?.starPower)}${b.starPowers.length}</i>` : ""}
        ${b.hyperCharges?.length ? `<i class="pill-ic">${buffIc("hyper", b.buffies?.hyperCharge)}</i>` : ""}
        ${b.gears?.length ? `<i class="pill-ic">${IC.gear}${b.gears.length}</i>` : ""}
        ${b.currentWinStreak ? `<i class="pill-ic">${IC.streak}${b.currentWinStreak}</i>` : ""}
      </div>
    </div>`;
}

function formHtml(items, myTag) {
  const team = items.filter((b) => b.battle?.result);
  const wins = team.filter((b) => b.battle.result === "victory").length;
  const losses = team.filter((b) => b.battle.result === "defeat").length;
  const delta = items.reduce((s, b) => s + (b.battle?.trophyChange || 0), 0);
  const usage = {};
  for (const b of items) {
    const me = (b.battle?.teams?.flat() || b.battle?.players || []).find((x) => x.tag === myTag);
    if (me) usage[me.brawler.name] = (usage[me.brawler.name] || 0) + 1;
  }
  const favs = Object.entries(usage).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const stars = items.filter((b) => b.battle?.starPlayer?.tag === myTag).length;
  if (!items.length) return `<p class="muted">Aucune partie récente.</p>`;
  return `
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <span><strong class="wr-good">${wins} V</strong> · <strong class="wr-bad">${losses} D</strong> · Taux de victoire : <strong>${pct(wins / Math.max(1, wins + losses))}</strong> · ⭐ Joueur star : <strong>${stars}</strong></span>
      <span>Trophées : <strong class="${delta >= 0 ? "wr-good" : "wr-bad"}">${delta >= 0 ? "+" : ""}${delta}</strong></span>
    </div>
    <div class="wl"><div class="w" style="flex:${wins}"></div><div class="l" style="flex:${losses}"></div></div>
    ${favs.length ? `<div class="small muted" style="margin-top:8px">Brawlers les plus joués :</div>
      <div class="mini-brawlers" style="margin-top:6px">${favs.map(([n, c]) => `<span title="${esc(cap(n))} — ${c} parties">${img(brawlerImg(n), n)}</span>`).join("")}</div>` : ""}`;
}

// ---------- Image de profil ----------
async function makeCard(p) {
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `<div class="modal-box modal-wide"><h3>Ton image de profil</h3><div id="card-wrap">${loading("Création de l'image…")}</div>
    <div class="modal-actions"><a class="btn" id="dl" download="KD6-Brawl-${cleanTag(p.tag)}.png">⬇ Télécharger</a><button class="btn btn-ghost" id="close">Fermer</button></div></div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) close(); };
  modal.querySelector("#close").onclick = close;

  try { await Promise.all([document.fonts.load('60px "Lilita One"'), document.fonts.load('700 24px Inter')]); } catch {}
  const loadImg = (u) => new Promise((res) => {
    if (!u) return res(null);
    const i = new Image();
    i.onload = () => res(i); i.onerror = () => res(null);
    i.src = /^https?:/.test(u) && !DEMO_MODE ? "/img?u=" + encodeURIComponent(u) : u;
  });

  // ---- données ----
  const bs = p.brawlers || [];
  const byId = Object.fromEntries(bs.map((b) => [b.id, b]));
  const all = brawlerList.length ? brawlerList : bs;
  const total = all.length;
  const sum = (f) => bs.reduce((s, b) => s + f(b), 0);
  const tot = (k) => all.reduce((s, b) => s + (b[k]?.length || 0), 0);
  const best = bs.reduce((m, b) => ((b.maxWinStreak || 0) > (m?.maxWinStreak || 0) ? b : m), null);
  const buffies = sum((b) => Object.values(b.buffies || {}).filter(Boolean).length);
  const tiles = all.map((b) => ({ id: b.id, name: b.name, own: byId[b.id] }))
    .sort((a, b) => (!a.own) - (!b.own) || (b.own?.prestigeLevel || 0) - (a.own?.prestigeLevel || 0) || (b.own?.trophies || 0) - (a.own?.trophies || 0));

  // ---- dimensions ----
  const W = 1620, M = 24, COLS = 10, TW = 150, TH = 84, TG = 8;
  const HEAD = 250, PANEL = 300, GRID_Y = HEAD + PANEL + 30;
  const rows = Math.ceil(tiles.length / COLS);
  const H = GRID_Y + rows * (TH + TG) + 50;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");

  // ---- images ----
  const ic = (f) => loadImg(`img/ic/${f}`);
  const [avatar, clubImg, trophyI, highestI, prestTot, credI, xpI, streakI, v3I, soloI, duoI, unlockI, p11I, gadI, spI, gearI, hcI, buffI, powI, fameI,
    rankCur, rankSeason, rankBest, pr1, pr2, pr3, bestHead] = await Promise.all([
    loadImg(iconImg(p.icon?.id)), loadImg("img/club.webp"), ic("trophy.png"), ic("highest.png"), loadImg("img/prestige-total.png"),
    ic("credits.png"), ic("xp.png"), ic("streak.png"), ic("3v3.png"), ic("solo.png"), ic("duo.png"), ic("unlock.png"), ic("power11.png"),
    ic("gadget.png"), ic("starpower.png"), ic("gear.png"), ic("hypercharge.webp"), ic("buffie.png"), ic("power.png"),
    loadImg(fameUrl(p.fameTierName)),
    loadImg(p.rankedRank ? rankedIcon(p.rankedRank) : ""), loadImg(p.highestSeasonRankedRank ? rankedIcon(p.highestSeasonRankedRank) : ""),
    loadImg(p.highestAllTimeRankedRank ? rankedIcon(p.highestAllTimeRankedRank) : ""),
    loadImg("img/prestige-1.png"), loadImg("img/prestige-2.png"), loadImg("img/prestige-3.png"),
    loadImg(best ? emojiImg(best.id) : ""),
  ]);
  const prImg = [null, pr1, pr2, pr3];
  const rkImg = [null, ...(await Promise.all([1, 2, 3, 4].map((r) => loadImg(`img/rank-${r}.png`))))];
  const ports = await Promise.all(tiles.map((t) => loadImg(portraitImg(t.id)).then((i) => i || loadImg(brawlerImg(t.id)))));

  // ---- helpers ----
  const rr = (x, y, w, h, r, fill, stroke, lw = 2) => {
    g.beginPath(); g.roundRect(x, y, w, h, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  };
  const txt = (t, x, y, font, col, align = "left", outline = 0) => {
    g.font = font; g.textAlign = align;
    if (outline) { g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = outline; g.strokeText(t, x, y); }
    g.fillStyle = col; g.fillText(t, x, y); g.textAlign = "left";
  };
  // Texte centré au pixel près sur (cx, cy), d'après la forme réelle des chiffres
  const centerTxt = (t, cx, cy, font, col, outline = 0) => {
    g.font = font; g.textAlign = "left";
    const m = g.measureText(t);
    const x = cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 + m.actualBoundingBoxLeft;
    const y = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    if (outline) { g.lineJoin = "round"; g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = outline; g.strokeText(t, x, y); }
    g.fillStyle = col; g.fillText(t, x, y);
  };
  const icon = (im, x, y, s) => { if (!im) return; const r = im.width / im.height; const w = r >= 1 ? s : s * r, h = r >= 1 ? s / r : s; g.drawImage(im, x + (s - w) / 2, y + (s - h) / 2, w, h); };
  const lin = (x0, y0, x1, y1, stops) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => l.addColorStop(o, col)); return l; };

  // ---- fond ----
  g.fillStyle = lin(0, 0, W, H, [[0, "#3b1a8f"], [0.45, "#5b21b6"], [0.75, "#9d2a8a"], [1, "#c2367a"]]);
  g.fillRect(0, 0, W, H);
  for (const [x, y, r, col] of [[W * 0.7, 0, 700, "rgba(255,210,63,.18)"], [0, H, 800, "rgba(77,219,255,.14)"], [W * 0.5, GRID_Y + 300, 700, "rgba(255,160,40,.16)"]]) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }

  // ---- en-tête : avatar, pseudo, tag, club ----
  g.save(); rr(M, M, 150, 150, 26); g.clip(); g.fillStyle = "#2a2460"; g.fillRect(M, M, 150, 150); if (avatar) g.drawImage(avatar, M, M, 150, 150); g.restore();
  rr(M, M, 150, 150, 26, null, "#111", 6);
  txt(p.name, M + 172, M + 72, '76px "Lilita One"', nameColor(p), "left", 10);
  txt(p.tag, M + 174, M + 116, '34px "Lilita One"', "rgba(255,255,255,.75)", "left", 6);
  if (p.club?.name) { icon(clubImg, M + 172, M + 128, 40); txt(p.club.name, M + 220, M + 160, '34px "Lilita One"', "#fff", "left", 6); }
  // bandeau KD6-Brawl
  rr(M, M + 176, 700, 44, 12, "rgba(10,6,30,.45)", "rgba(255,255,255,.18)");
  g.save(); g.translate(M + 14, M + 184); g.rotate(-0.05);
  rr(0, 0, 70, 30, 7, lin(0, 0, 70, 0, [[0, "#ffd23f"], [1, "#ff7a18"]])); txt("KD6", 9, 25, '26px "Lilita One"', "#1d1200"); g.restore();
  txt("-Brawl", M + 92, M + 208, '26px "Lilita One"', "#fff");
  txt(`Niveau ${p.expLevel}  ·  généré le ${new Date().toLocaleDateString("fr-FR")}`, M + 690, M + 205, "700 18px Inter", "rgba(255,255,255,.7)", "right");

  // ---- en-tête : trophées & classé ----
  const bigBlock = (x, topIcon, label1, v1, i1, label2, v2, i2) => {
    icon(topIcon, x + 120, M - 6, 70);
    [[label1, v1, i1, M + 82], [label2, v2, i2, M + 168]].forEach(([lab, val, im, y]) => {
      txt(lab, x + 160, y - 6, '22px "Lilita One"', "rgba(255,255,255,.75)", "center");
      g.save(); g.transform(1, 0, -0.18, 1, 0, 0); rr(x + 70 + y * 0.18, y, 300, 66, 8, "rgba(10,6,30,.55)"); g.restore();
      icon(im, x, y - 6, 78);
      txt(val, x + 230, y + 54, '56px "Lilita One"', "#fff", "center", 8);
    });
  };
  bigBlock(W - 820, trophyI, "Record", fmt(p.highestTrophies), highestI, "Actuels", fmt(p.trophies), trophyI);
  bigBlock(W - 420, rankBest || rankCur, "Meilleur", fmt(p.highestAllTimeRankedElo || 0), rankBest, "Actuel", fmt(p.rankedElo || 0), rankCur);

  // ---- panneau de stats ----
  const PY = HEAD + 10;
  rr(M, PY, W - 2 * M, PANEL, 26, "rgba(248,244,255,.95)", "#1a0f3a", 4);
  const colW = (W - 2 * M) / 3;
  const titles = ["Stats de base", "Progression", "Classé & Fame"];
  titles.forEach((t, i) => {
    const cx = M + colW * i + colW / 2;
    g.font = '26px "Lilita One"'; const tw = g.measureText(t).width + 30;
    rr(cx - tw / 2, PY - 16, tw, 36, 10, "#1a0f3a"); txt(t, cx, PY + 11, '26px "Lilita One"', "#fff", "center");
    if (i) { g.fillStyle = "rgba(26,15,58,.35)"; g.fillRect(M + colW * i, PY + 30, 3, PANEL - 50); }
  });
  const ROW = 36, RY = PY + 34;
  const row = (col, i, im, label, value, ratio, barCol) => {
    const x = M + colW * col + 22, y = RY + i * ROW, w = colW - 44;
    icon(im, x, y + 2, 30);
    rr(x + 40, y + 4, w - 40, 28, 6, "rgba(26,15,58,.08)");
    if (ratio != null) rr(x + 40, y + 4, Math.max(10, (w - 40) * Math.min(1, ratio)), 28, 6, barCol);
    txt(label, x + 50, y + 25, "700 17px Inter", "#3a2d63");
    txt(value, x + w - 10, y + 27, '24px "Lilita One"', "#1a0f3a", "right");
  };
  const of = (a, b) => `${fmt(a)} / ${fmt(b)}`;
  [[prestTot, "Prestige total", fmt(p.totalPrestigeLevel)],
   [credI, "Crédits de Fame", fmt(p.fame)],
   [xpI, "Niveau d'XP", `${p.expLevel}`],
   [best ? bestHead : streakI, "Plus longue série", best ? `${best.maxWinStreak}` : "—"],
   [v3I, "Victoires 3c3", fmt(p["3vs3Victories"])],
   [soloI, "Victoires solo", fmt(p.soloVictories)],
   [duoI, "Victoires duo", fmt(p.duoVictories)]].forEach((r, i) => row(0, i, ...r));
  const prog = [
    [unlockI, "Brawlers", bs.length, total, "#9ca3af"],
    [p11I, "Puissance 11", bs.filter((b) => b.power === 11).length, total, "#e64aa8"],
    [gadI, "Gadgets", sum((b) => b.gadgets?.length || 0), tot("gadgets"), "#34d058"],
    [spI, "Pouvoirs stars", sum((b) => b.starPowers?.length || 0), tot("starPowers"), "#f5c518"],
    [gearI, "Gears", sum((b) => b.gears?.length || 0), tot("gears"), "#38bdf8"],
    [hcI, "Hypercharges", sum((b) => b.hyperCharges?.length || 0), tot("hyperCharges"), "#c084fc"],
    [buffI, "Buffies", buffies, BUFFIES_TOTAL, "#fb7185"],
  ];
  prog.forEach(([im, l, a, b, col], i) => row(1, i, im, l, of(a, b), b ? a / b : 0, col));
  [[rankCur, "Rang actuel", rankFr(p.rankedRankName)],
   [rankSeason, "Meilleur saison", rankFr(p.highestSeasonRankedRankName)],
   [rankBest, "Meilleur de tous", rankFr(p.highestAllTimeRankedRankName)],
   [fameI || credI, "Rang de Fame", fameName(p.fameTierName)],
   [powI, "Puissance moyenne", (sum((b) => b.power) / Math.max(1, bs.length)).toFixed(2)],
   [prImg[3], "Brawlers prestige 3", fmt(bs.filter((b) => b.prestigeLevel >= 3).length)],
   [prImg[2], "Brawlers prestige 2", fmt(bs.filter((b) => b.prestigeLevel === 2).length)]].forEach((r, i) => row(2, i, ...r));

  // ---- grille des brawlers ----
  const PCOL = { 3: ["#ffcf3a", "#b8860b"], 2: ["#e8334f", "#7a1024"], 1: ["#8b5cf6", "#3b1a8f"] };
  tiles.forEach((t, k) => {
    const x = M + (k % COLS) * (TW + TG), y = GRID_Y + Math.floor(k / COLS) * (TH + TG);
    const b = t.own, pl = Math.min(3, b?.prestigeLevel || 0);
    const RCOL = { 4: ["#f2b33a", "#8a5a10"], 3: ["#b9b6e6", "#5b58a0"], 2: ["#ef8a3a", "#7a3a10"], 1: ["#a8573f", "#4a2418"] };
    const rk = Math.min(4, Math.max(1, b?.rank || 1));
    const [c1, c2] = !b ? ["#8a8a9a", "#4b4b5a"] : pl ? PCOL[pl] : RCOL[rk];
    g.save(); rr(x, y, TW, TH, 8); g.clip();
    g.fillStyle = lin(x, y, x + TW, y + TH, [[0, c1], [1, c2]]); g.fillRect(x, y, TW, TH);
    g.fillStyle = "rgba(255,255,255,.08)"; for (let s = -TH; s < TW; s += 22) { g.beginPath(); g.moveTo(x + s, y + TH); g.lineTo(x + s + 10, y + TH); g.lineTo(x + s + 10 + TH, y); g.lineTo(x + s + TH, y); g.fill(); }
    if (ports[k]) {
      if (!b) g.filter = "grayscale(1) brightness(.75)";
      g.drawImage(ports[k], x, y, TH, TH); g.filter = "none";
    }
    g.restore();
    rr(x, y, TW, TH, 8, null, "rgba(0,0,0,.55)", 2);
    const rx = x + TH + (TW - TH) / 2;
    if (!b) icon(unlockI, rx - 22, y + 20, 44);
    else if (pl) {
      const im = prImg[pl], S = 56;
      icon(im, rx - S / 2, y + 14, S);
      // centre de la face du bouclier (~44 % de la hauteur, l'ombre est en bas)
      const ih = im ? (im.width >= im.height ? S * im.height / im.width : S) : S;
      centerTxt(String(b.prestigeLevel), rx, y + 14 + (S - ih) / 2 + ih * 0.44, '30px "Lilita One"', "#fff", 6);
    } else {
      icon(rkImg[rk], rx - 28, y + 14, 56); // logo de rang : bois, bronze, argent ou or
    }
  });

  txt(`KD6-Brawl · ${p.name} ${p.tag} · ${bs.length}/${total} brawlers`, M, H - 18, "600 17px Inter", "rgba(255,255,255,.7)");

  const wrap = modal.querySelector("#card-wrap");
  wrap.innerHTML = "";
  c.className = "card-canvas";
  wrap.appendChild(c);
  try { modal.querySelector("#dl").href = c.toDataURL("image/png"); }
  catch { modal.querySelector("#dl").outerHTML = `<span class="muted small">Téléchargement indisponible en mode démo.</span>`; }
}
