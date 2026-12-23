# SCRATCH (analysis O): saved rows only. python3 -I q1.py
import json,numpy as np
A='/tmp/claude-0/s/622987752893/scratchpad/p1/artifacts/'; X='/tmp/claude-0/s/622987752893/scratchpad/p1b/exp-o/'
C=['logan-pass','rising-wolf','lake-mcdonald']; FPS=['unpaced','60','30']; rng=np.random.default_rng(1)
KM={}
def load(path,arms=('v2','mind')):
    d=json.load(open(path))['baseline']; out={}
    for c,rows in zip(C,d):
        for a in rows[0]:
            if a=='seed': continue
            out[c,a]=np.array([[r[a]['falls'],r[a]['overtakesPerKm'],r[a]['recoveryOvertakes'],r[a]['lanesPerStation'],r[a]['timeSpread'],r[a]['quality']['rangePasses'],r[a]['quality']['within30'],r[a]['shortcuts'].__len__(),r[a]['shoves'],r[a]['quality']['passesOnSnow'],r[a]['towSeconds']] for r in rows],float)
    return out
D={(r,f,b):load(A+f'r{r}-{f}-{b}-off/baseline.json') for r in '23' for f in FPS for b in ('1','931001')}
for c in C:
    x=D['2','unpaced','1'][c,'v2']; tot=(x[:,5]+x[:,9]); KM[c]=np.median(tot/x[:,1])
print('km',KM)
slope=lambda x,y:(((x-x.mean())*(y-y.mean())).sum()/((x-x.mean())**2).sum())
q=lambda v:'%.2f [%.2f, %.2f]'%(v[0],*np.nanpercentile(v[1:],[2.5,97.5]))
def boot(fn,n,B=4000):
    return np.array([fn(np.arange(n))]+[fn(rng.integers(0,n,n)) for _ in range(B)])
print('\nQ1: overtakes per heat on falls per heat. short=mean mind-control overtakes; a=intercept of paired regression (shortfall at equal falls)')
print('| course | rules | pace | block | d falls | d overtakes | ratio | slope control | slope mind | slope paired | explained by control slope (ot) | explained by paired slope | left at equal falls |')
def stat(cf,co,mf,mo,label):
    n=len(cf); df=mf-cf; do=mo-co
    fns=[lambda i:df[i].mean(),lambda i:do[i].mean(),lambda i:mo[i].mean()/co[i].mean(),lambda i:slope(cf[i],co[i]),lambda i:slope(mf[i],mo[i]),lambda i:slope(df[i],do[i]),lambda i:slope(cf[i],co[i])*df[i].mean(),lambda i:slope(df[i],do[i])*df[i].mean(),lambda i:do[i].mean()-slope(df[i],do[i])*df[i].mean()]
    print('| '+label+' | '+' | '.join(('%.3f [%.3f, %.3f]'%(b[0],*np.percentile(b[1:],[2.5,97.5])) if k==2 else q(b)) for k,b in enumerate(boot(f,n) for f in fns))+' |')
for c in C:
  for r in '23':
    for pace in ('unpaced','mean of 3'):
      for blk,bs in (('tuning',['1']),('held-out',['931001']),('both',['1','931001'])):
        fs=['unpaced'] if pace=='unpaced' else FPS
        cat=lambda a,k:np.concatenate([np.mean([D[r,f,b][c,a][:,k] for f in fs],0) for b in bs])
        stat(cat('v2',0),cat('v2',1)*KM[c],cat('mind',0),cat('mind',1)*KM[c],f'{c} | {r} | {pace} | {blk}')
print('\nRecovery overtakes (fall or missed SHOT in 5 s) and the rest, per km, both blocks: control, mind, ratio')
for c in C:
  for r in '23':
    for f in FPS:
      cat=lambda a,k:np.concatenate([D[r,f,b][c,a][:,k] for b in ('1','931001')])
      R=lambda x,y:'%.3f [%.3f, %.3f]'%(lambda b:(b[0],*np.percentile(b[1:],[2.5,97.5])))(boot(lambda i:y[i].mean()/x[i].mean(),200))
      cr,mr=cat('v2',2)/KM[c],cat('mind',2)/KM[c]; co,mo=cat('v2',1),cat('mind',1)
      print(f'| {c} | {r} | {f} | all {co.mean():.2f} {mo.mean():.2f} {R(co,mo)} | recovery {cr.mean():.2f} {mr.mean():.2f} {R(cr,mr)} | rest {(co-cr).mean():.2f} {(mo-mr).mean():.2f} {R(co-cr,mo-mr)} | on snow {R(cat("v2",9),cat("mind",9))} | at range {R(cat("v2",5),cat("mind",5))} |')
print('\nQ3/Q4: arms on seeds 1-100 pooled over paces: falls, overtakes per heat, minus control; spread etc')
for c,r in (('rising-wolf','2'),('rising-wolf','3'),('lake-mcdonald','2')):
  for f in FPS+['mean of 3']:
    fs=FPS if f=='mean of 3' else [f]
    g=lambda a:np.mean([D[r,p,'1'][c,a] for p in fs],0)
    base=g('v2')
    for a in ['mind','map','knowledge','payoffs','what-if']+(['repeat'] if f in('60','30') else []):
      m=g(a); s=lambda k,w=1:q(boot(lambda i:((m-base)[i,k]*w).mean(),100,2000))
      print(f'| {c} | {r} | {f} | {a} off | falls {s(0)} | overtakes {s(1,KM[c])} | lanes {s(3)} | spread s {s(4)} | within30 {s(6)} | shoves {s(8)} | tow {s(10)} |'.replace('mind off','full mind').replace('repeat off','repeat'))
print('\nExp-o, seeds 1-30: control, base, writes: falls, overtakes per km')
for r in '23':
  for f in('unpaced','30'):
    b=load(X+f'base/exp-base-1-r{r}-{f}-1/baseline.json');w=load(X+f'writes/exp-writes-1-r{r}-{f}-1/baseline.json')
    for c in C:
      same=(b[c,'v2']==w[c,'v2']).all(); B,W,V=b[c,'mind'],w[c,'mind'],b[c,'v2']
      print(f'| {c} | {r} | {f} | control {V[:,0].mean():.2f} {V[:,1].mean():.2f} | base {B[:,0].mean():.2f} {B[:,1].mean():.2f} | writes {W[:,0].mean():.2f} {W[:,1].mean():.2f} | writes-base falls {q(boot(lambda i:(W-B)[i,0].mean(),30))} ot/km {q(boot(lambda i:(W-B)[i,1].mean(),30))} | same control {same} |')
print('\nLake McDonald rules 2 falls per heat by cause, both blocks, by pace and arm')
for b in('1','931001'):
  for f in FPS:
    rows=json.load(open(A+f'r2-{f}-{b}-off/baseline.json'))['baseline'][2]
    for a in [k for k in rows[0] if k!='seed']:
      cs=['balance','knockdown','landing','tree']
      print(b,f,a,' '.join('%s %.2f'%(x,np.mean([len(r[a]['fallsByCause'].get(x,[])) for r in rows])) for x in cs),'total %.2f'%np.mean([r[a]['falls'] for r in rows]))
