// KD6-Brawl — rareté des brawlers + graphiques « Par rareté » et « Par niveau de puissance »
// Raretés récupérées depuis BrawlAPI (api.brawlapi.com) le 19/11/2026. L'API officielle ne les donne pas.
// Format : (id - 16000000) + code. C = route des trophées, R = rare, S = super rare, E = épique,
// M = mythique, L = légendaire, U = ultra légendaire. Ajoute ici les nouveaux brawlers quand ils sortent.
const RARITY_DATA = "0C,1R,2R,3R,4S,5L,6R,7S,8R,9S,10R,11M,12L,13R,14E,15E,16E,17M,18S,19S,20E,21M,22S,23L,24R,25S,26E,27S,28L,29E,30E,31M,32M,34S,35E,36E,37M,38L,39E,40L,41M,42M,43E,44M,45E,46E,47M,48E,49M,50E,51E,52L,53E,54M,56M,57M,58E,59M,60E,61S,62M,63L,64M,65E,66M,67M,68E,69E,70L,71M,72E,73M,74M,75M,76L,77E,78M,79E,80L,81M,82E,83M,84M,85L,86E,87M,88L,89E,90M,91M,92M,93M,94U,95M,96E,97M,98M,99L,100M,101M,102U,103M,104M,105M,106E,107L,108M,109M,110M,111L";
const RARITY_OF = Object.fromEntries(RARITY_DATA.split(",").map((s) => { const m = s.match(/^(\d+)([A-Z])$/); return [16000000 + +m[1], m[2]]; }));
const RARITIES = [
  ["C", "Route des trophées", "#b9eaff"],
  ["R", "Rare", "#68fd58"],
  ["S", "Super rare", "#5ab3ff"],
  ["E", "Épique", "#d850ff"],
  ["M", "Mythique", "#fe5e72"],
  ["L", "Légendaire", "#fff11e"],
  ["U", "Ultra légendaire", "#ff9a3c"],
];

function rarityHtml(p) {
  const owned = new Set((p.brawlers || []).map((b) => b.id));
  const rows = RARITIES.map(([code, label, color]) => {
    const all = brawlerList.filter((b) => RARITY_OF[b.id] === code);
    const have = all.filter((b) => owned.has(b.id)).length;
    return { label, color, have, total: all.length };
  }).filter((r) => r.total);
  const unknown = brawlerList.filter((b) => !RARITY_OF[b.id]);
  return `<div class="rar">${rows.map((r) => `
    <div class="rar-row">
      <span style="color:${r.color}">${r.label}</span>
      <div class="rar-track"><span style="width:${(r.have / r.total) * 100}%;background:${r.color}"></span></div>
      <strong style="color:${r.color}">${r.have}/${r.total}</strong>
    </div>`).join("")}
    ${unknown.length ? `<div class="small muted" style="margin-top:6px">Rareté pas encore connue : ${unknown.map((b) => esc(cap(b.name))).join(", ")}</div>` : ""}
  </div>`;
}

function powerHtml(p) {
  const bs = p.brawlers || [];
  const counts = Array.from({ length: 11 }, (_, i) => bs.filter((b) => b.power === i + 1).length);
  const max = Math.max(1, ...counts);
  const col = (lvl) => (lvl === 11 ? "#b388f5" : lvl >= 9 ? "#6aa8ff" : lvl >= 7 ? "#7ed98a" : "#9aa0ab");
  const avg = bs.length ? bs.reduce((s, b) => s + b.power, 0) / bs.length : 0;
  return `
    <div class="pw-chart" role="img" aria-label="Nombre de brawlers par niveau de puissance">
      ${counts.map((n, i) => `
        <div class="pw-col" title="Puissance ${i + 1} : ${n} brawler${n > 1 ? "s" : ""}">
          <span class="pw-val" style="color:${n ? col(i + 1) : "var(--muted)"}">${n || ""}</span>
          <div class="pw-bar" style="height:${(n / max) * 100}%;background:${col(i + 1)}"></div>
          <span class="pw-lvl">${i + 1}</span>
        </div>`).join("")}
    </div>
    <div class="pw-foot">
      <span>${IC.power} Moyenne : <strong>${avg.toFixed(1)}</strong></span>
      <span>${IC.power11} Maxés : <strong style="color:#b388f5">${counts[10]}</strong></span>
    </div>`;
}
