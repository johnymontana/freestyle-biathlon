# SCRATCH (analysis O): the raced event data. python3 -I q2.py COURSE RULES
import json,sys,glob,numpy as np
O='/tmp/claude-0/s/622987752893/scratchpad/p1b/an-overtakes-data/'
c,r=sys.argv[1:3]; rng=np.random.default_rng(2)
H={}
for p in sorted(glob.glob(f'{O}*-r{r}-*.jsonl')):
    for l in open(p):
        h=json.loads(l)
        if h['course']==c: H[h['arm'],h['seed']]=h
want=sys.argv[3].split(',') if len(sys.argv)>3 else ['control','mind','map','supp20']
arms=[a for a in want if (a,1) in H or any(k[0]==a for k in H)]
seeds=sorted(set.intersection(*[{s for a,s in H if a==x} for x in arms])); n=len(seeds)
km=H['control',seeds[0]]['km']; print(f'# {c} rules {r}: {n} seeds, arms {arms}, km {km}')
IX=np.vstack([np.arange(n)]+[rng.integers(0,n,n) for _ in range(4000)])
ci=lambda v,k=2:f'%.{k}f [%.{k}f, %.{k}f]'%(v[0],*np.percentile(v[1:],[2.5,97.5]))
ratio=lambda a,b:ci(b[IX].mean(1)/a[IX].mean(1),3)
diff=lambda a,b:ci((b-a)[IX].mean(1))
SETS={'falls only':'f','falls+missed shots':'fm','falls+gate misses':'fg','all three':'fmg'}
def classify(h,kinds):
    # returns per overtake: dict def->linked, plus order-linked
    last={};out=[];lead={}   # last mistake by rider; lead[pair]=(when it was taken, whether a fall gave it)
    for e in h['ev']:
        k,t,a=e[0],e[1],e[2]
        if k in kinds: last[a]=t
        if k=='o':
            b=e[4]; A,B=a,b  # A passed B
            ago=min(t-last.get(A,-1e9),t-last.get(B,-1e9)); key=(min(A,B),max(A,B))
            since,linkedlead=lead.get(key,(-1,False))
            # order: the passed rider erred since it got ahead, or its lead came from a linked pass
            order=last.get(B,-1e9)>=since or linkedlead
            lead[key]=(t,last.get(B,-1e9)>=since)
            out.append((ago,order,e))
    return out
def cnt(a,f): return np.array([f(H[a,s]) for s in seeds],float)
tot={a:cnt(a,lambda h:sum(e[0]=='o' for e in h['ev'])) for a in arms}
nf={a:cnt(a,lambda h:sum(e[0]=='f' for e in h['ev'])) for a in arms}
print('per heat: '+'; '.join(f"{a}: falls {nf[a].mean():.2f}, missed shots {cnt(a,lambda h:sum(e[0]=='m' for e in h['ev'])).mean():.2f}, gate misses {cnt(a,lambda h:sum(e[0]=='g' for e in h['ev'])).mean():.2f}, overtakes {tot[a].mean():.2f}" for a in arms))
for a in arms[1:]: print(f'{a}/control falls {ratio(nf["control"],nf[a])}; overtakes {ratio(tot["control"],tot[a])}; overtakes diff {diff(tot["control"],tot[a])}; falls diff {diff(nf["control"],nf[a])}')
if 'supp20' in arms and 'mind' in arms:
    D,F=(tot['supp20']-tot['control'])[IX].mean(1),(nf['supp20']-nf['control'])[IX].mean(1)
    print('CAUSAL: overtakes lost per fall prevented (supp20 vs control):',ci(D/F))
    M=(nf['mind']-nf['control'])[IX].mean(1); print('  explained by the mind\'s fall difference (overtakes per heat):',ci(D/F*M),'left:',ci((tot['mind']-tot['control'])[IX].mean(1)-D/F*M))
