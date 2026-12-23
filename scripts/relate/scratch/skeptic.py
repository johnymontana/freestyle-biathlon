# SCRATCH: python3 -I skeptic.py OUT [OUT2 pools both]   paired differences by seed, swapped halves by heat pair
import json,sys,os,math,collections
D={}
for O in sys.argv[1:]:
  for f in os.listdir(O):
    a,c,r,_=f.split('.'); D.setdefault((a,c,r),{}).update({(h:=json.loads(l))['seed']:h for l in open(f'{O}/{f}')})
T={2:4.3,5:2.57,9:2.26,10:2.23,14:2.14,19:2.09,24:2.06,29:2.045,39:2.023}
def ci(x):
    n=len(x)
    if n<3: return 'n/a'
    m=sum(x)/n; s=math.sqrt(sum((v-m)**2 for v in x)/(n-1)/n); t=T.get(n-1) or 1.96+2.4/(n-1)
    a,b=m-t*s,m+t*s
    return f"{m:+.2f} [{a:+.2f}, {b:+.2f}]{'*' if a>0 or b<0 else ' '}"
M={'falls':lambda h:len(h['falls']),'tree':lambda h:sum(f['cause']=='tree' for f in h['falls']),'mean s':lambda h:sum(r['time'] for r in h['riders'])/8,
   'ot/km':lambda h:h['overtakes']/h['km'],'short':lambda h:sum(r['short'] for r in h['riders'])}
P=[l.split() for l in '''full public;oracle public;full control;public control;true public;notrials full;notrials control;full-centre full;full-centre control
ctl-notrees control;ctl-dodge-known control;ctl-dodge-sight control;ctl-ground-sight control;ctl-far-known control;ctl-far-known ctl-dodge-sight;ctl-dodge-known ctl-dodge-sight;ctl-dodge-heard control;ctl-ground-heard control;ctl-dodge-saw control
oracle-notrials public-notrials;notrials public-notrials;oracle-notrials notrials;full-heard full;full-saw full;full-sight full;full-heard full-sight'''.replace('\n',';').split(';')]
C=['rising-wolf','numa-woods','garden-wall','lake-mcdonald','logan-pass']
print('levels'); 
for k in sorted(D):
    h=D[k].values(); print(' ',*k,len(h),' '.join(f"{n} {sum(f(x) for x in h)/len(h):.2f}" for n,f in M.items()))
for a,b in P:
    print(f'## {a} minus {b}'); cells=[c for c in C if (a,c,'3') in D and (b,c,'3') in D]
    diff={c:{s:{n:f(D[a,c,'3'][s])-f(D[b,c,'3'][s]) for n,f in M.items()} for s in D[a,c,'3'].keys()&D[b,c,'3'].keys()} for c in cells}
    for c in cells: print(f'  {c[:12]:12} n={len(diff[c])} '+'  '.join(f"{n} {ci([d[n] for d in diff[c].values()])}" for n in M))
    if len(cells)>1:
        S=set.intersection(*[set(diff[c]) for c in cells]); print(f'  pooled {len(cells)}     n={len(S)} '+'  '.join(f"{n} {ci([sum(diff[c][s][n] for c in cells)/len(cells) for s in S])}" for n in M))
K={'time':lambda r:r['time'],'place':lambda r:r['place'],'falls':lambda r:r['falls'],'tree':lambda r:r['tree'],'net passes':lambda r:r['made']-r['lost'],'short':lambda r:r['short']}
for x in ['split','ctl-short']:
    allc=[]
    for c in C:
        A,B=D.get((x+'A',c,'3')),D.get((x+'B',c,'3'))
        if not A or not B: continue
        by=[]
        for s in A.keys()&B.keys():
            p,q=[{r['id']:r for r in h['riders']} for h in (A[s],B[s])]; v=[]
            for i in p:
                w,o=(p[i],q[i]) if p[i]['know'] else (q[i],p[i]); assert w['know'] and not o['know']
                v.append({n:f(w)-f(o) for n,f in K.items()})
            by.append((s,{n:sum(d[n] for d in v)/8 for n in K}))
        allc.append(dict(by)); print(f'swap {x} {c} n={len(by)} '+'  '.join(f"{n} {ci([d[n] for _,d in by])}" for n in K))
    if len(allc)>1:
        S=set.intersection(*map(set,allc)); print(f'swap {x} pooled n={len(S)} '+'  '.join(f"{n} {ci([sum(d[s][n] for d in allc)/len(allc) for s in S])}" for n in K))
