**Shown by:** the timing file, with and without processor load. No rider notices.

### (f) Two Medicine under rules 3

**The cause.** Three facts, each new to this survey:

1. *Nearly all the extra falls are inside the last shortcut.* The mind has 50 more falls in 100 heats. 49 are balance falls there, and 42 of those are a rider's second or later fall in it **[rows]**.
2. *Fallen riders are not failing to get back. They hold their distance.* They fall 2.5 to 4.5 m out, always on the right, every 1.32 s (median) **[rows]**. That is the 0.5 s before a reset plus 0.8 s of protection (`race.js` `wipeout`) **[code]**: they fall again as soon as they can.
3. *They are aiming there.* On this fork the fast and safe baked lines sit at +2.0 m for its whole length, the show line for 86% of it. The strip is 2.2 m (`speed.js` `branch`). Each rider adds a fixed lane of up to 1.6 m and a wobble (`policy.js` `LANE_SPREAD`; `follow.js` `aim`) **[code]**. On Bowman Lake and Reynolds Creek all the falls are on the baked side too. Not everywhere: Piegan Shoulder's are on both sides, and on Mount Brown 94 to 99% are on the fast line's side while the safe line mostly runs on the other. There the fast line itself reaches +4 m, outside the strip, for 21% of the shortcut **[rows], [code]**. [corrected by the checker]

So the rider does not try to get back, which corrects code.md's account. The baked offset is not the only condition: Many Glacier and Hidden Lake have it with few or no such falls, and I did not find out why.

**Why the mind has more.** Probably luck in which riders draw a wide lane. Anything that changes the race earlier reshuffles those draws **[inferred]**. Under rules 2 the same shortcut gives the mind 24 *fewer* falls **[rows]**. It was one of 56 checks **[report]**.

**The size of the trap.** Repeat falls in shortcuts, control, rules 3 **[rows]**:

| Course | Repeat falls / all falls, 100 heats |
|---|---|
| Reynolds Creek | 783 / 1,297 (60%) |
| Bowman Lake | 412 / 795 (52%) |
| Mount Brown | 418 / 910 (46%) |
| Piegan Shoulder | 149 / 465 (32%) |
| Two Medicine | 209 / 719 (29%) |
| Many Glacier, Hidden Lake, Iceberg Lake, Josephine Bowl | 6 or fewer |