print('\nCLEAN overtakes per km by definition (raw values, then ratio to control)')
C={}
for name,ks in SETS.items():
    cl={a:[classify(H[a,s],ks) for s in seeds] for a in arms}
    for d in ('5','10','20','40','order'):
        f=(lambda x:not x[1]) if d=='order' else (lambda x,T=float(d):x[0]>T)
        C[name,d]={a:np.array([sum(map(f,x)) for x in cl[a]])/km for a in arms}
        v=C[name,d]; print(f'| {name} | {d} | '+' | '.join(f'{v[a].mean():.2f}' for a in arms)+' | '+' | '.join(f'{a} {ratio(v["control"],v[a])}' for a in arms[1:])+' |')
print('\nLinked overtakes per fall (falls only): '+'; '.join(f"{d}: "+' '.join(f"{a} {(tot[a]-C['falls only',d][a]*km).sum()/nf[a].sum():.2f}" for a in arms) for d in('5','10','20','40','order')))
print('\nRATE: clean passes per 100 clean pair-seconds, falls only (removes the relabelling bias)')
for T in(5,10,20):
    R={}
    for a in arms:
        num=C['falls only',str(T)][a]*km; den=[]
        for s in seeds:
            h=H[a,s]; end=int(max(h['finish']))+1; ok=np.ones((8,end),bool)
            for i,t in enumerate(h['finish']): ok[i,int(t):]=False
            for e in h['ev']:
                if e[0]=='f': ok[e[2],int(e[1]):int(e[1])+T]=False
            k=ok.sum(0); den.append((k*(k-1)/2).sum())
        R[a]=(num,np.array(den))
    rt=lambda a:R[a][0][IX].sum(1)/R[a][1][IX].sum(1)*100
    print(f'T={T}: '+'; '.join(f'{a} {rt(a)[0]:.3f} ratio {ci(rt(a)/rt("control"),3)}' for a in arms))
print('\nWHERE (all passes, per heat; states of passer+passed: s snow, d down, k fork, r range)')
g=lambda f:{a:cnt(a,lambda h:sum(1 for e in h['ev'] if e[0]=='o' and f(e,h))) for a in arms}
def row(name,v): print(f'| {name} | '+' | '.join(f'{v[a].mean():.2f}' for a in arms)+' | '+' | '.join(f'{a} {diff(v["control"],v[a])}' for a in arms[1:])+' |')
row('both on snow up',g(lambda e,h:e[5]=='ss')); row('a rider down',g(lambda e,h:'d' in e[5])); row('fork involved',g(lambda e,h:'k' in e[5] and 'r' not in e[5] and 'd' not in e[5])); row('range involved',g(lambda e,h:'r' in e[5]))
row('snow, <2 m across',g(lambda e,h:e[5]=='ss' and e[6]<2)); row('snow, >=2 m across',g(lambda e,h:e[5]=='ss' and e[6]>=2))
row('snow, closing <1 m/s',g(lambda e,h:e[5]=='ss' and e[10]<1));row('snow, closing 1-4',g(lambda e,h:e[5]=='ss' and 1<=e[10]<4));row('snow, closing 4+',g(lambda e,h:e[5]=='ss' and e[10]>=4))
cln={a:{s:[x[2] for x in classify(H[a,s],'f') if x[0]>10] for s in seeds} for a in arms}
gc=lambda f:{a:np.array([sum(1 for e in cln[a][s] if f(e,H[a,s])) for s in seeds],float) for a in arms}
print('clean only (no fall by either in 10 s), both on snow:'); 
for t in ('draft','slingshot','undercut','shove','settle','send','block','conserve','recover','charge','ease'):
    v=gc(lambda e,h:e[5]=='ss' and e[7]==t)
    if max(x.mean() for x in v.values())>.1: row('passer tactic '+t,v)
