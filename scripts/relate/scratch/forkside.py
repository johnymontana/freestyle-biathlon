# SCRATCH: python3 -I forkside.py OUT   time by whether the rider took the shortcut, and what intents refused it
import json,sys,os,collections
O=sys.argv[1]
for c in ['rising-wolf','numa-woods','garden-wall','logan-pass','lake-mcdonald']:
  for ru in '32':
    for a in ['control','none','public','noroutes','full','oracle','true','notrials']:
      p=f'{O}/{a}.{c}.{ru}.jsonl'
      if not os.path.exists(p): continue
      T=collections.defaultdict(list); F=collections.defaultdict(list); by=collections.defaultdict(lambda:[[],[]])
      for l in open(p):
        for r in json.loads(l)['riders']: T[min(r['short'],1)].append(r['time']); F[min(r['short'],1)].append(r['falls'])
      m=lambda x: sum(x)/len(x) if x else float('nan')
      print(f"{c} {ru} {a}: riders with a shortcut {len(T[1])/(len(T[0])+len(T[1])):.0%}, mean time {m(T[1]):.1f} against {m(T[0]):.1f} without, falls {m(F[1]):.2f} against {m(F[0]):.2f}")
