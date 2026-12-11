// KD6-Brawl — Score KD6, Records, Pour tout maxer, page Brawlers
const clamp10 = (x) => Math.max(0, Math.min(10, x));

// ---------- Score KD6 (notre propre formule) ----------
function kd6Score(p, battles) {
  const bs = p.brawlers || [];
  const parts = [];
  parts.push({ label: "Trophées", w: 0.3, v: clamp10(((p.trophies - 5000) / (150000 - 5000)) * 10), info: fmt(p.trophies) });
  const rank = p.highestAllTimeRankedRank || p.rankedRank || 0;
  parts.push({ label: "Meilleur rang classé", w: 0.2, v: clamp10((rank / 22) * 10), info: rankFr(p.highestAllTimeRankedRankName) });
  const avgPrest = bs.length ? (p.totalPrestigeLevel || 0) / bs.length : 0;
  parts.push({ label: "Prestige", w: 0.15, v: clamp10((avgPrest / 2) * 10), info: `${fmt(p.totalPrestigeLevel)} au total` });
  const prog = bs.length ? bs.reduce((s, b) => s + (b.power / 11 + Math.min(2, b.gadgets?.length || 0) / 2 + Math.min(2, b.starPowers?.length || 0) / 2 + (b.hyperCharges?.length ? 1 : 0)) / 4, 0) / bs.length : 0;
  parts.push({ label: "Progression des brawlers", w: 0.15, v: clamp10(prog * 10), info: `${Math.round(prog * 100)} % complété` });
  if (battles) {
    const res = battles.map((b) => outcome(b, p.tag)).filter((r) => r !== "draw");
    if (res.length >= 10) {
      const wr = res.filter((r) => r === "victory").length / res.length;
      parts.push({ label: "Taux de victoire récent", w: 0.2, v: clamp10(((wr - 0.35) / 0.35) * 10), info: `${pct(wr)} sur ${res.length} parties` });
    }
  }
  const W = parts.reduce((s, x) => s + x.w, 0);
  const score = parts.reduce((s, x) => s + x.v * x.w, 0) / W;
  const levels = [[3, "Débutant"], [5, "Moyen"], [6.5, "Bon"], [8, "Très bon"], [9, "Expert"], [11, "Légende"]];
  return { score, label: levels.find(([t]) => score < t)[1], parts };
}

function scoreHtml(p, battles) {
  const s = kd6Score(p, battles);
  const C = 2 * Math.PI * 42, frac = s.score / 10;
  const col = s.score >= 8 ? "#34e3a1" : s.score >= 6.5 ? "#22d3ee" : s.score >= 5 ? "#ffd23f" : "#ff8a1f";
  return `
    <div class="card score-card" style="margin-top:20px">
      <div class="score-ring">
        <svg viewBox="0 0 100 100" role="img" aria-label="Score KD6 ${s.score.toFixed(1)} sur 10">
          <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>
          <circle cx="50" cy="50" r="42" fill="none" stroke="${col}" stroke-width="9" stroke-linecap="round"
            stroke-dasharray="${(C * frac).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/>
        </svg>
        <div class="score-num"><span class="big-num">${s.score.toFixed(1)}</span><span class="muted small">/ 10</span></div>
      </div>
      <div style="flex:1;min-width:240px">
        <div class="label muted small" style="text-transform:uppercase;letter-spacing:1px;font-weight:700">Score KD6</div>
        <h3 style="margin:2px 0 10px;color:${col};font-size:1.5rem">${s.label}</h3>
        <div class="score-parts">${s.parts.map((x) => `
          <div class="sp-row" title="${esc(x.info)}">
            <span>${esc(x.label)}</span>
            <div class="bar-track"><span style="width:${x.v * 10}%;background:${col}"></span></div>
            <strong>${x.v.toFixed(1)}</strong>
          </div>`).join("")}</div>
        <div class="small muted" style="margin-top:8px">Note calculée par KD6-Brawl : trophées 30 %, classé 20 %, prestige 15 %, progression 15 %, taux de victoire récent 20 %.${battles ? "" : " (Le taux de victoire s'ajoute dès que les parties sont chargées.)"}</div>
      </div>
    </div>`;
}

