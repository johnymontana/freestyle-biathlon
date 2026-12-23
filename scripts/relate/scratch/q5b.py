# SCRATCH (analysis O): a control with fewer falls and nothing else changed, made one clean pass in ten duller. Rising Wolf, rules 2.
import json,glob,numpy as np
O='/tmp/claude-0/s/622987752893/scratchpad/p1b/an-overtakes-data/';rng=np.random.default_rng(6);H={}
for p in glob.glob(O+'rising-wolf-r2-*.jsonl'):
  for l in open(p):
    h=json.loads(l);H[h['arm'],h['seed']]=h
src=open(__file__.replace('q5b','q2')).read();exec(src[src.index('def classify'):src.index('def cnt')])
S=range(1,101);I=rng.integers(0,100,(4000,400));M={'all':None,'clean 10 s':10,'clean 20 s':20,'clean by order':'order','without recovery':5}
def col(a,T):
  if T is None:return np.array([sum(e[0]=='o' for e in H[a,s]['ev']) for s in S],float)
  return np.array([sum((not x[1]) if T=='order' else x[0]>T for x in classify(H[a,s],'fm' if T==5 else 'f')) for s in S],float)
for a in('supp20','supp20b','supp20c','supp40'):
  cl=col(a,10)
  for m,T in M.items():
    x,y=col('control',T),col(a,T); thin=y-rng.binomial((cl if T is None else y).astype(int),.1)
    print(a,'|',m,'| ratio %.3f | duller %.3f | duller passes at 400 seeds %.0f%%'%(y.sum()/x.sum(),thin.sum()/x.sum(),(thin[I].sum(1)/x[I].sum(1)>=.95).mean()*100))
A='/tmp/claude-0/s/622987752893/scratchpad/p1/artifacts/'
for r in '23':
  d=json.load(open(A+f'r{r}-unpaced-1-off/baseline.json'))['baseline'][1]
  for n,q in(('1-30',d[:30]),('31-100',d[30:])): print('rules',r,'seeds',n,'overtakes ratio %.3f falls ratio %.3f'%tuple(sum(x['mind'][k] for x in q)/sum(x['v2'][k] for x in q) for k in('overtakesPerKm','falls')))
