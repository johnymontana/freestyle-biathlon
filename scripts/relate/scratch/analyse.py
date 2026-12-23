#!/usr/bin/env python3
# SCRATCH: python3 -I analyse.py OUT [section...]   sections: outcomes pairs crossings anatomy follow split
import json, sys, glob, os, math, collections
OUT = sys.argv[1]
want = set(sys.argv[2:])
HC = ['rising-wolf', 'numa-woods', 'garden-wall']
GC = ['logan-pass', 'lake-mcdonald']
D = {}
for f in glob.glob(OUT + '/*.jsonl'):
    arm, course, rules, _ = os.path.basename(f).split('.')
    rows = {}
    for l in open(f):
        r = json.loads(l); rows[r['seed']] = r
    D[arm, course, rules] = rows
def T95(n):
    return {1:12.7,2:4.3,3:3.18,5:2.57,10:2.23,20:2.09,30:2.04,39:2.02}.get(n) or (1.96 + 2.4 / max(n, 1))
def ci(x):
    x = [v for v in x if v is not None]; n = len(x)
    if n < 2: return None
    m = sum(x) / n; s = math.sqrt(sum((v - m) ** 2 for v in x) / (n - 1)) / math.sqrt(n)
    return m, m - T95(n - 1) * s, m + T95(n - 1) * s
def show(c, d=2):
    if not c: return 'n/a'
    star = '*' if c[1] > 0 or c[2] < 0 else ' '
    return f'{c[0]:+.{d}f} [{c[1]:+.{d}f}, {c[2]:+.{d}f}]{star}'
