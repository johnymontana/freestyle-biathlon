# SCRATCH (skeptic): measures (a) and (b), all 18 cells judged together at 400 seeds, from saved rows and from the newer arms run.
import json,numpy as np
S='/tmp/claude-0/s/622987752893/scratchpad/';KM=[2,1.8,3.5];P=['unpaced','60','30'];rng=np.random.default_rng(4)
L=lambda p:json.load(open(p))['baseline']
old={(r,p):[a+b for a,b in zip(*[L(f'{S}p1/artifacts/r{r}-{p}-{b}-off/baseline.json') for b in('1','931001')])] for r in '23' for p in P}
new={(r,p):[a+b for a,b in zip(*[L(f'{S}p1b/exp-o/arms/exp-arms-1-r{r}-{p}-{b}/baseline.json') for b in('1','51')])] for r in '23' for p in P}
# the present mind over 200 seeds: unpaced rows (identical build) used at every pacing
unp={(r,p):old[r,'unpaced'] for r in '23' for p in P}
for nm,D in(('saved rows, 200 seeds',old),('newer arms run, 100 seeds',new),('saved unpaced rows only, 200 seeds, 6 cells',unp)):
  n=len(D['2','30'][0]);J=rng.integers(0,n,(6000,400));K=np.take_along_axis(rng.integers(0,n,(6000,n)),rng.integers(0,n,(6000,400)),1)
  for ms in('a','b'):
    ok=[np.ones(6000,bool) for _ in range(2)];lev=np.ones(6000,bool);low=[]
    for (r,p),cs in D.items():
      if nm.startswith('saved unp') and p!='unpaced': continue
      for i in range(3):
        g=lambda a:np.array([q[a]['overtakesPerKm']*KM[i]-(q[a]['recoveryOvertakes'] if ms=='b' else 0) for q in cs[i]]);x,y=g('v2'),g('mind');low.append((y.sum()/x.sum(),i,r,p))
        for z,Q in enumerate((J,K)): ok[z]&=y[Q].sum(1)/x[Q].sum(1)>=.95
        lev&=y[J].sum(1)/x[J].sum(1)*x.sum()/y.sum()>=.95
    print(nm,ms,'lowest',['%.3f %d r%s %s'%t for t in sorted(low)[:4]],'below .95:',sum(t[0]<.95 for t in low),'| present passes all: plug-in %.0f%%, allowing for uncertainty %.0f%% | level mind %.0f%%'%(ok[0].mean()*100,ok[1].mean()*100,lev.mean()*100))
# routes on minus off, present mind (unpaced), 200 seeds
for i,c in enumerate(('logan','rising','lake')):
  for r in '23':
    d=np.array([(q['mind']['overtakesPerKm']-q['map']['overtakesPerKm'])*KM[i] for q in old[r,'unpaced'][i]]);b=d[rng.integers(0,200,(6000,200))].mean(1);print('routes on-off, unpaced, 200 seeds',c,'r'+r,'%.2f (%.2f, %.2f)'%(d.mean(),*np.percentile(b,[2.5,97.5])))