step=250 
L=int(max(e[3] for s in seeds for e in H['control',s]['ev'])//step)+1
print('clean passes (T=10) by 250 m of course, ranges at',H['control',seeds[0]]['ranges'])
for b in range(L): row(f'{b*step}-{b*step+step} m',gc(lambda e,h:int(e[3]//step)==b))
print('all passes by heat time'); 
for b in range(0,8): row(f'{b*15}-{b*15+15} s',g(lambda e,h:int(e[1]//15)==b))
print('\nH2 lanes: held metres share, clean snow passes per km ridden while the passer holds a lane / does not; same as passed rider')
for a in arms:
    if a=='control': continue
    he=cnt(a,lambda h:h['held']);fr=cnt(a,lambda h:h['free'])
    f=lambda i,x:np.array([sum(1 for e in cln[a][s] if e[5]=='ss' and e[i]==x) for s in seeds],float)
    if he.sum()==0: continue
    k=lambda N,D:N[IX].sum(1)/D[IX].sum(1)*1000
    print(f'{a}: held {he.sum()/(he.sum()+fr.sum()):.3f}; passer held {ci(k(f(8,1),he))}, free {ci(k(f(8,0),fr))}; passed held {ci(k(f(9,1),he))}, free {ci(k(f(9,0),fr))}')
f=np.array([sum(1 for e in cln['control'][s] if e[5]=='ss') for s in seeds],float);d=cnt('control',lambda h:h['free']);print('control:',ci(f[IX].sum(1)/d[IX].sum(1)*1000))
print('\nH3 attack decisions by rule tactic: per heat, share replaced, and chance the rider passes someone within 5 s (clean of its own fall in the 5 s)')
ATT=('draft','slingshot','undercut','shove')
for a in ('control','mind','map'):
    if a not in arms: continue
    T={}
    for i,s in enumerate(seeds):
        h=H[a,s]; ps={}
        for e in h['ev']:
            if e[0]=='o': ps.setdefault(e[2],[]).append((e[1],e[4]))
        for t,ri,rule,own,why,ah,gap in h['decisions']:
            if rule not in ATT: key=('-> '+str(own),why)
            else: key=(rule,f'{own}/{why}' if own else 'kept')
            hit=any(t<x<=t+5 for x,_ in ps.get(ri,[])); tg=ah>=0 and any(t<x<=t+5 and y==ah for x,y in ps.get(ri,[]))
            z=T.setdefault(key,np.zeros((n,3))); z[i]+=(1,hit,tg)
    for k,z in sorted(T.items(),key=lambda q:str(q[0])):
        if z[:,0].sum()<20: continue
        print(f'{a} | {k} | {z[:,0].mean():.2f} per heat | pass in 5 s {ci(z[IX,1].sum(1)/np.maximum(1,z[IX,0].sum(1)),3)} | passes the rider ahead {z[:,2].sum()/z[:,0].sum():.3f}')
print('\nH4 spread: gaps between successive riders still racing, by third of the heat')
G={}
for a in arms:
    rows=[]
    for s in seeds:
        h=H[a,s]; m=len(h['samples']); parts=[[],[],[]]; 
        for j,x in enumerate(h['samples']):
            if j<6: continue
            d=np.sort([y[0] for y in x if y[1][0]!='x'])
            if len(d)>1: parts[min(2,int(max(d)/ (km*1000)*3))].extend(np.diff(d))
        al=np.concatenate([np.array(p) for p in parts])
        rows.append([np.median(al),(al<5).mean(),(al<14).mean(),(al<14).sum(),*[np.mean(p) if len(p) else np.nan for p in parts],np.std(h['finish'],ddof=1),np.mean(h['finish'])])
    G[a]=np.array(rows)
for k,nm in enumerate(('median gap m','share <5 m','share <14 m','close pair-seconds <14 m per heat','mean gap third 1','mean gap third 2','mean gap third 3','finish spread s','mean finish s')):
    print(f'| {nm} | '+' | '.join(f'{np.nanmean(G[a][:,k]):.3f}' for a in arms)+' | '+' | '.join(f'{a} {ci(np.nanmean((G[a]-G["control"])[:,k][IX],1),3)}' for a in arms[1:])+' |')
sn=g(lambda e,h:e[5]=='ss'); k=lambda a:sn[a][IX].sum(1)/G[a][:,3][IX].sum(1)
print('snow passes per close pair-second: '+'; '.join(f'{a} {k(a)[0]:.4f} ratio {ci(k(a)/k("control"),3)}' for a in arms))
