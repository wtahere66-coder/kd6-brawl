const fs=require("fs");const S="hi.json";const rd=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):null;
const st=rd(S)||{seen:[],games:[]};const seen=new Set(st.seen);const M=new Map();const pr=new Map();
const key=x=>x.battleTime+x.battle.teams.flat().map(p=>p.tag).sort().join();
function add(x){const b=x.battle;if(b.type!=="soloRanked"||!b.teams)return;const ps=b.teams.flat();if(ps.length!==6||ps.some(p=>!p.brawler))return;
 for(const p of ps){const o=pr.get(p.tag);if(p.brawler.trophies>=17&&(!o||o[1]<x.battleTime))pr.set(p.tag,[p.brawler.trophies,x.battleTime])}
 if(Math.min(...ps.map(p=>p.brawler.trophies))>=17&&!M.has(key(x)))M.set(key(x),x)}
for(const f of ["rg.json","rg2.json"])for(const x of rd(f)||[])add(x);st.games.forEach(add);if(!pr.size)pr.set("#2Y2L0UC0LL",[17,"20260101"]);const start=M.size;
// les tags vus comme joueurs de haut rang, sans avoir encore été lus
const next=()=>{let best=null,bs=null;for(const [t,v] of pr){if(seen.has(t))continue;const s=v[0]*1e3+ +v[1].slice(6,8);if(bs===null||s>bs){bs=s;best=t}}if(best)seen.add(best);return best};
let n=0,err=0;const t0=Date.now();
(async()=>{await Promise.all([1,2,3,4].map(async()=>{while(Date.now()-t0<58e3&&err<15){const t=next();if(!t)return;n++;
 try{const r=await fetch("https://kd6-brawl.onrender.com/api/player/"+t.slice(1)+"/battlelog",{signal:AbortSignal.timeout(20000)});if(!r.ok){err++;continue}
 for(const x of (await r.json()).items||[]){x._o=t;add(x)}}catch{err++}await new Promise(r=>setTimeout(r,120))}}));
fs.writeFileSync(S,JSON.stringify({seen:[...seen],games:[...M.values()]}));
const m={};let old=0;for(const x of M.values()){m[x.event.map]=(m[x.event.map]||0)+1;if(x.battleTime<"20261215")old++}
console.log("lus",n,"err",err,"parties",start,"->",M.size,"avant 15/12:",old,"reste",[...pr.keys()].filter(t=>!seen.has(t)).length,"min/map",Math.min(...Object.values(m)),Object.keys(m).length)})();