def med(x):
    x = sorted(x); n = len(x); return x[n // 2] if n % 2 else (x[n // 2 - 1] + x[n // 2]) / 2
def cause(h, c): return sum(f['cause'] == c for f in h['falls'])
M = {
 'falls': lambda h: len(h['falls']), 'tree': lambda h: cause(h, 'tree'), 'knock': lambda h: cause(h, 'knockdown'),
 'balance': lambda h: cause(h, 'balance'), 'landing': lambda h: cause(h, 'landing'),
 'mean s': lambda h: sum(r['time'] for r in h['riders']) / 8, 'median s': lambda h: med([r['time'] for r in h['riders']]),
 'win s': lambda h: min(r['time'] for r in h['riders']),
 'ot/km': lambda h: h['overtakes'] / h['km'], 'short': lambda h: sum(r['short'] for r in h['riders']), 'shoves': lambda h: h['shoves'],
 'ice cells': lambda h: sum(r['n']['ice'] for r in h['riders']), 'well cells': lambda h: sum(r['n']['well'] for r in h['riders']),
}
arms = [a for a in ['control','ctl-noice','ctl-nowell','ctl-nopowder','ctl-notrees','noroutes','none','public','full','oracle','trees','oracletrees','true','public-path','trees-path','oracle-path','oracletrees-path','true-path','public-blindfold','full-blindfold','oracle-blindfold','ctl-centre','ctl-dodge-known','ctl-dodge-sight','ctl-dodge-heard','ctl-dodge-saw','notrials','noroutes-notrials','full-centre','noroutes-centre','public-notrials','true-notrials','full-dodge'] if any(k[0] == a for k in D)]
def sec(n): return not want or n in want
if sec('outcomes'):
    print('\n# Outcomes per heat (mean)')
    print('course rules arm n ' + ' | '.join(M))
    for c in HC + GC:
        for ru in '32':
            for a in arms:
                h = list(D.get((a, c, ru), {}).values())
                if h: print(c, ru, a.ljust(17), len(h), ' | '.join(f'{sum(f(x) for x in h)/len(h):.2f}' for f in M.values()))
def paired(a, b, cells, f):
    out = []
    for c, ru in cells:
        A, B = D.get((a, c, ru), {}), D.get((b, c, ru), {})
        for s in sorted(A.keys() & B.keys()): out.append(f(A[s]) - f(B[s]))
    return out
def seedmean(a, b, cells, f):
    # the seed is the unit when cells are pooled
    by = collections.defaultdict(list)
    for c, ru in cells:
        A, B = D.get((a, c, ru), {}), D.get((b, c, ru), {})
        for s in A.keys() & B.keys(): by[s].append(f(A[s]) - f(B[s]))
    n = max((len(v) for v in by.values()), default=0)
    return [sum(v) / n for v in by.values() if len(v) == n], n
if sec('pairs'):
    print('\n# Paired differences per heat, 95% intervals (* excludes zero)')
    P = [(a, 'control') for a in arms if a.startswith('ctl')] + [('full','control'),('full','noroutes'),('public','noroutes'),('none','noroutes'),('public','none'),('oracle','none'),('full','public'),('oracle','public'),('trees','public'),('oracletrees','public'),('oracletrees','trees'),('true','public'),('true','trees'),('true-path','public-path'),('true-path','true'),('oracle','full'),
         ('public-path','public'),('trees-path','public-path'),('oracle-path','public-path'),('oracletrees-path','public-path'),('oracletrees-path','trees-path'),('public-blindfold','public'),('full-blindfold','public-blindfold'),('oracle-blindfold','public-blindfold'),('full','full-blindfold'),('oracle','oracle-blindfold'),('ctl-dodge-heard','ctl-dodge-sight'),('notrials','full'),('noroutes-notrials','noroutes'),('noroutes-notrials','control'),('notrials','noroutes-notrials'),('notrials','control'),('full-centre','full'),('full-centre','control'),('noroutes-centre','noroutes'),('full-centre','noroutes-centre'),('public-notrials','noroutes-notrials'),('notrials','public-notrials'),('true-notrials','public-notrials'),('full-dodge','full')]
    keys = ['falls','tree','knock','balance','mean s','median s','win s','ot/km','short','ice cells','well cells']
    P += [(a,'noroutes-notrials') for a in ()]
    for a, b in P:
        cells = [(c, r) for c in HC for r in '32' if (a, c, r) in D and (b, c, r) in D]
        if not cells: continue
        print(f'\n## {a} minus {b}')
        for k in keys:
            sm, n = seedmean(a, b, cells, M[k])
            print(f'  {k.ljust(10)} pooled over {n} cells {show(ci(sm))}  || ' + '  '.join(f'{c[:4]}{r} {show(ci(paired(a, b, [(c, r)], M[k])))}' for c, r in cells if k in ('falls','tree','mean s')))
    for c in GC:
        for r in '32':
            for a, b in [('full','control'),('full','noroutes'),('noroutes','control')]:
                if (a, c, r) in D and (b, c, r) in D:
                    print(f'{c} {r} {a}-{b}: ' + '; '.join(f'{k} {show(ci(paired(a, b, [(c, r)], M[k])))}' for k in ['falls','knock','balance','mean s','ot/km','shoves','short']))
if sec('crossings'):
    print('\n# Crossings in control heats against clean cells at the same station band and speed')
    # row: rider st lane v ice well pow mog cause t60 fell dv
    def kindof(r):
        if r[5] > 0.2: return 'well'
        if r[4] > 0.3: return 'ice'
        return 'clean'
    def matched(rows, what, val, ok=lambda r: True, vb=3.0, sb=1):
        S = collections.defaultdict(lambda: ([], []))
        for key, r in rows:
            k = kindof(r)
            if k not in (what, 'clean') or not ok(r): continue
            S[key[0], key[1], r[1] // sb, int(r[3] // vb)][k == what].append(r)
        num = w = 0; n1 = 0; base = 0
        for c0, c1 in S.values():
            if c0 and c1:
                q = len(c0) * len(c1) / (len(c0) + len(c1))
                m0 = sum(map(val, c0)) / len(c0); m1 = sum(map(val, c1)) / len(c1)
                num += q * (m1 - m0); base += q * m0; w += q; n1 += len(c1)
        return (num / w, base / w, n1) if w else (None, None, 0)
    def boot(cells, what, val, **k):
        import random
        rng = random.Random(1)
        by = {(c, r, s): [((c, r), row) for row in h['rows']] for c, r in cells for s, h in D['control', c, r].items() if 'rows' in h}
        full = matched([x for v in by.values() for x in v], what, val, **k)
        if full[0] is None: return 'n/a'
        ks = list(by); vals = []
        for _ in range(60):
            pick = [rng.choice(ks) for _ in ks]
            v = matched([x for p in pick for x in by[p]], what, val, **k)[0]
            if v is not None: vals.append(v)
        vals.sort()
        return f'{full[1]:.4f} -> {full[1]+full[0]:.4f}, difference {full[0]:+.4f} [{vals[int(.025*len(vals))]:+.4f}, {vals[int(.975*len(vals))-1]:+.4f}] n={full[2]}'
    for c in HC + ['all']:
        for ru in '32':
            cells = [(x, ru) for x in (HC if c == 'all' else [c]) if ('control', x, ru) in D]
            if not cells: continue
            raw = collections.Counter(); fl = collections.defaultdict(collections.Counter)
            for x in cells:
                for h in D['control', x[0], x[1]].values():
                    for r in h.get('rows', []): raw[kindof(r)] += 1; fl[kindof(r)][r[8]] += 1
            print(f'\n{c} rules {ru}: crossings {dict(raw)}; raw fall within 2 s: ' + '; '.join(f'{k} {100*(1-fl[k][0]/raw[k]):.1f}% {({a:b for a,b in fl[k].items() if a})}' for k in raw))
            for what in ('ice', 'well'):
                print(f'  {what}: any fall in 2 s   {boot(cells, what, lambda r: r[8] != 0)}')
                print(f'  {what}: tree fall in 2 s  {boot(cells, what, lambda r: r[8] == "tree")}')
                print(f'  {what}: other fall in 2 s {boot(cells, what, lambda r: r[8] not in (0, "tree"))}')
                print(f'  {what}: s over next 60 m, all        {boot(cells, what, lambda r: r[9], ok=lambda r: r[9] is not None)}')
                print(f'  {what}: s over next 60 m, no fall    {boot(cells, what, lambda r: r[9], ok=lambda r: r[9] is not None and not r[10])}')
def share(fs, g):
    n = len(fs); return f'{100*sum(1 for f in fs if g(f))/n:.0f}%' if n else '-'
AIM = {'draft','slingshot','undercut','block','recover'}
if sec('anatomy'):
    print('\n# Anatomy of falls, seeds 1-30')
    for c in HC + GC:
        for ru in '32':
            for a in ['control','noroutes','public','full','oracle','oracletrees','trees']:
                R = D.get((a, c, ru))
                if not R: continue
                if c in HC and a not in ('control', 'full', 'noroutes', 'oracletrees'): continue
                hs = [R[s] for s in R if s <= 30]; F = [f for h in hs for f in h['falls']]
                if not hs: continue
                cs = collections.Counter(f['cause'] for f in F)
                print(f'\n{c} rules {ru} {a}: {len(hs)} heats, {len(F)/len(hs):.2f} falls a heat, ' + ', '.join(f'{k} {v/len(hs):.2f}' for k, v in cs.most_common()))
                for k in cs:
                    G = [f for f in F if f['cause'] == k]
                    p = [f for f in G if f['line'] < 0]
                    av = lambda key: f"{med([abs(f[key]) for f in p if f[key] is not None] or [0]):.1f}"
                    print(f"  {k.ljust(9)} n={len(G)} piste {share(G, lambda f: f['line']<0)} shortcut {share(G, lambda f: f['kind']=='shortcut')} air-branch {share(G, lambda f: f['kind']=='air')} | airborne in 2s {share(G, lambda f: f['air'])} contact in 2s {share(G, lambda f: f['touch'])} ice in 30m {share(G, lambda f: f['ice'])} well {share(G, lambda f: f['well'])} | off groomed/centre at 0/1/2 s {av('g0')}/{av('g1')}/{av('g2')} m, off own baked line {av('o0')}/{av('o1')}/{av('o2')} | tactic 1 s before: " + ', '.join(f'{t} {100*n/len(G):.0f}%' for t, n in collections.Counter(f['tac1'] for f in G).most_common(6)) + ' | intent 1 s before: ' + ', '.join(f'{t} {100*n/len(G):.0f}%' for t, n in collections.Counter(f['it1'] for f in G).most_common(5)) + f" | gate within 30 m {share(G, lambda f: f['gate'])}, fork approach {share(G, lambda f: f['fork'])}")
                    if k == 'tree':
                        t = [f['tree'] for f in G if f['tree']]; s = sorted(x['seen'] for x in t if x['seen'] is not None)
                        if s:
                            q = lambda p: s[min(len(s) - 1, int(p * len(s)))]
                            print(f"    tree found {len(t)} of {len(G)}, seen {len(s)}; in sight s: p10 {q(.1):.2f} p50 {q(.5):.2f} p90 {q(.9):.2f}; own baked line within 0.8 m of the trunk {100*sum(abs(x['line'])<.8 for x in t)/len(t):.0f}%, within 2 m {100*sum(abs(x['line'])<2 for x in t)/len(t):.0f}%; plan within 1.3 m of the trunk " + (f"{100*sum(x['plan'] is not None and abs(x['plan'])<1.3 for x in t)/len(t):.0f}%"))
                        trees = collections.Counter((x['d'], x['x']) for x in t)
                        print('    trees hit most: ' + ', '.join(f'{d:.0f} m/{x:+.1f} m x{n}' for (d, x), n in trees.most_common(5)) + f"; top 3 take {100*sum(n for _, n in trees.most_common(3))/max(1,len(t)):.0f}%")
                    if k == 'knockdown':
                        print(f"    victim airborne/landed in 2 s {share(G, lambda f: f['air'])}, balance < 0.35 before {share(G, lambda f: f['bal']<.35)}")
                n = collections.Counter()
                for h in hs:
                    for r in h['riders']:
                        for kk, v in r['n'].items(): n[kk] += v
                print(f"  field: riders within 20 m {n['nearSum']/n['ticks']:.2f}, side by side in shove reach {100*n['side1']/n['ticks']:.2f}% of ticks; shoves {sum(h['shoves'] for h in hs)/len(hs):.1f}, bumps {sum(h['bumps'] for h in hs)/len(hs):.1f}, knockdowns {sum(h['downs'] for h in hs)/len(hs):.2f}; spread first-last {sum(max(r['time'] for r in h['riders'])-min(r['time'] for r in h['riders']) for h in hs)/len(hs):.1f} s")
if sec('follow'):
    print('\n# Plan following and what knowledge changes')
    for a in arms:
        for ru in '32':
            for c in HC:
                R = D.get((a, c, ru))
                if not R or a.startswith('c') : continue
                n = collections.Counter()
                for h in R.values():
                    for r in h['riders']:
                        for k, v in r['n'].items(): n[k] += v
                p = lambda x, y: f'{100*x/y:.0f}%' if y else '-'
                H = n['ice'] + n['well']
                print(f"{a} {c} {ru}: on planned lane {p(n['onPlan'],n['planTicks'])}, within one {p(n['within1'],n['planTicks'])}; plan wants a move {p(n['wantMove'],n['planTicks'])} of ticks, of those a map intent is held {p(n['wantMoveMap'],n['wantMove'])}, a tactic aims elsewhere {p(n['wantMoveAim'],n['wantMove'])}; hazard cells ridden {H/len(R):.1f} a heat of {n['cells']/len(R):.0f}; believed at 0.3+ {p(n['knownCross'],H)}: plan went round {p(n['planAvoided'],n['knownCross'])} (tactic aiming {p(n['dodgedAim'],n['planAvoided'])}, map intent held {p(n['dodgedMap'],n['planAvoided'])}), plan went through {p(n['planThrough'],n['knownCross'])}, no plan {p(n['noPlan'],n['knownCross'])}; replans {n['replans']}: knowledge changes path {p(n['diffPath'],n['replans'])}, within 4 st {p(n['diffNear'],n['replans'])}, first step {p(n['diffStep'],n['replans'])}; public path meets a hazard in 4 st {p(n['pubAny4'],n['replans'])}, within a lane {p(n['pubNear4'],n['replans'])}; hazard steps in 200 m {n['pubHaz20']/max(1,n['replans']):.2f} -> {n['ownHaz20']/max(1,n['replans']):.2f}")
if sec('split'):
    print('\n# The same rider with and without the knowledge, in swapped heats')
    K = {'place': lambda r: r['place'], 'time s': lambda r: r['time'], 'falls': lambda r: r['falls'], 'tree falls': lambda r: r['tree'], 'passes net': lambda r: r['made'] - r['lost'], 'shortcuts': lambda r: r['short']}
    for A, B in [('splitA','splitB'),('treeA','treeB'),('trueA','trueB'),('ctl-shortA','ctl-shortB'),('ctl-airA','ctl-airB')]:
        for ru in '32':
            by = collections.defaultdict(lambda: collections.defaultdict(list)); n = 0
            for c in HC:
                x, y = D.get((A, c, ru), {}), D.get((B, c, ru), {})
                for s in x.keys() & y.keys():
                    p = {r['id']: r for r in x[s]['riders']}; q = {r['id']: r for r in y[s]['riders']}
                    for i in p:
                        w, o = (p[i], q[i]) if p[i]['know'] else (q[i], p[i])
                        assert w['know'] and not o['know']
                        for k, f in K.items(): by[k][c].append(((c, s), f(w) - f(o))); n += 1
            if not n: continue
            print(f'{A[:-1]} rules {ru}')
            for k in K:
                def cl(L):  # the heat pair is the cluster: eight riders share it
                    g = collections.defaultdict(list)
                    for key, v in L: g[key].append(v)
                    return ci([sum(v) / len(v) for v in g.values()])
                L = [x for c in HC for x in by[k][c]]
                print(f"  {k.ljust(11)} all {show(cl(L), 3)} by rider-seed {show(ci([v for _, v in L]), 3)} | " + ' '.join(f'{c[:4]} {show(cl(by[k][c]), 3)}' for c in HC if by[k][c]))

if sec('repeat'):
    print('\n# Tree falls at a trunk another rider has already hit in the same heat')
    for a in ['control', 'full', 'public', 'oracletrees']:
        for ru in '32':
            for c in HC:
                R = D.get((a, c, ru))
                if not R: continue
                n = rep = wit = 0
                for h in R.values():
                    F = sorted([f for f in h['falls'] if f['cause'] == 'tree' and f['tree']], key=lambda f: f['t'])
                    for i, f in enumerate(F):
                        n += 1
                        e = [g for g in F[:i] if g['tree']['d'] == f['tree']['d'] and g['tree']['x'] == f['tree']['x'] and g['rider'] != f['rider']]
                        rep += bool(e)
                        wit += any(0.7 < f['t'] - g['t'] < 3 for g in e)
                print(f'{a} {c} {ru}: {n} tree falls, {100*rep/max(1,n):.0f}% at a trunk already hit, {100*wit/max(1,n):.0f}% within 0.7 to 3 s of it')
