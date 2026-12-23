# SCRATCH (analysis O): several fall-prevention streams against the control, and all pairs of arms by where the pass is.
import json,glob,sys,numpy as np
O='/tmp/claude-0/s/622987752893/scratchpad/p1b/an-overtakes-data/'; rng=np.random.default_rng(3)
c,r=sys.argv[1:3];H={}
for p in glob.glob(f'{O}*-r{r}-*.jsonl'):
  for l in open(p):
    h=json.loads(l)
    if h['course']==c: H[h['arm'],h['seed']]=h
W=sys.argv[3].split(',') if len(sys.argv)>3 else ['control']
S=sorted(set.intersection(*[{s for a,s in H if a==w} for w in W])); arms=[a for a in('control','mind','map','trials','none','supp20','supp20b','supp20c','supp40') if all((a,s) in H for s in S)]
IX=np.vstack([np.arange(len(S)),rng.integers(0,len(S),(4000,len(S)))]); ci=lambda v:'%.2f [%.2f, %.2f]'%(v[0],*np.percentile(v[1:],[2.5,97.5]))
f={a:np.array([sum(e[0]=='f' for e in H[a,s]['ev']) for s in S],float) for a in arms}
K={'all':lambda e:1,'fork':lambda e:'k' in e[5] and 'r' not in e[5] and 'd' not in e[5],'snow':lambda e:e[5]=='ss','range':lambda e:'r' in e[5],'first 250 m':lambda e:e[3]<250,'first 15 s':lambda e:e[1]<15}
P={k:{a:np.array([sum(1 for e in H[a,s]['ev'] if e[0]=='o' and q(e)) for s in S],float) for a in arms} for k,q in K.items()}
print(len(S),arms)
for a in arms[1:]:
  print(a,'- control: falls',ci((f[a]-f['control'])[IX].mean(1)),' '.join(f'| {k} {ci((P[k][a]-P[k]["control"])[IX].mean(1))}' for k in K))
for x,y in(('mind','map'),('mind','trials'),('map','none'),('trials','none')):
  if x in arms and y in arms: print(x,'-',y,': falls',ci((f[x]-f[y])[IX].mean(1)),' '.join(f'| {k} {ci((P[k][x]-P[k][y])[IX].mean(1))}' for k in K))
su=[a for a in arms if a.startswith('supp')]
if su:
  dF=sum(f[a]-f['control'] for a in su)[IX].mean(1); dO=sum(P['all'][a]-P['all']['control'] for a in su)[IX].mean(1); b=dO/dF
  dm=(f['mind']-f['control'])[IX].mean(1); dt=(P['all']['mind']-P['all']['control'])[IX].mean(1)
  print('pooled',su,'overtakes lost per fall prevented',ci(b),'explains',ci(b*dm),'of',ci(dt),'left',ci(dt-b*dm))
  if 'map' in arms:
    dm=(f['mind']-f['map'])[IX].mean(1); dt=(P['all']['mind']-P['all']['map'])[IX].mean(1); print('routes only: explains',ci(b*dm),'of',ci(dt),'left',ci(dt-b*dm))