// ---------- Records perso ----------
function recordsHtml(p) {
  const bs = p.brawlers || [];
  const by = (f) => bs.reduce((m, b) => (!m || f(b) > f(m) ? b : m), null);
  const topTro = by((b) => b.highestTrophies);
  const topStreak = by((b) => b.maxWinStreak || 0);
  const topPrest = by((b) => (b.prestigeLevel || 0) * 10000 + b.trophies);
  const tile = (icon, label, value, sub) => `
    <div class="rec">${icon}<div style="min-width:0"><div class="label">${label}</div><div class="big-num">${value}</div>${sub ? `<div class="small muted">${sub}</div>` : ""}</div></div>`;
  return `<div class="rec-grid">
    ${tile(`<div class="rec-emoji">${IC.highest}</div>`, "Record de trophées", fmt(p.highestTrophies), "Compte")}
    ${topTro ? tile(img(brawlerImg(topTro.id), topTro.name, "rec-img"), "Brawler record", fmt(topTro.highestTrophies), esc(cap(topTro.name))) : ""}
    ${topStreak ? tile('<div class="rec-emoji">🔥</div>', "Plus longue série", fmt(topStreak.maxWinStreak || 0), `avec ${esc(cap(topStreak.name))}`) : ""}
    ${p.highestAllTimeRankedRank ? tile(`<img class="rec-img" src="${rankedIcon(p.highestAllTimeRankedRank)}" alt="">`, "Meilleur classé", fmt(p.highestAllTimeRankedElo), esc(rankFr(p.highestAllTimeRankedRankName))) : ""}
    ${p.highestSeasonRankedRank ? tile(`<img class="rec-img" src="${rankedIcon(p.highestSeasonRankedRank)}" alt="">`, "Meilleur cette saison", fmt(p.highestSeasonRankedElo), esc(rankFr(p.highestSeasonRankedRankName))) : ""}
    ${tile('<img class="rec-img" src="img/prestige-total.png" alt="">', "Prestige total", fmt(p.totalPrestigeLevel), topPrest?.prestigeLevel ? `max : ${esc(cap(topPrest.name))} (P${topPrest.prestigeLevel})` : "")}
    ${tile(`<div class="rec-emoji">${IC.trophy}</div>`, "Victoires au total", fmt(p["3vs3Victories"] + p.soloVictories + p.duoVictories), `${fmt(p["3vs3Victories"])} en 3c3`)}
  </div>`;
}

// ---------- Pour tout maxer ----------
// Coût pour passer du niveau N au niveau N+1 (index = N)
const PP_COST = [0, 20, 30, 50, 80, 130, 210, 340, 550, 890, 1440];
const COIN_COST = [0, 20, 35, 75, 140, 290, 480, 800, 1250, 1875, 2800];
const PRICE = { gadget: 1000, starPower: 2000, hyper: 5000 };

