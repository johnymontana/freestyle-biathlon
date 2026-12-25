// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
import { performance } from 'node:perf_hooks'
import { isDeepStrictEqual } from 'node:util'
const w='/path/to/checkout/'
const {heatSetup,runHeat}=await import(w+'scripts/relate/heat-runner.mjs')
const {courseWorld,mindEngine,runMindHeat}=await import(w+'scripts/relate/minds-runner.mjs')
const {comparisonArms}=await import(w+'scripts/relate/comparison-plan.mjs')
const {trunkMemory}=await import(w+'scripts/relate/stand-in.mjs')
const {makeCourse}=await import(w+'src/geo.js');const {courseLattice}=await import(w+'src/relate/lattice.js');const {grid}=await import(w+'tests/grid.js')
const arm=comparisonArms({learning:'off',map:'on',mind:'built'}).mind
const engine=await mindEngine({worker:true})
const story=h=>({events:h.events,finish:h.standings().map(r=>[r.id,r.finishedAt,r.race.score])})
const falls=h=>h.events.filter(e=>e.kind==='fall').length
const strip=h=>h.intents.map(e=>e.holds?{...e,holds:e.holds.map(x=>({...x,cause:Object.fromEntries(Object.entries(x.cause).filter(([k])=>k!=='heat'&&k!=='trunk'))}))}:e)
for(const [id,seeds] of [['rising-wolf',[11,12,13,14,15,16]],['iceberg-lake',[11,12]]]){
 const course=makeCourse(grid,id),lattice=courseLattice(course),world=await courseWorld(engine,course)
 for(const seed of seeds)for(const rules of ['2','3']){ if(id!=='rising-wolf'&&rules==='2')continue
  const st=p=>({seed,riders:8,rules,difficulty:'normal',policy:p}); const out={}
  for(const kind of ['graph','list']){const s=heatSetup(course,st('mind')),e=s.make();const t=performance.now()
   const {heat}=await runMindHeat(course,e,{seed,rules,fps:'30',start:s.start,engine,world,lattice,lines:s.lines,brains:e.brains,...s.options,...arm,...(kind==='list'&&{trunks:h=>trunkMemory(h,{knows:'saw',teach:'strikes'})})});out[kind]=heat;out[kind+'ms']=performance.now()-t}
  const c=heatSetup(course,st(rules==='3'?'v3':'v2'));const t=performance.now();const {heat:ctl}=runHeat(course,c.make(),{seed,rules,start:c.start,...c.options});const cms=performance.now()-t
  console.log(id,seed,'rules',rules,'equal story',isDeepStrictEqual(story(out.graph),story(out.list)),'intents',isDeepStrictEqual(strip(out.graph),strip(out.list)),'holds',out.graph.intents.reduce((n,e)=>n+(e.holds?.length??0),0),'falls graph/list/control',falls(out.graph),falls(out.list),falls(ctl),'ms',Math.round(out.graphms),Math.round(out.listms),Math.round(cms))}}
process.exit(0)
