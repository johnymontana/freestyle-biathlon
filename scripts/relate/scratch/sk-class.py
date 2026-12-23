# SCRATCH (skeptic): own classification from the brief's words. python3 -I sk-class.py mine|analyst COURSE RULES
import json,glob,sys,numpy as np
src,c,r=sys.argv[1:4];S0='/tmp/claude-0/s/622987752893/scratchpad/p1b/'
rng=np.random.default_rng(99);H={}
if src in('mine','both'):
    for p in glob.glob(S0+'an-overtakes-skeptic-data/*.jsonl'):
        if 'smoke' in p or p.endswith('p30.jsonl')!=(len(sys.argv)>4): continue
        for l in open(p):
            h=json.loads(l)
            if h['course']==c and h['rules']==r: H[h['arm'],h['seed']]=dict(km=h['km'],fin=h['finish'],ids=h['ids'],ev=[(e[0],e[1],h['ids'].index(e[2]),h['ids'].index(e[3]) if e[0]=='overtake' else e[3],e[5]) for e in h['ev']])
if src in('analyst','both'):
    N={'f':'fall','m':'miss','g':'gate-miss','o':'overtake'};R={'control':'v2','map':'mapoff','supp20':'prevA','supp20b':'prevB','supp20c':'prevC','supp40':'prev40'}
    for p in glob.glob(S0+f'an-overtakes-data/*-r{r}-*.jsonl'):
        for l in open(p):
            try: h=json.loads(l)
            except ValueError: continue
            if h['course']==c: H[R.get(h['arm'],h['arm']),h['seed']]=dict(km=h['km'],fin=h['finish'],ids=h['ids'],ev=[(N[e[0]],e[1],e[2],e[4] if e[0]=='o' else e[4] if e[0]=='f' else None,e[5] if e[0]=='o' else '') for e in h['ev']])
arms=[a for a in('v2','mind','mapoff','prevA','prevB','prevC','prev40','add3') if any(k[0]==a for k in H)]
seeds=sorted(s for a,s in H if a=='v2' and all((b,s) in H for b in arms if b in('v2','mind','mapoff','prevA') )); arms=[a for a in arms if all((a,s) in H for s in seeds)]
n=len(seeds);km=H['v2',seeds[0]]['km'];print(f'== {src} {c} r{r}: {n} seeds {seeds[0]}-{seeds[-1]} km {km} arms {arms}; unfinished riders {sum(None in H[a,s]["fin"] for a in arms for s in seeds)}')
I=np.vstack([np.arange(n),rng.integers(0,n,(5000,n))])
ci=lambda v,k=3:f'%.{k}f (%.{k}f, %.{k}f)'%(v[0],*np.percentile(v[1:],[2.5,97.5]))
# definitions. linked(h) -> list of booleans, one per overtake
def window(kinds,T,who='either'):
    def f(h):
        bad=[(e[1],e[2]) for e in h['ev'] if e[0] in kinds]
        return [any(0<=e[1]-t<=T and x in({'either':(e[2],e[3]),'passed':(e[3],),'passer':(e[2],)}[who]) for t,x in bad) for e in h['ev'] if e[0]=='overtake']
    return f
def order(kinds,chain=False):
    # A is passed by B. Linked when A erred since A last got ahead of B (or since the start when it has led all along).
    # A pass back is linked when the lead it takes away came from a pass of that kind (chain: from any linked pass).
    def f(h):
        err={};lead={};out=[]
        for k,t,x,y,_ in h['ev']:
            if k in kinds: err.setdefault(x,[]).append(t)
            if k!='overtake': continue
            B,A=x,y; p=frozenset((A,B)); since,by=lead.get(p,(0,False))
            own=any(since<=q<=t for q in err.get(A,[])); link=own or by
            out.append(link); lead[p]=(t,link if chain else own)
        return out
    return f
F=('fall',);G=('fall','gate-miss');M=('fall','miss');Z=('fall','miss','gate-miss')
DEF={f'fall {T}s':window(F,T) for T in(2,5,10,20,40)}
DEF|={'fall 10s passed rider only':window(F,10,'passed'),'fall 20s passed rider only':window(F,20,'passed'),'fall order':order(F),'fall order chained':order(F,True)}
DEF|={f'fall+gate {T}s':window(G,T) for T in(5,10,20,40)};DEF['fall+gate order']=order(G)
DEF|={'fall+shot 5s (b)':window(M,5),'fall+shot 10s':window(M,10),'fall+shot order':order(M),'all three 10s':window(Z,10),'all three order':order(Z)}
cnt=lambda a,k:np.array([sum(e[0]==k for e in H[a,s]['ev']) for s in seeds],float)
fa={a:cnt(a,'fall') for a in arms};ot={a:cnt(a,'overtake') for a in arms}
for a in arms: print(f"{a}: falls {fa[a].mean():.2f} gate-miss {cnt(a,'gate-miss').mean():.2f} shots missed {cnt(a,'miss').mean():.2f} overtakes {ot[a].mean():.2f} | falls-c {ci((fa[a]-fa['v2'])[I].mean(1),2)} overtakes-c {ci((ot[a]-ot['v2'])[I].mean(1),2)} ratio {ci(ot[a][I].sum(1)/ot['v2'][I].sum(1))}")
CL={}
print('definition | linked share of control passes | clean/km control, mind | clean ratio: '+', '.join(arms[1:]))
for d,f in DEF.items():
    CL[d]={a:np.array([sum(not x for x in f(H[a,s])) for s in seeds],float) for a in arms};q=CL[d]
    print(f"{d} | {1-q['v2'].sum()/ot['v2'].sum():.2f} | {q['v2'].mean()/km:.1f} {q['mind'].mean()/km:.1f} | "+' | '.join(ci(q[a][I].sum(1)/q['v2'][I].sum(1)) for a in arms[1:]))
