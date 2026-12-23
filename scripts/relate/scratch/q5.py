# SCRATCH (analysis O): ways to judge. python3 -I q5.py saved | raced
import json,sys,glob,numpy as np
rng=np.random.default_rng(5); C=['logan-pass','rising-wolf','lake-mcdonald']; KM={'logan-pass':2.0,'rising-wolf':1.8,'lake-mcdonald':3.5}
B=4000
def judge(cells,N=400):
    # cells: name -> dict(measure -> (control, mind, cleanmind for thinning)), falls
    names=list(cells); print('| cell | measure | present ratio [95%] | present passes? | level mind passes at',N,'% | present passes at',N,'% | present mind less 1 clean pass in 10: ratio, passes % | level mind less 1 in 10: passes % |')
    allp={}
    blocks={}
    for nm in names:
        c=cells[nm]; n=len(c['falls'][0]); key=(c['block'],n)
        I=blocks.setdefault(key,rng.integers(0,n,(B,N))); I0=blocks.setdefault((key,'own'),rng.integers(0,n,(B,n)))
        fc,fm=c['falls']; fr=fm[I].sum(1)/fc[I].sum(1); within=np.abs(fr-1)<=.05; w0=abs(fm.sum()/fc.sum()-1)<=.05
        res={}
        for ms,(x,y,cl) in c['m'].items():
            thin=y-rng.binomial(np.round(cl).astype(int),.1)
            lev=x.sum()/y.sum()
            R=lambda z:z[I].sum(1)/x[I].sum(1)
            res[ms]=(y.sum()/x.sum(),np.percentile(y[I0].sum(1)/x[I0].sum(1),[2.5,97.5]),R(y),lev,R(thin),thin.sum()/x.sum())
        rows=dict(res)
        for ms,(r0,ciq,Ry,lev,Rt,t0) in rows.items():
            P=(Ry*lev>=.95),(Ry>=.95),(Rt>=.95),(Rt*lev>=.95)
            allp.setdefault(ms,[]).append(P)
            print(f'| {nm} | {ms} | {r0:.3f} [{ciq[0]:.3f}, {ciq[1]:.3f}] | {"yes" if r0>=.95 else "NO"} | {P[0].mean()*100:.0f} | {P[1].mean()*100:.0f} | {t0:.3f}, {P[2].mean()*100:.0f} | {P[3].mean()*100:.0f} |')
        for ms in [m for m in rows if m.startswith('(c')]:
            a=rows['(a) all'];k=rows[ms]; lab='(d) with '+ms
            sel=lambda i,s=(1,1):np.where(within,a[i]*s[0],k[i]*s[1])
            # a level mind has level falls, so (d) judges it on all overtakes
            P=(a[2]*a[3]>=.95),(sel(2)>=.95),(sel(4)>=.95),(a[4]*a[3]>=.95)
            allp.setdefault(lab,[]).append(P); u=a if w0 else k
            print(f'| {nm} | {lab} | {u[0]:.3f} using {"all" if w0 else "clean"} | {"yes" if u[0]>=.95 else "NO"} | {P[0].mean()*100:.0f} | {P[1].mean()*100:.0f} | {u[5]:.3f}, {P[2].mean()*100:.0f} | {P[3].mean()*100:.0f} |')
    print(f'\nAll {len(names)} cells together, % of {N}-seed judgements passing every cell')
    for ms,v in allp.items(): print(f'| {ms} | level {np.logical_and.reduce([p[0] for p in v]).mean()*100:.0f} | present {np.logical_and.reduce([p[1] for p in v]).mean()*100:.0f} | present duller {np.logical_and.reduce([p[2] for p in v]).mean()*100:.0f} | level duller {np.logical_and.reduce([p[3] for p in v]).mean()*100:.0f} |')
if sys.argv[1]=='saved':
    A='/tmp/claude-0/s/622987752893/scratchpad/p1/artifacts/'; cells={}
    for r in '23':
      for f in('unpaced','60','30'):
        ds=[json.load(open(A+f'r{r}-{f}-{b}-off/baseline.json'))['baseline'] for b in('1','931001')]
        for i,c in enumerate(C):
          g=lambda a,k:np.concatenate([[x[a][k] for x in d[i]] for d in ds]).astype(float)
          o={a:g(a,'overtakesPerKm')*KM[c] for a in('v2','mind')}; rec={a:g(a,'recoveryOvertakes') for a in o}
          cells[f'{c} r{r} {f}']=dict(block='s',falls=(g('v2','falls'),g('mind','falls')),m={'(a) all':(o['v2'],o['mind'],o['mind']-rec['mind']),'(b) without recovery':(o['v2']-rec['v2'],o['mind']-rec['mind'],o['mind']-rec['mind'])})
    judge(cells)
else:
    sys.argv=['q2','x','0']; src=open(__file__.replace('q5','q2')).read(); ns={}
    exec(src[src.index('def classify'):src.index('def cnt')],ns); classify=ns['classify']; cells={}
    for r in '23':
      for c in C:
        H={}
        for p in glob.glob(f'/tmp/claude-0/s/622987752893/scratchpad/p1b/an-overtakes-data/*-r{r}-*.jsonl'):
          for l in open(p):
            h=json.loads(l)
            if h['course']==c and h['arm'] in('control','mind'): H[h['arm'],h['seed']]=h
        S=sorted({s for a,s in H if a=='control'}&{s for a,s in H if a=='mind'})
        if not S: continue
        def col(a,f): return np.array([f(H[a,s]) for s in S],float)
        fal=lambda h:sum(e[0]=='f' for e in h['ev']); al=lambda h:sum(e[0]=='o' for e in h['ev'])
        cl=lambda T,k:(lambda h:sum((not x[1]) if T=='order' else x[0]>T for x in classify(h,k)))
        m={}
        base=col('mind',cl(10,'f'))
        for nm,f in(('(a) all',al),('(b) without recovery',cl(5,'fm')),('(c) clean 10 s',cl(10,'f')),('(c) clean 20 s',cl(20,'f')),('(c) clean by order',cl('order','f'))):
          m[nm]=(col('control',f),col('mind',f),base if nm=='(a) all' else col('mind',f))
        cells[f'{c} r{r} unpaced n={len(S)}']=dict(block='r',falls=(col('control',fal),col('mind',fal)),m=m)
    judge(cells)
