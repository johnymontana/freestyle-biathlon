// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
import { registerHooks } from 'node:module'
import { writeFileSync } from 'node:fs'
const R='/path/to/checkout/'
registerHooks({ load(url, ctx, next){ const o=next(url,ctx)
  if(!url.endsWith('/src/rivals/holds.js')) return o
  const src=String(o.source).replace('export function heldSteer(','function heldSteer0(')+`
export function heldSteer(race, own, holds, f){ const r=heldSteer0(race,own,holds,f); if(r!==null) globalThis.__steer?.(race,own,r,holds); return r }`
  return {...o, source:src} } })
const imp=(p)=>import(R+p)
const { heatSetup } = await imp('scripts/relate/heat-runner.mjs')
const { courseWorld, mindEngine, runMindHeat } = await imp('scripts/relate/minds-runner.mjs')
const { makeCourse } = await imp('src/geo.js')
const { grid } = await imp('tests/grid.js')
const { learnedStrikes } = await imp('src/relate/statements/measures.js')
const { courseLattice } = await imp('src/relate/lattice.js')
const engine = await mindEngine({ worker:true })
const out=[]
for (const [cid, seeds] of [['rising-wolf',[1,2,3,4,5,6]],['garden-wall',[1,2]]]) {
  const course=makeCourse(grid,cid), world=await courseWorld(engine,course), lattice=courseLattice(course)
  for (const seed of seeds) {
    const t0=performance.now()
    const setup=heatSetup(course,{seed,riders:8,rules:'3',difficulty:'normal',policy:'mind'})
    const entries=setup.make(); let heat; const steers=[], arr={}, known={}
    globalThis.__steer=(race,own,r,holds)=>{ const id=heat.riders.find(x=>x.race===race).id
      const h=holds.filter(h=>h.kind==='avoid'&&h.d>race.d-5).sort((a,b)=>a.d-b.d)[0]; if(!h) return
      let s=steers.find(s=>s.id===id&&s.d===h.d); if(!s) steers.push(s={id,d:h.d,x:h.x,t:heat.clock,at:race.d,max:0,ticks:0})
      s.ticks++; s.max=Math.max(s.max,Math.abs(r-own)) }
    const res=await runMindHeat(course,entries,{seed,rules:'3',start:setup.start,engine,world,lattice,lines:setup.lines,brains:entries.brains,fps:'30',
      onOpen:(f,h)=>{heat=h}, each:(h)=>{ for(const r of h.riders) (arr[r.id]??=[]).push([h.clock,r.race.d,r.race.lateral,!!r.race.line]) },
      onDone:async(f,h)=>{ for(const {id,mind} of f.minds()) known[id]=await engine.call(mind.handle,learnedStrikes) }, ...setup.options })
    const slim={}; for(const id in arr) slim[id]=arr[id].filter((_,i)=>i%6===0)
    out.push({cid,seed,riders:heat.riders.map(r=>({id:r.id,name:r.name})),events:heat.events.map(e=>({...e})),intents:heat.intents,splits:heat.splits,steers,known,arr:slim})
    console.log(cid,seed,((performance.now()-t0)/1000).toFixed(1)+'s', 'events',heat.events.length,'intents',heat.intents.length,'holds',heat.intents.flatMap(i=>i.holds??[]).length,'steers',steers.length)
    writeFileSync(process.argv[2]+'/heats.json',JSON.stringify(out))
  }
}
process.exit(0)
