// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
const R='/path/to/checkout/'
const {heatSetup,runHeat,linesFor,grid}=await import(R+'scripts/relate/heat-runner.mjs')
const {makeCourse}=await import(R+'src/geo.js').then(async m=>m.makeCourse?m:await import(R+'src/descents.js'))
const {descents}=await import(R+'src/descents.js')
const {difficultyCast}=await import(R+'src/rivals/director.js')
const {cast,lineup}=await import(R+'src/rivals/personas.js')
const N=+process.argv[2]||4, t0=process.cpuUsage()
const ids=['rising-wolf','iceberg-lake','mount-brown','garden-wall','josephine-bowl']
const mk=await import(R+'scripts/relate/heats.mjs').catch(()=>({}))
const byId=id=>descents.find(d=>d.id===id)
if(process.argv[3]==='names'){console.log(descents.map(d=>d.id).join(' '));process.exit()}
const same=(a,b)=>Math.abs(a.d-b.d)<3&&Math.abs(a.x-b.x)<2
for(const id of ids){
  const course=makeCourse(grid,id); const lines=linesFor(course)
  const trees=course.snow.trees.filter(t=>!t.line)
  const T={heats:0,strikes:0,repeat:0,thr:0,nearKnown:0,plan2:0,plan2real:0,traffic:0,treeFalls:0,pushed:0,sling:0,sling2:0,sling2n:0,draft:0,train3:0,def:0,ret:0,both:0,shoves:0,forkKnown:0,s1:[0,0,0],s2:[0,0,0]}
  const hit=new Map()
  for(let seed=1;seed<=N;seed++){
    const o={seed,riders:8,rules:'3',policy:'v3',difficulty:'normal'}
    const st=heatSetup(course,o)
    const track=new Map(), last=new Map()
    const near=new Map()
    const ep=new Set(), pend=[]
    const pos=(h,r)=>h.riders.filter(q=>q!==r&&q.race.d>r.race.d).length
    const {heat}=runHeat(course,st.make(),{seed,rules:'3',start:st.start,...st.options,each(h){
      for(const p of pend)if(!p.done&&h.clock-p.t>=5){p.done=1;const c=p.train?T.s2:T.s1;c[0]++;if(p.r.race.d>p.to.race.d)c[1]++;c[2]+=p.p-pos(h,p.r)}
      for(const r of h.riders){
        const a=r.race
        if(a.phase==='ski'&&!a.line){let l=track.get(r.id);l||track.set(r.id,l=[]);l.push([a.d,a.lateral,h.clock,h.riders.filter(q=>q!==r&&q.race.phase==='ski'&&!q.race.line&&Math.abs(q.race.d-a.d)<8).map(q=>q.race.lateral)])}
        const tac=r.tactic, was=last.get(r.id)
        if(tac!==was){last.set(r.id,tac)
          if(tac==='slingshot'||tac==='draft'){
            const f=h.riders.filter(q=>q.race.phase==='ski'&&!q.race.line&&!a.line&&q.race.d>a.d).map(q=>q.race).sort((x,y)=>x.d-y.d)
            const train=f[0]&&f[1]&&f[1].d-f[0].d<8&&Math.abs(f[1].lateral-f[0].lateral)<3
            if(tac==='draft'){T.draft++;if(train)T.train3++}
            else{T.sling++;if(f[0])pend.push({r,t:h.clock,to:h.riders.find(q=>q.race===f[0]),p:pos(h,r),train});if(train){T.sling2++; if(f[2]&&f[2].d-f[1].d<8)T.sling2n++}}
          }
        }
        // shove openings
        if(a.canShove&&!(a.shoveWait>0)&&a.phase==='ski')for(const q of h.riders){if(q===r)continue;const b=q.race
          if(b.phase!=='ski'||b.down||Math.abs(b.d-a.d)>=2||Math.abs(b.lateral-a.lateral)>1.2||!!a.line!==!!b.line)continue
          const sh=h.events.filter(e=>e.kind==='shove'&&e.rider===q.id)
          const me=sh.some(e=>(e.victim??e.other)===r.id)
          const mate=sh.some(e=>{const v=h.riders.find(z=>z.id===(e.victim??e.other));return v&&v!==r&&v.persona.crew===r.persona.crew})
          const k=seed+r.id+q.id+Math.floor(h.clock/5)
          if(me&&!ep.has('r'+k)){ep.add('r'+k);T.ret++}
          if(!me&&mate&&q.persona.crew!==r.persona.crew&&!ep.has('d'+k)){ep.add('d'+k);T.def++}
          if(me&&!ep.has('b'+k)&&h.riders.some(z=>z!==r&&z!==q&&Math.abs(z.race.d-a.d)<30&&sh.some(e=>(e.victim??e.other)===z.id))){ep.add('b'+k);T.both++}
        }
      }}})
    T.heats++
    const ev=heat.events
    T.shoves+=ev.filter(e=>e.kind==='shove').length
    const strikes=ev.filter(e=>e.kind==='tree'&&e.line===-1)
    for(const s of strikes){T.strikes++;const k=Math.round(s.d);const key=[...hit.keys()].find(z=>Math.abs(z-s.d)<3)??k;hit.set(key,(hit.get(key)||0)+1)}
    for(const f of ev.filter(e=>e.kind==='fall'&&e.cause==='tree'&&e.line===-1)){T.treeFalls++;if(ev.some(e=>e.kind==='shove'&&(e.victim??e.other)===f.rider&&f.t-e.t>=0&&f.t-e.t<3))T.pushed++}
    // threatened passages at a tree already struck
    for(const r of heat.riders){const l=track.get(r.id)
      const at=d=>{let b=null;for(const p of l)if(!b||Math.abs(p[0]-d)<Math.abs(b[0]-d))b=p;return b}
      const uniq=[];for(const s of strikes)if(!uniq.some(u=>same(u,{d:s.d,x:s.ax})))uniq.push({d:s.d,x:s.ax,t:s.t})
      for(const u of uniq){const p=at(u.d-3);if(!p||Math.abs(p[0]-u.d)>8||p[2]<=u.t+.3)continue
        if(Math.abs(p[1]-u.x)>=1.7)continue
        T.thr++
        const g=course.glades.find(g=>g.enter<u.d&&g.exit>u.d);if(g){const e=at(g.enter-20);if(e&&Math.abs(e[0]-g.enter+20)<8&&u.t<e[2])T.forkKnown++}
        const s60=at(u.d-60), x0=s60[1]
        const cost=a=>Math.abs(a)>9.3?99:Math.abs(a-x0)+.3*Math.abs(a-p[1])
        const side=cost(u.x-2.2)<=cost(u.x+2.2)?-1:1, aim=u.x+side*2.2
        const blocks=(list,A)=>list.some(k=>k!==u&&!same(k,u)&&((k.d<u.d&&k.d>u.d-60&&Math.abs(x0+(A-x0)*Math.min(1,(k.d-(u.d-60))/45)-k.x)<1.7)||(k.d>u.d&&k.d<u.d+60&&Math.abs(A+(at(k.d)[1]-A)*Math.min(1,(k.d-u.d)/45)-k.x)<1.7)))
        const known=uniq.filter(k=>k!==u&&k.t<s60[2])
        if(known.some(k=>Math.abs(k.d-u.d)<60))T.nearKnown++
        if(blocks(known,aim)&&cost(u.x-side*2.2)<99&&!blocks(known,u.x-side*2.2))T.plan2++
        if(blocks(trees.map(t=>({d:t.d,x:t.x})),aim))T.plan2real++
        const lo=Math.min(x0,aim)-1,hi=Math.max(x0,aim)+1
        if(at(u.d-20)[3].some(q=>q>lo&&q<hi))T.traffic++
      }}
  }
  console.log('\n'+id,JSON.stringify(T))
  console.log(' piste trees d@x:',trees.map(t=>t.d.toFixed(0)+'@'+t.x.toFixed(1)).join(' '))
  console.log(' struck:',JSON.stringify([...hit].sort((a,b)=>a[0]-b[0])))
  console.log(' forks:',course.glades.map(g=>`${g.type} ${g.enter.toFixed(0)}-${g.exit.toFixed(0)}`).join('; '))
  for(const [d] of [...hit].sort((a,b)=>b[1]-a[1]).slice(0,3)){const st=Math.round(d/10);console.log('  lines at',d,Object.entries(lines.lines).map(([k,l])=>k+' x='+l.x[st]+(l.glade?.[st]>=0?' fork'+l.glade[st]:'')).join(' | '))}
}
const c0=makeCourse(grid,'rising-wolf')
for(const df of ['easy','normal','hard',null]){const pool=df?difficultyCast(df,cast):cast
const A={ordered:0,crew:0,one:0,two:0,ownRival:0,mateRival:0,shared:0}
for(let s=1;s<=100;s++){const f=lineup(c0,8,s,pool)
  const pal=(a,b)=>a.crew===b.crew||a.allies.includes(b.id)||b.allies.includes(a.id)
  for(const a of f)for(const b of f){if(a===b)continue;A.ordered++
    if(a.crew===b.crew)A.crew++
    const o=pal(a,b);if(o)A.one++;else if(f.some(m=>m!==a&&m!==b&&pal(a,m)&&pal(m,b)))A.two++
    const e=a.rivals.includes(b.id);if(e)A.ownRival++;else if(!o&&f.some(m=>m!==a&&m!==b&&pal(a,m)&&m.rivals.includes(b.id)))A.mateRival++
    if(!o&&f.some(z=>z!==a&&z!==b&&a.rivals.includes(z.id)&&b.rivals.includes(z.id)))A.shared++}}
for(const k in A)A[k]/=100
console.log('field',df,JSON.stringify(A),'pool',pool.length)}
const u=process.cpuUsage(t0);console.log('cpu s',((u.user+u.system)/1e6).toFixed(1))
