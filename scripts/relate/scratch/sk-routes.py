# SCRATCH (skeptic): routes on minus off, unpaced: saved 200 seeds, my seeds, and both together
import json,numpy as np
S='/tmp/claude-0/s/622987752893/scratchpad/';rng=np.random.default_rng(1);H={}
for f in('rw2-a','rw2-b','lp2-a','lm2-a'):
  for l in open(S+f'p1b/an-overtakes-skeptic-data/{f}.jsonl'):
    h=json.loads(l);H[h['course'],h['arm'],h['seed']]=sum(e[0]=='overtake' for e in h['ev'])
q=lambda d:'%.2f (%.2f, %.2f) n=%d'%(d.mean(),*np.percentile(d[rng.integers(0,len(d),(6000,len(d)))].mean(1),[2.5,97.5]),len(d))
for i,(c,k) in enumerate((('logan-pass',2),('rising-wolf',1.8),('lake-mcdonald',3.5))):
  for name,x,X in(('routes on-off','mapoff','map'),('mind-control','v2','v2')):
    a=np.array([H[c,'mind',s]-H[c,x,s] for C,A,s in H if C==c and A=='mind'],float)
    b=np.array([(r['mind']['overtakesPerKm']-r[X]['overtakesPerKm'])*k for f in('1','931001') for r in json.load(open(S+f'p1/artifacts/r2-unpaced-{f}-off/baseline.json'))['baseline'][i]])
    print(c,name,'saved',q(b),'| mine',q(a),'| both',q(np.r_[a,b]))
