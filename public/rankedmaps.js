// Onglet « Ranked Maps » : pour chaque map Ranked, qui prendre pour carry.
// Les chiffres viennent de ranked-maps.json (relevé de vraies parties Ranked, à refaire quand les maps changent).
const RM_MODES = ["bounty", "brawlBall", "gemGrab", "heist", "hotZone", "knockout"];
let rmData = null;

async function pageRankedMaps() {
  app.innerHTML = loading();
  const here = () => location.hash.startsWith("#/ranked-maps");
  try {
    if (!rmData) {
      const r = await fetch("ranked-maps.json");
      if (!r.ok) throw new Error("Ranked maps unavailable.");
      rmData = await r.json();
    }
  } catch (e) { if (here()) app.innerHTML = errorBox(e.message); return; }
  // Si le visiteur a choisi son compte, on ne propose que ses brawlers au niveau 11
  let me = null;
  const tag = getMyTag();
  if (tag) { try { me = await api(`/api/player/${tag}`); } catch {} }
  if (!here()) return;
  const p11 = me && new Set(me.brawlers.filter((b) => b.power >= 11).map((b) => b.id));

  const li = (b, cls) => `<li class="${cls}">${img(brawlerImg(b.id), b.name)}<span>${esc(cap(b.name))}</span><em>${(b.adj * 100).toFixed(0)}%</em></li>`;
  const card = (m) => {
    const list = m.b.filter((b) => !p11 || p11.has(b.id));
    const good = list.filter((b) => b.adj >= 0.5), top = good[0];
    // Bans : les plus dangereux en face = forts ET souvent joués (tous les brawlers, pas seulement les tiens).
    // Un ban retire le brawler aux deux équipes : on ne conseille donc ni de bannir ton choix, ni de prendre un banni.
    const bans = m.b.filter((b) => b !== top && b.adj >= 0.505)
      .map((b) => ({ b, threat: (b.n / m.games) * (b.adj - 0.5) })).sort((a, b) => b.threat - a.threat).slice(0, 3).map((x) => x.b);
    const alt = good.filter((b) => b !== top && !bans.includes(b)).slice(0, 2);
    const bad = list.filter((b) => b.adj < 0.485).sort((a, b) => a.adj - b.adj).slice(0, 2);
    return `<article class="card rm-card">
      <img class="rm-map" src="${CDN}/maps/regular/${m.id}.png" alt="${esc(m.name)} map" loading="lazy">
      <div class="rm-info"><h3>${esc(m.name)}</h3>
        ${bans.length ? `<div class="small muted">Ban</div><div class="rm-bans">${bans.map((b) => `<div title="~${(b.adj * 100).toFixed(0)}% wins, in ${(b.n / m.games * 100).toFixed(0)}% of games">${img(brawlerImg(b.id), b.name)}<span>${esc(cap(b.name))}</span></div>`).join("")}</div>` : ""}
        ${top ? `<div class="rm-top">${img(brawlerImg(top.id), top.name)}<div><span class="small muted">Pick</span><strong>${esc(cap(top.name))}</strong>
          <span class="small muted">~${(top.adj * 100).toFixed(0)}% wins · ${fmt(top.mn)} games in ${esc(modeName(m.mode))}</span></div></div>` : `<p class="muted small">None of your Power 11 brawlers stands out here.</p>`}
        ${alt.length ? `<div class="small muted">If taken</div><ul>${alt.map((b) => li(b, "ok")).join("")}</ul>` : ""}
        ${bad.length ? `<div class="small muted">Avoid</div><ul>${bad.map((b) => li(b, "ko")).join("")}</ul>` : ""}
      </div></article>`;
  };
  const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  app.innerHTML = `<h1>Ranked Maps</h1>
    <p class="muted">Who to pick to carry on each Ranked map, from ${fmt(rmData.games)} Ranked games where all 6 players were Legendary II or higher, played ${day(rmData.from)} to ${day(rmData.to)}.
      ${me ? `Only brawlers <strong>${esc(me.name)}</strong> has at Power 11.` : "Bookmark your profile to only see brawlers you have at Power 11."}</p>
    <div class="rm-nav">${RM_MODES.map((k) => `<button type="button" data-rm="${k}">${esc(modeName(k))}</button>`).join("")}</div>
    ${RM_MODES.map((k) => `<section id="rm-${k}"><h2>${esc(modeName(k))}</h2><div class="rm-grid">${rmData.maps.filter((m) => m.mode === k).map(card).join("")}</div></section>`).join("")}
    <p class="small muted">Win rates are estimates: mostly how the brawler does in that mode, slightly adjusted for the map, because single-map numbers are too noisy to trust. Differences of 1-2% mean little. Bans are the brawlers that win the most and are played the most on the map (the API does not say who gets banned). Picks favor win rate first, then kills and Star Player awards, so a backup can show a slightly higher win rate. Always adapt to the enemy draft.</p>`;
  app.querySelectorAll("[data-rm]").forEach((b) => b.addEventListener("click", () => document.getElementById("rm-" + b.dataset.rm).scrollIntoView({ behavior: "smooth" })));
}
