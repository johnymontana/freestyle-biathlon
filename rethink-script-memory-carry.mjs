// Scratch script of one of the five rethink reports (issue #430). Unreviewed. Set the path to a checkout of #432 with its node_modules.
const at=p=>import('file:///path/to/checkout/'+p)
const { pickField, advancing, stageBand } = await at('src/circuit.js')
const { randomFrom } = await at('src/botany.js')
const { cast } = await at('src/rivals/personas.js')
console.log('cast',cast.length)
for (const d of ['easy','normal','hard']) { const b=stageBand(d,0); console.log(d,b, cast.filter(p=>p.skill>=b.range[0]&&p.skill<=b.range[1]).length) }
// Player always goes through first try; other places random. Who races heat 2 and 3 having raced earlier ones?
for (const difficulty of ['normal','hard']) for (const size of [4,6,8]) {
  const N=4000; let r=[0,0,0], heats=[0,0,0], n=0, both=0
  for (let s=1;s<=N;s++){ const rnd=randomFrom(s*7919)
    const seen=new Map(); let keep=[],out=[]
    for (let stage=0;stage<3;stage++){
      const f=pickField({rivals:size-1,difficulty,seed:(s*31+stage*977)>>>0,stage,keep,avoid:out}).map(p=>p.id)
      if(stage===0)n+=f.length
      for(const id of f){ if(seen.get(id))r[stage]++; heats[stage]+=seen.get(id)??0; if(stage===2&&seen.get(id)===2)both++ }
      for(const id of f)seen.set(id,(seen.get(id)??0)+1)
      const order=f.map(id=>[rnd(),id]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])
      keep=order.slice(0,advancing(f.length+1)-1); out=[...new Set([...out,...f.filter(i=>!keep.includes(i))])]
    }}
  console.log(difficulty,'size',size,'rivals',(n/N).toFixed(2),'with memory semi',(r[1]/N).toFixed(2),'final',(r[2]/N).toFixed(2),'both earlier heats in final',(both/N).toFixed(2))
}
