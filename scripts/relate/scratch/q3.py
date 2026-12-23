# SCRATCH (analysis O): the saved arms, both blocks. Overtakes and falls per heat, arm minus control, and feature on minus off.
import re
src=open(__file__.replace('q3','q1')).read(); exec(src[:src.index("print('\\nQ1")])
X200=rng.integers(0,200,(4000,200)); IX=np.vstack([np.arange(200),X200])
for c in C:
  for r in '23':
    for fs in (['unpaced'],FPS):
      g=lambda a:np.concatenate([np.mean([D[r,f,b][c,a] for f in fs],0) for b in('1','931001')])
      v=g('v2'); m=g('mind'); lab=fs[0] if len(fs)==1 else 'mean of 3'
      cell=lambda d,k,w=1:q(d[:,k][IX].mean(1)*w)
      for a in('mind','map','knowledge','payoffs','what-if'):
        x=g(a); print(f'| {c} | {r} | {lab} | {a if a=="mind" else a+" off"} | minus control: falls {cell(x-v,0)} ot {cell(x-v,1,KM[c])} snow ot {cell(x-v,9)} range ot {cell(x-v,5)} shortcuts {cell(x-v,7)}'+('' if a=='mind' else f' | on minus off: falls {cell(m-x,0)} ot {cell(m-x,1,KM[c])}')+' |')