function maxHtml(p) {
  const bs = p.brawlers || [];
  const ref = Object.fromEntries(brawlerList.map((b) => [b.id, b]));
  let pp = 0, coinsPower = 0, gMiss = 0, spMiss = 0, hcMiss = 0, maxed = 0;
  for (const b of bs) {
    for (let l = b.power; l < 11; l++) { pp += PP_COST[l]; coinsPower += COIN_COST[l]; }
    const gTot = ref[b.id]?.gadgets?.length ?? 2, sTot = ref[b.id]?.starPowers?.length ?? 2;
    const g = Math.max(0, gTot - (b.gadgets?.length || 0)), s = Math.max(0, sTot - (b.starPowers?.length || 0)), h = b.hyperCharges?.length ? 0 : 1;
    gMiss += g; spMiss += s; hcMiss += h;
    if (b.power === 11 && !g && !s && !h) maxed++;
  }
  const coins = coinsPower + gMiss * PRICE.gadget + spMiss * PRICE.starPower + hcMiss * PRICE.hyper;
  const missingBrawlers = Math.max(0, brawlerList.length - bs.length);
  const done = bs.length ? maxed / bs.length : 0;
  return `
    <div class="max-head">
      <div><span class="big-num">${fmt(maxed)}</span> <span class="muted">/ ${fmt(bs.length)} brawlers complètement maxés</span></div>
      <div class="bar-track" style="flex:1;min-width:160px"><span style="width:${done * 100}%" class="good"></span></div>
      <strong>${pct(done)}</strong>
    </div>
    <div class="stats" style="margin-top:12px">
      <div class="stat"><div class="label">${IC.power} Points de puissance</div><div class="big-num">${fmt(pp)}</div><div class="small muted">pour tout passer P11</div></div>
      <div class="stat"><div class="label">🪙 Pièces nécessaires</div><div class="big-num" style="color:var(--accent)">${fmt(coins)}</div><div class="small muted">dont ${fmt(coinsPower)} pour les niveaux</div></div>
      <div class="stat"><div class="label">${IC.gadget} Gadgets manquants</div><div class="big-num">${fmt(gMiss)}</div><div class="small muted">${fmt(gMiss * PRICE.gadget)} pièces</div></div>
      <div class="stat"><div class="label">${IC.star} Pouvoirs stars manquants</div><div class="big-num">${fmt(spMiss)}</div><div class="small muted">${fmt(spMiss * PRICE.starPower)} pièces</div></div>
      <div class="stat"><div class="label">${IC.hyper} Hypercharges manquantes</div><div class="big-num">${fmt(hcMiss)}</div><div class="small muted">${fmt(hcMiss * PRICE.hyper)} pièces</div></div>
      <div class="stat"><div class="label">${IC.gear} Gears manquants</div><div class="big-num">${fmt(bs.reduce((s, b) => s + Math.max(0, (ref[b.id]?.gears?.length || 0) - (b.gears?.length || 0)), 0))}</div><div class="small muted">sur tes brawlers débloqués</div></div>
      <div class="stat"><div class="label">🔒 Brawlers à débloquer</div><div class="big-num">${fmt(missingBrawlers)}</div></div>
    </div>
    <p class="small muted" style="margin:10px 0 0">Estimation avec les prix de la boutique (gadget 1 000, pouvoir star 2 000, hypercharge 5 000 pièces). Les gears ne sont pas comptés dans les pièces.</p>`;
}

// ---------- Skins (chiffres saisis à la main : l'API ne les donne pas) ----------
const SKIN_CATS = [
  ["total", "Skins au total", "skin-hyper.png"],
  ["nonexcl", "Skins non exclusifs", ""],
  ["excl", "Skins exclusifs", ""],
  ["other", "Autres skins", "skin-other.png"],
  ["rare", "Skins rares", "skin-rare.png"],
  ["superrare", "Skins super rares", "skin-superrare.png"],
  ["epic", "Skins épiques", "skin-epic.png"],
  ["mythic", "Skins mythiques", "skin-mythic.png"],
  ["legendary", "Skins légendaires", "skin-legendary.png"],
  ["hyper", "Skins hypercharge", "skin-hyper.png"],
  ["propass", "Skins Pro Pass", "skin-propass.webp"],
  ["silver", "Skins True Silver", "skin-silver.png"],
  ["gold", "Skins True Gold", "skin-gold.png"],
];
const skinIc = (f) => (f ? `<img class="gi" src="img/ic/${f}" alt="">` : "");

