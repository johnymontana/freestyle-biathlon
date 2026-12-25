// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
import { readFileSync } from 'node:fs'
const R='/path/to/checkout/'; const imp=(p)=>import(R+p)
const { loadEngine } = await imp('scripts/relate/engine.mjs')
const { captureSteps } = await imp('scripts/relate/explore-capture.js')
const { becauseOf } = await imp('src/relate/statements/capture.js')
const E=await loadEngine(); const heats=JSON.parse(readFileSync(process.argv[2]+'/heats.json'))
const same=(a,b)=>Math.abs(a.d-b.d)<3&&Math.abs(a.x-b.x)<2
const tot={}; const add=(k,n=1)=>tot[k]=(tot[k]??0)+n
const bench=(f,n=30)=>{f();const a=[];for(let i=0;i<n;i++){const t=performance.now();f();a.push(performance.now()-t)}a.sort((x,y)=>x-y);return a[n>>1]}
const times={}
for(const h of heats){
  const strikes=h.events.filter(e=>e.kind==='tree'&&e.line===-1).map(e=>({seq:e.seq,rider:e.rider,t:e.t,d:e.d,x:e.ax}))
  const trunks=[]; for(const s of strikes){const p=trunks.find(p=>same(p,s)); p?p.s.push(s):trunks.push({d:s.d,x:s.x,s:[s]})}
  add('strikes',strikes.length);add('trunks',trunks.length)
  for(const it of h.intents)for(const o of it.holds??[]){ if(o.kind!=='avoid')continue; add('holds');add('how '+o.cause.how)
    const s=strikes.find(s=>s.seq===o.cause.seq); const ok=s&&s.t<=it.t&&s.rider===o.cause.rider&&same(s,o); add(ok?'hold confirmed':'hold NOT confirmed')
    // others at same trunk struck later?
    // could the rider see it by tape: distance
    const pos=h.arr[it.rider].findLast(a=>a[0]<=s.t); add('dist<=80 at strike', pos && Math.abs(pos[1]-s.d)<=80?1:0) }
  for(const s of h.steers){add('steered');if(s.max>0.2&&s.ticks>=6)add('steered visibly (>0.2, 0.1s)')}
  for(const p of trunks)for(const r of h.riders){ const first=p.s[0]; if(r.id===first.rider)continue
    const a=h.arr[r.id].find(a=>a[1]>=p.d); if(!a||a[0]<=first.t||a[3])continue
    add('passages'); const kn=h.known[r.id].find(k=>same(k,p)&&k.t<a[0]); const hit=p.s.some(s=>s.rider===r.id&&s.t>first.t); const st=h.steers.some(s=>s.id===r.id&&Math.abs(s.d-p.d)<3)
    add('pass '+(kn?'knew':'unaware')+(st?' steered':'')+(hit?' HIT':' clear')) ; if(!kn&&!hit&&Math.abs(a[2]-p.x)<4)add('unaware, clear, within 4 m') }
  // composed graph
  const db=new E.RelateDb(); const run=(t,p)=>{const e=JSON.parse(db.execute(t,p?JSON.stringify(p):null)); if(e.error)throw new Error(e.error+'\n'+t);return e}
  const q=(t,p)=>{const e=run(t,p);const c=e.columns; return e.rows.map?.(r=>Array.isArray(r)?Object.fromEntries(c.map((k,i)=>[k,r[i]])):r)}
  let t0=performance.now()
  for(const [s,p] of captureSteps({riders:h.riders,events:h.events,intents:h.intents,splits:h.splits})) run(s.text,p)
  add('load ms',performance.now()-t0); t0=performance.now()
  // composition: trunks, LEARNED, SHOVED
  run('UNWIND $t AS p CREATE (k:Trunk {d:p.d,x:p.x}) WITH k,p UNWIND p.s AS q MATCH (e:Event) WHERE e.seq=q CREATE (e)-[:AT]->(k)',{t:trunks.map(p=>({d:p.d,x:p.x,s:p.s.map(s=>s.seq)}))})
  const L=Object.entries(h.known).flatMap(([id,ks])=>ks.map(k=>({id,seq:k.seq,how:k.how,t:k.t})))
  run('UNWIND $l AS l MATCH (r:Rider) WHERE r.id=l.id MATCH (e:Event) WHERE e.seq=l.seq CREATE (r)-[:LEARNED {how:l.how,t:l.t}]->(e)',{l:L})
  const V=h.events.filter(e=>e.kind==='shove'&&e.victim).map(e=>({seq:e.seq,v:e.victim}))
  run('UNWIND $l AS l MATCH (r:Rider) WHERE r.id=l.v MATCH (e:Event) WHERE e.seq=l.seq CREATE (e)-[:ON]->(r)',{l:V})
  add('compose ms',performance.now()-t0); add('learned rows',L.length)
  const Q={
   because:[becauseOf.text,()=>h.intents.flatMap(i=>(i.holds??[]).filter(o=>o.kind==='avoid'&&!o.drop&&o.cause.seq!=null).map(o=>o.cause.seq+i.rider))],
   whoKnew:['MATCH (r:Rider) OPTIONAL MATCH (r)-[k:LEARNED]->(e:Event)-[:AT]->(p:Trunk) WHERE p.d=$d WITH r,min(k.t) AS t RETURN r.id AS id,t ORDER BY id',
     ()=>h.riders.map(r=>({id:r.id,t:Math.min(...h.known[r.id].filter(k=>same(k,trunks[0])).map(k=>k.t))}))],
   shoveBack:['MATCH (a:Rider)<-[:BY]-(x:Event)-[:ON]->(b:Rider)<-[:BY]-(y:Event)-[:ON]->(a) WHERE y.t>x.t RETURN a.id AS a,b.id AS b,count(DISTINCT y) AS n ORDER BY a,b',
     ()=>{const s=h.events.filter(e=>e.kind==='shove'&&e.victim),m={};for(const y of s)if(s.some(x=>x.rider===y.victim&&x.victim===y.rider&&x.t<y.t))m[y.victim+'>'+y.rider]=(m[y.victim+'>'+y.rider]??0)+1;return Object.entries(m)}],
   shoveCycle:['MATCH (a:Rider)<-[:BY]-(x:Event)-[:ON]->(b:Rider)<-[:BY]-(y:Event)-[:ON]->(c:Rider)<-[:BY]-(z:Event)-[:ON]->(a) WHERE a.id<b.id AND a.id<c.id AND b<>c AND x.t<y.t AND y.t<z.t AND z.t-x.t<20 RETURN DISTINCT a.id AS a,b.id AS b,c.id AS c ORDER BY a,b,c',
     ()=>{const s=h.events.filter(e=>e.kind==='shove'&&e.victim),o=new Set();for(const x of s)for(const y of s)if(y.rider===x.victim&&y.t>x.t)for(const z of s)if(z.rider===y.victim&&z.victim===x.rider&&z.t>y.t&&z.t-x.t<20&&x.rider<x.victim&&x.rider<y.victim&&x.victim!==y.victim)o.add(x.rider+y.rider+z.rider);return [...o]}],
   unawareHit:['MATCH (r:Rider)<-[:BY]-(e:Event)-[:AT]->(p:Trunk)<-[:AT]-(o:Event) WHERE o.t<e.t AND NOT EXISTS { MATCH (r)-[k:LEARNED]->(:Event)-[:AT]->(p) WHERE k.t<e.t } RETURN DISTINCT e.seq AS seq,r.id AS id,p.d AS d ORDER BY seq',
     ()=>trunks.flatMap(p=>p.s.slice(1).filter(s=>!h.known[s.rider].some(k=>same(k,p)&&k.t<s.t)))],
  }
  for(const [n,[text,js]] of Object.entries(Q)){ const g=q(text,{d:trunks[0]?.d??0}),j=js(); add(n+' rows graph',g.length);add(n+' rows js',j.length)
    ;(times[n]??=[]).push([bench(()=>q(text,{d:trunks[0]?.d??0})),bench(js)]) }
  db.free()
}
console.log(tot); for(const n in times){const m=(i)=>times[n].map(a=>a[i]).sort((a,b)=>a-b)[times[n].length>>1]; console.log(n,'graph ms',m(0).toFixed(2),'js ms',m(1).toFixed(3))}
console.log(heats.filter(h=>h.seed===4&&h.cid==='rising-wolf').map(h=>h.steers))
