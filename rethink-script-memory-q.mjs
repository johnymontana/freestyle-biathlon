// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
const at=p=>import('file:///path/to/checkout/'+p)
const { loadEngine, run, rows } = await at('scripts/relate/engine.mjs')
const C = await at('src/relate/statements/career.js')
const { randomFrom } = await at('src/botany.js')
const { cast } = await at('src/rivals/personas.js')
const { RelateDb, memory } = await loadEngine()
const mib=()=>memory.buffer.byteLength/1048576
const db=new RelateDb(); const T=(name,text)=>({name,text})
for (const m of C.migrations) for (const s of m) run(db,s)
const rnd=randomFrom(5), H=500, ids=cast.map(p=>p.id), all=['player',...ids]
run(db,C.saveRiders,{riders:all.map(id=>({id,name:id,kind:id==='player'?'player':'ai'}))})
run(db,T('i','CREATE INDEX trunk_run FOR (p:Trunk) ON (p.run)'))
// 16 trees on each of 14 courses
const trunks=[]; for(let r=1;r<=14;r++)for(let i=0;i<16;i++)trunks.push({key:r+':'+i,run:r,d:100+i*70})
run(db,T('t','UNWIND $t AS r CREATE (:Trunk {key:r.key,run:r.run,d:r.d})'),{t:trunks})
const L={beat:{},strikes:[],learned:[],falls:[]}
const m0=mib()
for(let n=1;n<=H;n++){ const run_=1+Math.floor(rnd()*14)
  const f=['player',...ids.map(i=>[rnd(),i]).sort((a,b)=>a[0]-b[0]).slice(0,5).map(x=>x[1])].map(i=>[rnd(),i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])
  run(db,C.recordPlacings,{n,run:run_,course:'c'+run_,at:n,seed:n,order:f.map((id,i)=>({id,pos:i+1,time:100+i,score:1}))})
  run(db,C.recordBeats,{n})
  f.forEach((w,i)=>f.slice(i+1).forEach(l=>{const k=w+'>'+l;L.beat[k]=(L.beat[k]??0)+1}))
  run(db,C.recordMoments,{n,moments:Array.from({length:30},(_,i)=>({kind:'overtake',t:i,d:i,by:f[i%6],passed:f[(i+1)%6],cause:null,other:null}))})
  for(let j=0;j<2;j++){const by=f[Math.floor(rnd()*6)],tr=run_+':'+Math.floor(rnd()*16),id=n+':'+j
    const who=f.filter(x=>x!=='player'&&(x===by||rnd()<.5)&&!L.learned.some(l=>l.r===x&&l.tr===tr))
    L.strikes.push({id,by,tr,n}); who.forEach(r=>L.learned.push({r,id,tr,how:r===by?'hit':'saw'}))
    run(db,T('s',`MATCH (p:Trunk) WHERE p.key=$tr MATCH (b:Rider) WHERE b.id=$by CREATE (s:Strike {id:$id,heat:$n})-[:STRUCK_AT]->(p),(s)-[:STRUCK_BY]->(b) WITH s UNWIND $who AS w MATCH (r:Rider) WHERE r.id=w CREATE (r)-[:LEARNED]->(s)`),{id,by,tr,n,who})
  }}
console.log('nodes', rows(db,C.sizes)[0],'MiB grown',(mib()-m0).toFixed(1),'learned',L.learned.length,'as JSON KiB',(JSON.stringify(L.learned.map(l=>({r:l.r,d:1159.623,x:-3.412,by:'x06',h:123,how:l.how,run:13}))).length/1024).toFixed(1))
const Q={
 'taught (whose crash taught whom)':[`MATCH (a:Rider)<-[:STRUCK_BY]-(s:Strike)<-[:LEARNED]-(b:Rider) WHERE a.id<>b.id RETURN a.id AS a,b.id AS b,count(s) AS n ORDER BY n DESC,a,b LIMIT 3`,
   ()=>{const S=new Map(L.strikes.map(s=>[s.id,s.by])),c={};for(const l of L.learned){const a=S.get(l.id);if(a!==l.r){const k=a+'|'+l.r;c[k]=(c[k]??0)+1}}
     return Object.entries(c).map(([k,n])=>({a:k.split('|')[0],b:k.split('|')[1],n})).sort((x,y)=>y.n-x.n||(x.a<y.a?-1:x.a>y.a?1:x.b<y.b?-1:1)).slice(0,3)}],
 'riders who learned from my crashes and beat me overall':[`MATCH (me:Rider {id:'player'})<-[:STRUCK_BY]-(s:Strike)<-[:LEARNED]-(r:Rider)-[w:BEAT]->(me) OPTIONAL MATCH (me)-[l:BEAT]->(r) WITH r,count(DISTINCT s) AS n,w.n AS w,coalesce(l.n,0) AS l WHERE w>l RETURN r.id AS r,n ORDER BY n DESC,r LIMIT 3`,
   ()=>{const S=new Set(L.strikes.filter(s=>s.by==='player').map(s=>s.id)),c={};for(const l of L.learned)if(S.has(l.id))c[l.r]=(c[l.r]??0)+1
     return Object.entries(c).filter(([r])=>(L.beat[r+'>player']??0)>(L.beat['player>'+r]??0)).map(([r,n])=>({r,n})).sort((x,y)=>y.n-x.n||(x.r<y.r?-1:1)).slice(0,3)}],
 'who beats my nemesis':[`MATCH (n:Rider)-[a:BEAT]->(:Rider {id:'player'}) WITH n,a.n AS k ORDER BY k DESC,n.id LIMIT 1 MATCH (x:Rider)-[b:BEAT]->(n) WHERE x.id<>'player' RETURN x.id AS x,b.n AS n ORDER BY n DESC,x LIMIT 3`,
   ()=>{const nem=Object.entries(L.beat).filter(([k])=>k.endsWith('>player')).map(([k,n])=>[k.split('>')[0],n]).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1))[0][0]
     return Object.entries(L.beat).filter(([k])=>k.endsWith('>'+nem)&&!k.startsWith('player>')).map(([k,n])=>({x:k.split('>')[0],n})).sort((a,b)=>b.n-a.n||(a.x<b.x?-1:1)).slice(0,3)}]}
const med=f=>{const t=[];for(let i=0;i<70;i++){const s=performance.now();f();if(i>9)t.push(performance.now()-s)}return t.sort((a,b)=>a-b)[30].toFixed(2)}
for(const [k,[text,js]] of Object.entries(Q)){const s=T('q',text),a=rows(db,s),b=js();console.log(k,'| same',JSON.stringify(a)===JSON.stringify(b),'| graph ms',med(()=>rows(db,s)),'list ms',med(js),'| js chars',js.toString().length,'cypher',text.length,JSON.stringify(a),JSON.stringify(b).slice(0,80))}
