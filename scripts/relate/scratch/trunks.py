# SCRATCH: python3 -I trunks.py OUT   tree falls by trunk and by what held the rider there
import json,sys,os,collections
O=sys.argv[1]
def med(x): x=sorted(x); return x[len(x)//2] if x else 0
FORK={'rising-wolf':[(182,461,-1),(802,1067,1),(1393,1646,-1)],'garden-wall':[(224,565,-1),(1058,1495,1),(1973,2301,-1)]}
for c in FORK:
  for ru in '32':
    for a in ['control','noroutes','public','full','oracle','none','notrials','noroutes-notrials','full-centre','noroutes-centre']:
      p=f'{O}/{a}.{c}.{ru}.jsonl'
      if not os.path.exists(p): continue
      H=[json.loads(l) for l in open(p)]; H=[h for h in H if h['seed']<=30]
      why=collections.Counter(); tr=collections.defaultdict(collections.Counter); n=0
      for h in H:
        for f in h['falls']:
          if f['cause']!='tree' or not f['tree']: continue
          n+=1; d,x=f['tree']['d'],f['tree']['x']
          w=None
          for en,ex,s in FORK[c]:
            if en<d<ex and abs(f['o0'])>8: w='own line is down a fork it did not take'
            elif 0<en-d<40 and x*s>4: w='on the approach to a fork it takes'
            elif 0<d-ex<60: w='within 60 m after a fork rejoins'
          if not w: w='airborne in the last 2 s' if f['air'] else 'gate within 30 m' if f['gate'] else 'map intent held' if 'map' in f['its'] else 'other tactic with its own aim' if f['tac1'] in ('draft','slingshot','undercut','block','recover') else 'riding its line'
          why[w]+=1; tr[f'{d:.0f}/{x:+.1f}'][w]+=1
      if n: print(f'{c} {ru} {a}: {len(H)} heats, {n/len(H):.2f} tree falls a heat: '+'; '.join(f'{k} {v/len(H):.2f}' for k,v in why.most_common()))