async function renderSkins(p) {
  const el = document.getElementById("skins");
  if (!el) return;
  if (DEMO_MODE) { el.innerHTML = `<p class="muted">Indisponible en mode démo.</p>`; return; }
  let data = null;
  try { data = await api(`/api/skins/${cleanTag(p.tag)}`); } catch {}
  const show = () => {
    if (!data) {
      el.innerHTML = `<div class="card fav-empty">${skinIc("skin-hyper.png")}<span class="muted">L'API officielle ne donne pas les skins d'un joueur. Clique sur <strong>Remplir</strong> pour entrer tes chiffres (par exemple depuis le jeu ou Brawl Insights).</span>
        <button class="btn btn-ghost" id="skins-edit">Remplir</button></div>`;
    } else {
      const row = ([k, label, ic]) => {
        const v = data[k] || { have: 0, total: 0 };
        const r = v.total ? v.have / v.total : 0;
        return `<div class="skin-row">
          <span class="skin-label">${skinIc(ic)}${label}</span>
          <div class="bar-track"><span style="width:${r * 100}%"></span></div>
          <strong>${fmt(v.have)}<span class="muted small"> / ${fmt(v.total)}</span></strong>
        </div>`;
      };
      const [totalCat, ...rest] = SKIN_CATS;
      const tv = data.total || { have: 0, total: 0 };
      el.innerHTML = `
        <div class="skin-total">${skinIc(totalCat[2])}
          <div style="flex:1;min-width:0"><div class="label">${totalCat[1]}</div>
            <div class="bar-track" style="margin-top:6px"><span style="width:${tv.total ? (tv.have / tv.total) * 100 : 0}%"></span></div></div>
          <strong class="big-num">${fmt(tv.have)}<span class="muted small"> / ${fmt(tv.total)}</span></strong>
        </div>
        <div class="skin-cols">
          <div class="kv">${rest.slice(0, 6).map(row).join("")}</div>
          <div class="kv">${rest.slice(6, 12).map(row).join("")}</div>
        </div>
        <div class="toolbar" style="margin-top:10px;justify-content:space-between">
          <span class="small muted">Chiffres entrés à la main${data.updated ? ` · mis à jour ${ago(new Date(data.updated))}` : ""} (l'API ne donne pas les skins).</span>
          <button class="btn btn-ghost" id="skins-edit">✏️ Modifier</button>
        </div>`;
    }
    document.getElementById("skins-edit").onclick = edit;
  };
  const edit = () => {
    el.innerHTML = `<form class="card skin-form" id="skins-form">
      <div class="skin-form-grid">${SKIN_CATS.map(([k, label, ic]) => {
        const v = data?.[k] || { have: "", total: "" };
        return `<label class="skin-field">${skinIc(ic)}<span>${label}</span>
          <input class="input" type="number" min="0" name="${k}-have" value="${v.have}" placeholder="0" aria-label="${label} débloqués">
          <span class="muted">/</span>
          <input class="input" type="number" min="0" name="${k}-total" value="${v.total}" placeholder="0" aria-label="${label} au total"></label>`;
      }).join("")}</div>
      <div class="toolbar" style="justify-content:flex-end;margin-top:12px">
        <span class="small" id="skins-msg"></span>
        <button type="button" class="btn btn-ghost" id="skins-cancel">Annuler</button>
        <button class="btn">Enregistrer</button>
      </div></form>`;
    document.getElementById("skins-cancel").onclick = show;
    document.getElementById("skins-form").onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const body = Object.fromEntries(SKIN_CATS.map(([k]) => [k, { have: f.get(`${k}-have`), total: f.get(`${k}-total`) }]));
      const bad = SKIN_CATS.find(([k]) => +body[k].have > +body[k].total && +body[k].total > 0);
      if (bad) { document.getElementById("skins-msg").innerHTML = `<span class="wr-bad">« ${bad[1]} » : tu ne peux pas en avoir plus que le total.</span>`; return; }
      try {
        const r = await fetch(`/api/skins/${cleanTag(p.tag)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) throw new Error(`Erreur ${r.status}`);
        data = await r.json();
        show();
      } catch (err) { document.getElementById("skins-msg").innerHTML = `<span class="wr-bad">${esc(err.message)}</span>`; }
    };
  };
  show();
}

// ---------- Favoris ----------
async function getFavs() {
  if (DEMO_MODE) return [];
  try { return (await api("/api/favorites")).items || []; } catch { return []; }
}
async function toggleFav(tag) {
  const res = await fetch(`/api/favorites/${cleanTag(tag)}`, { method: "POST" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}
async function setupFavButton(p) {
  const btn = document.getElementById("favbtn");
  if (!btn) return;
  if (DEMO_MODE) { btn.hidden = true; return; }
  const paint = (on) => {
    btn.classList.toggle("on", on);
    btn.setAttribute("aria-pressed", on);
    btn.title = on ? "Retirer des favoris" : "Ajouter aux favoris";
    btn.querySelector("span").textContent = on ? "Enregistré" : "Favori";
  };
  paint((await getFavs()).some((f) => f.tag === p.tag));
  btn.onclick = async () => {
    btn.disabled = true;
    try { paint((await toggleFav(p.tag)).saved); } catch (e) { alertInline(btn, e.message); }
    btn.disabled = false;
  };
}
const alertInline = (el, msg) => { el.title = msg; el.classList.add("err"); setTimeout(() => el.classList.remove("err"), 2000); };

async function favoritesHtml() {
  const favs = (await getFavs()).filter((f) => cleanTag(f.tag) !== getMyTag());
  if (!favs.length) return `<div class="card fav-empty"><span style="font-size:1.6rem">⭐</span><span class="muted">Aucun favori pour l'instant. Ouvre le profil d'un joueur et clique sur <strong>Favori</strong> pour l'enregistrer ici.</span></div>`;
  return `<div class="fav-grid">${favs.map((f) => `
    <div class="fav-card">
      <a href="#/profil/${cleanTag(f.tag)}" class="fav-link">
        ${img(iconImg(f.icon || 28000000), "", "fav-avatar")}
        <div style="min-width:0"><div class="fav-name" style="color:${esc(nameColor(f))}">${esc(f.name)}</div>
          <div class="small muted">${esc(f.tag)} · <span class="trophy">${fmt(f.trophies)}</span></div></div>
      </a>
      <button class="fav-remove" data-tag="${esc(f.tag)}" title="Retirer des favoris" aria-label="Retirer ${esc(f.name)} des favoris">✕</button>
    </div>`).join("")}</div>`;
}
async function renderFavorites() {
  const el = document.getElementById("favs");
  if (!el) return;
  el.innerHTML = await favoritesHtml();
  el.querySelectorAll(".fav-remove").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await toggleFav(b.dataset.tag); renderFavorites(); } catch { b.disabled = false; }
  }));
}

