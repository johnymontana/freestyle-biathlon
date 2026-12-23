# SCRATCH: python3 -I forkworth.py OUT   what taking a fork is worth, by kind of rider (swapped halves)
import json,sys,os,collections,math
O=sys.argv[1]
def ci(x):
    n=len(x)
    if n<3: return 'n/a'
    m=sum(x)/n; s=math.sqrt(sum((v-m)**2 for v in x)/(n-1)/n); return f'{m:+.2f} [{m-2*s:+.2f}, {m+2*s:+.2f}] n={n}'
for k in ['short','air']:
  for c in ['rising-wolf','numa-woods','garden-wall','logan-pass','lake-mcdonald']:
    f=[f'{O}/ctl-{k}{x}.{c}.3.jsonl' for x in 'AB']
    if not all(map(os.path.exists,f)): continue
    A,B=[{json.loads(l)['seed']:json.loads(l) for l in open(p)} for p in f]
    D=[]
    for s in A.keys()&B.keys():
      p={r['id']:r for r in A[s]['riders']}; q={r['id']:r for r in B[s]['riders']}
      for i in p:
        w,o=(p[i],q[i]) if p[i]['know'] else (q[i],p[i])
        D.append((w['risk'],w['skill'],w['time']-o['time'],i,w['short']-o['short'],w['falls']-o['falls']))
    print(f'{c} {k}: take minus refuse, s: all {ci([d[2] for d in D])}; risk<0.4 {ci([d[2] for d in D if d[0]<.4])}; 0.4-0.7 {ci([d[2] for d in D if .4<=d[0]<.7])}; >=0.7 {ci([d[2] for d in D if d[0]>=.7])}; skill<0.65 {ci([d[2] for d in D if d[1]<.65])}; >=0.65 {ci([d[2] for d in D if d[1]>=.65])}')
    by=collections.defaultdict(list)
    for d in D: by[d[3]].append(d[2])
    m=sorted((sum(v)/len(v),i,len(v)) for i,v in by.items() if len(v)>=8)
    print('   riders for whom refusing is quicker on average:',sum(x[0]>0 for x in m),'of',len(m),'; range',[f'{x[0]:+.1f}' for x in (m[0],m[-1])] if m else '')
