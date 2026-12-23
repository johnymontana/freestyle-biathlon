# SCRATCH (skeptic): the newer arms run (exp-arms-1, seeds 1-100), feature on minus off. python3 -I sk-arms.py
import json,numpy as np
X='/tmp/claude-0/s/622987752893/scratchpad/p1b/exp-o/arms/exp-arms-1-r%s-%s-%s/baseline.json';A='/tmp/claude-0/s/622987752893/scratchpad/p1/artifacts/r%s-%s-1-off/baseline.json'
C=['logan-pass','rising-wolf','lake-mcdonald'];KM=[2,1.8,3.5];P=['unpaced','60','30'];rng=np.random.default_rng(1);I=rng.integers(0,100,(4000,100))
D={(r,p):[a+b for a,b in zip(*[json.load(open(X%(r,p,s)))['baseline'] for s in('1','51')])] for r in '23' for p in P};O={(r,p):json.load(open(A%(r,p)))['baseline'] for r in '23' for p in P}
print('arms',D['2','unpaced'][0][0].keys())
g=lambda r,p,i,a,D=D:np.array([(q[a]['falls'],q[a]['overtakesPerKm']*KM[i]) for q in D[r,p][i]],float)
f=lambda d,k:'%.2f (%.2f,%.2f)'%(d[:,k].mean(),*np.percentile(d[:,k][I].mean(1),[2.5,97.5]))
for i,c in enumerate(C):
  for r in '23':
    for p in P: assert (g(r,p,i,'v2')==g(r,p,i,'v2',O)).all() or print('control differs',c,r,p)
    v=np.mean([g(r,p,i,'v2') for p in P],0);m=np.mean([g(r,p,i,'mind') for p in P],0)
    print(c,'r'+r,'mind-control F',f(m-v,0),'O',f(m-v,1),'ratio by pace',*['%.3f'%(g(r,p,i,'mind')[:,1].sum()/g(r,p,i,'v2')[:,1].sum()) for p in P],'| falls ratio',*['%.3f'%(g(r,p,i,'mind')[:,0].sum()/g(r,p,i,'v2')[:,0].sum()) for p in P],'| same mind as saved rows',*[(g(r,p,i,'mind')==g(r,p,i,'mind',O)).all(1).sum() for p in P])
    for a in [k for k in D[r,'30'][0][0] if k not in('seed','v2','mind')]:
      ps=[p for p in P if a in D[r,p][i][0]]
      x=np.mean([g(r,p,i,'mind')-g(r,p,i,a) for p in ps],0);print('    ',a,'on-off F',f(x,0),'O',f(x,1),'| O by pace',*['%.2f'%(g(r,p,i,'mind')-g(r,p,i,a))[:,1].mean() for p in ps])