// ---------- Page Brawlers ----------
const bpState = { q: "", sort: "tier" };
async function pageBrawlers() {
  app.innerHTML = `<h1>Brawlers</h1><p class="muted">Tous les brawlers sortis, leurs gadgets, pouvoirs stars et leur force dans la méta.</p><div id="bp">${loading("Chargement des brawlers et de la méta…")}</div>`;
  let meta = null;
  try { meta = await api("/api/meta"); } catch {}
  const tierOf = {}, statOf = {};
  if (meta) {
    for (const t of computeTiers(meta.brawlers)) for (const m of t.members) { tierOf[m.name] = t.tier; statOf[m.name] = m; }
  }
  const bestModes = (name) => !meta ? [] : Object.entries(meta.modes)
    .map(([mode, list]) => [mode, list.find((x) => x.name === name)]).filter(([, x]) => x && x.picks >= 5)
    .sort((a, b) => b[1].winRate - a[1].winRate).slice(0, 2);
  const TORDER = { S: 0, A: 1, B: 2, C: 3, D: 4, F: 5 };

  const render = () => {
    const q = bpState.q.toLowerCase();
    const sorters = {
      tier: (a, b) => (TORDER[tierOf[a.name]] ?? 9) - (TORDER[tierOf[b.name]] ?? 9) || (statOf[b.name]?.winRate || 0) - (statOf[a.name]?.winRate || 0),
      wr: (a, b) => (statOf[b.name]?.winRate || 0) - (statOf[a.name]?.winRate || 0),
      pick: (a, b) => (statOf[b.name]?.picks || 0) - (statOf[a.name]?.picks || 0),
      name: (a, b) => a.name.localeCompare(b.name),
      new: (a, b) => b.id - a.id,
    };
    const list = brawlerList.filter((b) => b.name.toLowerCase().includes(q)).sort(sorters[bpState.sort]);
    document.getElementById("bp-list").innerHTML = list.map((b) => {
      const t = tierOf[b.name], st = statOf[b.name];
      return `<details class="bp-card">
        <summary>
          ${img(brawlerImg(b.id), b.name)}
          <div class="bp-main"><div class="bp-name">${esc(cap(b.name))}</div>
            <div class="small muted">${st?.picks ? `${pct(st.winRate)} de victoires · ${pct(st.pickRate)} de popularité${st.lowData ? " · peu de données" : ""}` : "Pas joué par les meilleurs joueurs"}</div></div>
          ${t ? `<span class="bp-tier" style="background:var(--t-${t.toLowerCase()})">${t}</span>` : `<span class="bp-tier none">–</span>`}
        </summary>
        <div class="bp-body">
          <div><div class="label">${IC.gadget} Gadgets</div>${(b.gadgets || []).map((g) => `<div class="bp-item g">${esc(cap(g.name))}</div>`).join("") || '<div class="muted small">—</div>'}</div>
          <div><div class="label">${IC.star} Pouvoirs stars</div>${(b.starPowers || []).map((g) => `<div class="bp-item sp">${esc(cap(g.name))}</div>`).join("") || '<div class="muted small">—</div>'}</div>
          <div><div class="label">🗺 Meilleurs modes</div>${bestModes(b.name).map(([m, x]) => `<div class="bp-item">${esc(modeName(m))} <span class="muted small">${pct(x.winRate)}</span></div>`).join("") || '<div class="muted small">—</div>'}</div>
          <div style="grid-column:1/-1"><a class="chip" href="#/classements" data-rank-brawler="${b.id}">${IC.trophy} Voir le classement de ${esc(cap(b.name))} →</a></div>
        </div>
      </details>`;
    }).join("") || `<p class="muted">Aucun brawler.</p>`;
    document.querySelectorAll("[data-rank-brawler]").forEach((a) => (a.onclick = () => { rankState.type = "brawlers"; rankState.brawler = a.dataset.rankBrawler; }));
  };

  document.getElementById("bp").innerHTML = `
    <div class="toolbar">
      <input id="bp-q" class="input" placeholder="🔍 Chercher un brawler" value="${esc(bpState.q)}">
      <select id="bp-sort">
        ${[["tier", "Trier : tier méta"], ["wr", "Trier : taux de victoire"], ["pick", "Trier : popularité"], ["name", "Trier : nom"], ["new", "Trier : plus récents"]]
          .map(([k, l]) => `<option value="${k}" ${bpState.sort === k ? "selected" : ""}>${l}</option>`).join("")}
      </select>
      <span class="muted small">${brawlerList.length} brawlers</span>
    </div>
    <div class="bp-grid" id="bp-list"></div>`;
  document.getElementById("bp-q").oninput = (e) => { bpState.q = e.target.value; render(); };
  document.getElementById("bp-sort").onchange = (e) => { bpState.sort = e.target.value; render(); };
  render();
}
