# Piece A, your point 1: the rule holds on my page

**(a) The first draw of a trace is the first draw of the countdown.** At that point the heat stands at tick 0 with the full 3 s still to count. [run: Rising Wolf, rules 3, seed 1, 30 draws, 5 turns, at 4x and 6x] In all 38 recordings of part 1 the first message is `paddock.riderId` in draw 0, and the Go comes 87 to 90 draws later at 30 draws a second, 178 to 180 at 60.

**(b) No. On my page no message from loading is still open when the race starts, also at 4x.**
- [read] `load()` awaits the world, the minds and the heat graph one after another. `race()` then waits until the client has nothing pending, and only then makes the trace writer and the first draw.
- [run] At 4x and at 6x: 104 messages were sent while loading, none was open when `race()` began, the wait took 0 ms, and none was open when the trace began.
- Every heat now checks this. The measure has a new field, `loading: { open, waited, sent, late, ticks, count }`, and a heat fails if a loading message is open at the first draw, or if the trace does not begin at tick 0 with 3 s to count.

**One warning for proof 2: the game does not give this guarantee [read].** `src/main.js` waits for the terrain and the minds before the countdown, but not for the heat graph (`openHeatSession`) or the world (`relateWorlds.open`). On a slow device either could still be loading at the first draw, so its messages could fall inside the countdown, and the heat graph would start later. I have not seen it happen. It does not break the rule for A's and B's traces, but proof 2 should wait until those graphs are open before its first `advance`, and say so.

Pushed as `2c`-successor of `5c79fbb`: see the branch head of `claude/relate-pace-a`; I will name it with the rest. Your point 2 is done: `pace.spec.js` prints `compareTraces(...).text`. The frame test at 1x and 4x is running now.