# exposure: share of race time within T s after some rider's fall; share of rider-time and of pair-time near a fall of the pair
print('\nexposure to falls: T | share of heat time (any rider) | share of pair time (either of the pair) | linked share of passes | passes per linked pair-s / per clean pair-s')
RATE={}
for T in(5,10,20,40):
    E={}
    for a in arms:
        Q=[]
        for s in seeds:
            h=H[a,s];dt=.25;m=int(max(h['fin'])/dt)+1;t=np.arange(m)*dt;near=np.zeros((8,m),bool)
            for e in h['ev']:
                if e[0]=='fall': near[e[2]]|=(t>=e[1])&(t<=e[1]+T)
            up=t[None]<=np.array(h['fin'])[:,None]; a1=near.any(0).mean(); k=up.sum(0);clean=(up&~near).sum(0)
            tot=(k*(k-1)/2).sum()*dt;cl=(clean*(clean-1)/2).sum()*dt; Q.append((a1,tot,cl))
        E[a]=np.array(Q)
    cl=CL.get(f'fall {T}s');v=E['v2']
    li=(ot['v2']-cl['v2']).sum()/(v[:,1]-v[:,2]).sum();cr=cl['v2'].sum()/v[:,2].sum()
    print(f"{T} | {v[:,0].mean():.2f} | {1-v[:,2].sum()/v[:,1].sum():.2f} | {1-cl['v2'].sum()/ot['v2'].sum():.2f} | {li:.4f} {cr:.4f} ({li/cr:.2f}x) || clean passes per clean pair-second, ratio to control: "+'; '.join(a+' '+ci((cl[a][I].sum(1)/E[a][:,2][I].sum(1))/(cl['v2'][I].sum(1)/v[:,2][I].sum(1))) for a in arms[1:]))
# causal slope
pr=[a for a in arms if a.startswith('prev')]
def causal(L,sgn=1):
    dF=sum(fa[a]-fa['v2'] for a in L)[I].mean(1);dO=sum(ot[a]-ot['v2'] for a in L)[I].mean(1);return dO/dF
if pr:
    b=causal(pr);print('\novertakes per fall removed',pr,ci(b,2))
    if 'add3' in arms:
        print('overtakes per fall added',ci(causal(['add3']),2)); dF=(sum(fa[a]-fa['v2'] for a in pr)-(fa['add3']-fa['v2']))[I].mean(1);dO=(sum(ot[a]-ot['v2'] for a in pr)-(ot['add3']-ot['v2']))[I].mean(1);b=dO/dF;print('both together',ci(b,2))
    dm=(fa['mind']-fa['v2'])[I].mean(1);dt=(ot['mind']-ot['v2'])[I].mean(1);print('mind: explained by falls',ci(b*dm,2),'of',ci(dt,2),'left',ci(dt-b*dm,2))
if 'mapoff' in arms: print('routes on minus off: falls',ci((fa['mind']-fa['mapoff'])[I].mean(1),2),'overtakes',ci((ot['mind']-ot['mapoff'])[I].mean(1),2))
# judging: chance to pass at 400 seeds; dull = one clean (10 s) pass in ten removed for (a), one in ten of the measure's own passes otherwise
print('\njudging at 400 seeds: measure | mind ratio, pass% plug-in, pass% allowing for not knowing the true ratio | fall-less field as is / made duller: pass%')
J=rng.integers(0,n,(4000,400));own=rng.integers(0,n,(4000,n));J2=np.take_along_axis(own,rng.integers(0,n,(4000,400)),1)
ALL={'(a) all':ot,'(b)':CL['fall+shot 5s (b)'],'(c) 10s':CL['fall 10s'],'(c) 20s':CL['fall 20s'],'(c) order':CL['fall order']}
for m,q in ALL.items():
    p=lambda x,K:(x[K].sum(1)/q['v2'][K].sum(1)>=.95).mean()*100
    dull=lambda a:q[a]-rng.binomial((CL['fall 10s'][a] if m=='(a) all' else q[a]).astype(int),.1)
    lvl=dull('v2')
    print(f"{m} | {q['mind'].sum()/q['v2'].sum():.3f} {p(q['mind'],J):.0f}% {p(q['mind'],J2):.0f}% | level control duller {lvl.sum()/q['v2'].sum():.3f} {p(lvl,J):.0f}% | "+' ; '.join(f"{a} {q[a].sum()/q['v2'].sum():.3f} {p(q[a],J):.0f}% -> {dull(a).sum()/q['v2'].sum():.3f} {p(dull(a),J):.0f}%" for a in pr))
