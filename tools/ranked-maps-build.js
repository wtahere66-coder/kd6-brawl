// Calcule public/ranked-maps.json à partir des parties récoltées : node ranked-maps-build.js hi.json sortie.json
// Dosage 150 / 800 / 1600 choisi par validation croisée (28/12/2026) : map par map, les % bruts sont presque du hasard,
// donc l'estimation s'appuie surtout sur le brawler dans le mode, avec un petit ajustement par map.
const fs=require("fs");const G=JSON.parse(fs.readFileSync(process.argv[2])).games.filter(x=>x.battleTime>="20261215");
const g=(o,k)=>o[k]??={n:0,w:0,k:0,d:0,s:0};const A={},MO={},MP={},ids={},tot={},bid={};let lo="9",hi="0",N=0;
for(const x of G){const b=x.battle,i=b.teams.findIndex(t=>t.some(p=>p.tag===x._o));if(i<0||!["victory","defeat"].includes(b.result))continue;N++;
 const d=x.battleTime.slice(0,8);if(d<lo)lo=d;if(d>hi)hi=d;const win=b.result==="victory"?i:1-i,mp=x.event.map;ids[mp]=[x.event.id,x.event.mode];tot[mp]=(tot[mp]||0)+1;
 b.teams.forEach((t,j)=>t.forEach(p=>{const n=p.brawler.name;bid[n]=p.brawler.id;for(const s of [g(A,n),g(MO[x.event.mode]??={},n),g(MP[mp]??={},n)]){s.n++;s.w+=j===win;s.k+=p.stats?.kills||0;s.d+=p.stats?.deaths||0;s.s+=b.starPlayer?.tag===p.tag}}))}
const maps=Object.keys(ids).sort((a,b)=>ids[a][1].localeCompare(ids[b][1])||a.localeCompare(b)).map(mp=>{const mode=ids[mp][1];
 return{id:ids[mp][0],name:mp,mode,games:tot[mp],b:Object.entries(MP[mp]).filter(([n,s])=>s.n>=20&&MO[mode][n].n>=200).map(([n,s])=>{const a=A[n],m=MO[mode][n],pa=(a.w+75)/(a.n+150),pm=(m.w+800*pa)/(m.n+800),sc=(s.w+1600*pm)/(s.n+1600),kd=m.k/Math.max(1,m.d);
 return{id:bid[n],name:n,n:s.n,mn:m.n,adj:+sc.toFixed(3),carry:+(sc+.15*(m.s/m.n-.1)+(mode==="heist"?0:.02*Math.max(-.5,Math.min(.5,kd-1)))).toFixed(4)}}).sort((a,b)=>b.carry-a.carry||b.n-a.n)}});
const iso=d=>d.replace(/(....)(..)(..)/,"$1-$2-$3");fs.writeFileSync(process.argv[3],JSON.stringify({from:iso(lo),to:iso(hi),games:N,maps}));
console.log(N,lo,hi,maps.length,"maps, min parties",Math.min(...maps.map(m=>m.games)),"min brawlers",Math.min(...maps.map(m=>m.b.length)));
