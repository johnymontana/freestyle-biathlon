# SCRATCH (skeptic): question 1 and 3 from the saved rows, own code. python3 -I sk-saved.py
import json,numpy as np
A='/tmp/claude-0/s/622987752893/scratchpad/p1/artifacts/'; X='/tmp/claude-0/s/622987752893/scratchpad/p1b/exp-o/arms/'
C=['logan-pass','rising-wolf','lake-mcdonald'];rng=np.random.default_rng(77);P=['unpaced','60','30']
def rows(r,f,b): return json.load(open(f'{A}r{r}-{f}-{b}-off/baseline.json'))['baseline']
D={(r,f,b):rows(r,f,b) for r in '23' for f in P for b in ('1','931001')}
KM={}
for i,c in enumerate(C):
    x=D['2','unpaced','1'][i]; k=[(q['v2']['quality']['rangePasses']+q['v2']['quality']['passesOnSnow'])/q['v2']['overtakesPerKm'] for q in x]; KM[c]=round(float(np.median(k)),4)
print('km',KM)
def series(c,r,arm,paces,blocks):
    i=C.index(c);out=[]
    for b in blocks:
        ms=[[(q[arm]['falls'],q[arm]['overtakesPerKm']*KM[c]) for q in D[r,f,b][i]] for f in paces]
        assert len({tuple(q['seed'] for q in D[r,f,b][i]) for f in paces})==1
        out.append(np.mean(ms,0))
    return np.concatenate(out)
def est(v,m):
    df,do=(m-v).T; b=np.polyfit(v[:,0],v[:,1],1)[0]; bm=np.polyfit(m[:,0],m[:,1],1)[0]; bp=np.polyfit(df,do,1)[0]
    return np.array([df.mean(),do.mean(),m[:,1].mean()/v[:,1].mean(),b,bm,bp,b*df.mean(),bp*df.mean(),do.mean()-bp*df.mean()])
def show(c,r,paces,blocks,lab):
    v,m=series(c,r,'v2',paces,blocks),series(c,r,'mind',paces,blocks);n=len(v)
    B=np.array([est(v[i],m[i]) for i in rng.integers(0,n,(2000,n))]);e=est(v,m);lo,hi=np.percentile(B,[2.5,97.5],0)
    print(f'{c} r{r} {lab} n={n}',' '.join(f'{k} {a:.3f} ({l:.2f},{h:.2f})' for k,a,l,h in zip(['dF','dO','ratio','sC','sM','sP','expC','expP','left'],e,lo,hi)))
    # leverage: drop the ten seeds that move the paired slope most, and a rank slope (Theil-Sen)
    df,do=(m-v).T; J=np.array([np.polyfit(np.delete(df,k),np.delete(do,k),1)[0] for k in range(n)]);s=e[5]; o=np.argsort(-abs(J-s))[:10]
    k=np.setdiff1d(np.arange(n),o); a,b=np.triu_indices(n,1);g=df[a]!=df[b];ts=np.median((do[b]-do[a])[g]/(df[b]-df[a])[g])
    print(f'    paired slope without its 10 most influential seeds {np.polyfit(df[k],do[k],1)[0]:.2f}; Theil-Sen {ts:.2f}; R2 {np.corrcoef(df,do)[0,1]**2:.3f}')
for c in C:
    for r in '23':
        for paces,pl in ((P,'3 pacings'),(['unpaced'],'unpaced')):
            for bl,l in ((('1','931001'),'both'),(('1',),'tuning'),(('931001',),'held-out')): show(c,r,paces,bl,pl+' '+l)
print('\nseeds 1-30 and 31-100, unpaced, Rising Wolf r2')
v,m=series('rising-wolf','2','v2',['unpaced'],('1',)),series('rising-wolf','2','mind',['unpaced'],('1',))
print(m[:30,1].sum()/v[:30,1].sum(),m[30:,1].sum()/v[30:,1].sum(),m[:,1].sum()/v[:,1].sum())
print('\nfeature on minus off, 3 pacings, 200 seeds: falls, overtakes; and off minus control')
for c in C:
    for r in '23':
        v,m=(series(c,r,a,P,('1','931001')) for a in('v2','mind'));I=rng.integers(0,200,(4000,200))
        for a in('map','knowledge','payoffs','what-if'):
            x=series(c,r,a,P,('1','931001'))
            f=lambda d,k:'%.2f (%.2f,%.2f)'%(d[:,k].mean(),*np.percentile(d[:,k][I].mean(1),[2.5,97.5]))
            print(c,r,a,'on-off F',f(m-x,0),'O',f(m-x,1),'| off-control F',f(x-v,0),'O',f(x-v,1))
            if a=='map' and (c,r) in(('rising-wolf','2'),('logan-pass','2')):
                for b in('1','931001'):
                    for p in P:
                        d=series(c,r,'mind',[p],(b,))-series(c,r,a,[p],(b,));print('     ',b,p,'on-off F %.2f O %.2f se %.2f'%(d[:,0].mean(),d[:,1].mean(),d[:,1].std(ddof=1)/10))
