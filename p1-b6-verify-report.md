Verdict: pass

# 1. Outcome
Checked b072c81536a0a08be390476a15815e8e8cba371e against BASE 53fa118c0928a57b3c9550d31c4c5a46e5f4d95a.
- With the flag off, every way into a race that I drove requested 0 files under `assets/relate/` and 0 `.wasm`: 19 routes and 8 odd flag spellings. BASE requests 5 on each spelling. [run]
- With the flag on, nothing differs from BASE beyond BASE's own run-to-run noise. Eight deterministic Node heats have equal hashes for intents, events and standings. [run]
- `Glacier-Rush.html` is byte for byte the BASE file (`cmp`, 83,908,283 bytes). [run]
- The new tests fail on BASE for the stated reason, and fail under all four mutations you named. [run]
- No blocker, no should-fix, five notes. The tour's flown landing was not driven (section 7).

# 2. Requirements
| Requirement | State | How I know |
| --- | --- | --- |
| No flag: nothing of Relate requested | built, `src/relate/world.js:102` | request logs [run] |
| Flag on: as before | built | section 5 [run] |
| Offline file has no Relate | built | identical file; `distribution.test.js` passes [run] |
| Size inside budget | built | all JS 578.8 of 581.6 KiB (BASE 578.7); the other three rows equal BASE [run] |
| Unit test both ways, module under test not stubbed | built | `relate-off.test.js`, plus a new test in `relate-world.test.js` [run] |
| Browser check in an existing CI job | built | `smoke` runs it, no workflow change [read]; its command run here [run] |
| Tests fail on BASE | built | unit 1 of 1; browser 4 of 5. The fifth is the flag-on control, meant to pass on both [run] |
| List of what still loads | built | checked on the built files, section 3 |

**Must not change:** `git diff --stat 53fa118 HEAD -- src/main.js docs AGENTS.md CONTRIBUTING.md .github scripts package.json tests/fixtures src/rivals src/assets` prints nothing. The whole diff is the four named files. [run]

**`tests/relate-world.test.js`, BASE against HEAD:** 38 lines with `assert.` become 41, and 10 tests become 11. The only line removed is `globalThis.__RELATE__ = false`. No assertion was removed or weakened. The old set-up would now make every `relateWorld` open null, so the change is needed. I broke what each test names, and every test failed for at least one fault (section 4).

# 3. Request logs [run]
Built bundle under `vite preview`, headless Chromium. "12 s" is race time after the countdown.

**HEAD, no flag, all 0 Relate files and 0 `.wasm`:**
- Stepped with `?e2e`, 12 s: run alone; heats on runs 1 and 13; Pursuit; Show Off; Sprint; Time Challenge; Individual; heat with `?range=1`; heat through rider select and line-up card; range practice; Circuit quarter-final; tour ski leg (Mount Brown, resumed from a saved landing).
- A heat piloted to the finish, then its replay.
- A heat, back to the menu, then a second heat. A heat, then Restart run.
- The page's own frame loop, no hooks, 12 s on the clock: `?run=1&rivals=3` and `?run=13`.
- A new tour flight, 12 s in the air.

**Flag spellings, heat on run 1:**
| Address | BASE | HEAD |
| --- | --- | --- |
| `relate=0`, `relate=`, `relate=true`, `relate=2`, bare `relate` | 5 | 0 |
| `relate=0&relate=1`, `RELATE=1` | 5 | 0 |
| `minds=debug&graphs=debug` without the flag | 5 | 0 |

Only a first value of exactly `1` is on. That rule (`engine.js:8`) is unchanged, and it is what the guides say. The five at BASE are pack, lattice, lanes, course and statements.

**What still loads, from built files outside `assets/relate/`:**
- No Cypher keyword, no `.wasm` or `relate_bg` name, and no statement catalogue. The same keyword search finds 6 files inside `assets/relate/`. [run]
- `execute-*.js` (1.8 KB) is the generic statement runner. It holds no statement. [run]
- `engine-*.js` (99 KB, mostly game code) holds the gateway and the file name of `boot-*.js`. It imports boot only when `enabled` is true. [read]
- The entry holds the names of 15 lazy Relate chunks and the message name `career.counts`. Neither fetches anything with the flag off. [run]
- Baked lines are plain data, and meant to load. [read]

**`tests/distribution.test.js`** catches Relate code in the offline file and a Relate file in the start-up cache. It opens no page, so it cannot catch B6. Only the new tests do.

**Installed page:** `sw.js` lists 214 files at both commits, none under `assets/relate/`. The only related one is `execute-*.js`, which the entry imports. No leak by that door. [run]

# 4. Mutations
**Your four:**
| Fault | Unit tests failing | Browser tests failing |
| --- | --- | --- |
| guard removed | `relate-off` | the 4 no-flag tests (this is BASE) |
| guard after `loadPack` | `relate-off` | the 4 no-flag tests |
| `enabled` always true | `relate-off` | the 4 no-flag tests |
| `enabled` always false | 5 in `relate-world` | the flag-on control, after its 180 s wait |

**Also caught by the two unit files, 13 more:** guard inverted; returns undefined when off; `free()` does not abort a pending open; late world not released; same key reopens; raw world returned; opener called though aborted; failed open kept; no free warning; pack failure silent; engine failure uncaught; engine never asked; earlier open wins.

**Survived, 2:**
- Any `relate=` value counts as on (note 1).
- The caller's abort listener removed from `worldSlot`. The test aborts before the slot opens, so the `signal.aborted` check covers it. BASE has the same gap. I did not prove that the removed line runs in that test.

# 5. Flag on: BASE against HEAD
**Node heats, 8 riders, minds on [run].** Hashes of intents, events and standings are equal in all 8.
| Course, rules, pacing | Seeds | Intents |
| --- | --- | --- |
| Rising Wolf, 3, 30 | 22591 to 22594 | 46, 54, 47, 47 |
| Logan Pass, 2, unpaced | 22591 to 22594 | 11, 53, 36, 2 |

These heats do not go through the changed `open`. The browser heats below do.

**Browser heats to the finish, piloted, `?relate=1` [run].**
| Heat | Relate requests | Events, splits, standings, story | Intents |
| --- | --- | --- | --- |
| `seed=7&rivals=3&run=13` | 30 and 30, same order | equal (396 events) | 8, equal |
| Circuit, seed 22591 | 30 and 30, same order | equal (719) | 0 |
| Circuit, seed 22593 | 30 and 30, same order | equal (713) | 0 |
| `seed=22592&rivals=7&run=13` | 30 and 30, same order | equal (970) | 13, ticks differ by 1 to 3 |

- The last row is not caused by the fix. Three BASE runs of that address also differ from each other (13, 12 and 12 intents; the first at tick 171, 187 and 177), because turns in a page run on wall time. A second HEAD run also gave 12.
- Both Circuit heats had working minds (turns were timed) but no intent took effect, so they say nothing about Circuit intents.
- The monitor's Relate line read "pack in 7744 ms" at BASE and "pack in 7796 ms" at HEAD.
- The only other request that differed was the random title picture.
- Seven web chunks differ after hashes are removed. In five, only minified names changed. The entry gains 4 tokens, which fits the guard. I did not compare the seventh, `calls`, properly: two chunks share that name.

# 6. Cost and hand-off checks
Node 22.24, 4 processors, Chromium 159 (build 1243, linked in place of the pinned 1260). [run]
- **`smoke` job's own command:** HEAD 430 s, 30 pass, 0 fail. BASE 435 s, 25 pass, 0 fail. The five new tests take 101 s together, but the wall time did not grow: test files run side by side and the soak file is probably the longest [inferred]. Far under 30 minutes here; GitHub's runner is not measured.
- **`pnpm format:check`:** clean. `pnpm build` and `pnpm offline`: done.
- **Focused files (8):** 89 pass, 0 fail, 1 todo.
- **Whole unit suite:** 1992 tests, 1990 pass, 0 fail, 1 skipped, 1 todo. I ran it as the project's three shards at once, not as one `pnpm test`, with timing tests held back and run alone afterwards.
- **Timing tests alone:** 12 of 13 passed. The flight-route one failed with `0 !== 195`. My name filter caused it: the test counts plans that the test before it collects. Filtered, it fails at BASE too (3 of 3 each). The whole file passes 3 of 3 at both.
- `git status --short` is empty, the scratch worktrees are removed, and nothing was pushed or posted. No held-out seed was raced.

# Findings
No blocker and no should-fix. I looked for a blocker through every route above, odd flag values, a second race, the service worker, the offline file and the flag-on comparison.

1. **Note.** No test pins what counts as on. With `=== '1'` changed to `!== null` in `engine.js:8`, all 12 unit tests pass. Smallest fix: use `?relate=0&...` as the address in `tests/relate-off.test.js`.
2. **Note.** If Relate were switched off for everyone, the browser control test takes 180 s to say so (`WAIT` in `smoke.e2e.js`). It does fail, and the unit tests fail at once.
3. **Note.** The browser control checks for the pack module, the course pack and the WASM, not for minds or stories. The `field` job's Relate heats would not notice missing minds either, since they require the same standings with Relate on and off. [read]
4. **Note.** `main.js:1789` still calls `open` on every loading screen, now to no effect. This follows your ruling.
5. **Note.** The fixer's report held wherever I checked it. Its 17 Relate files with the flag are the count up to the race. I count 30 requests to the finish because workers ask for some files again and the career store opens at the results.

# 7. Not verified
- A tour flown from take-off to a landing and then skied, in one go. I drove the flight and the ski leg separately. Both reach the same guarded `open`. [read]
- A service worker actually updating from an older version. I compared only what it caches.
- A browser Circuit heat in which an intent took effect.
- Show Off, Sprint, Individual, Time Challenge, practice and the tour were not logged at BASE, only at HEAD.
- WebKit, Firefox, the pinned Chromium 1260, Node 24, GitHub's runners, `pnpm perf`, `test:frames`, `test:career`, `frozen-policies.mjs`. The diff touches no policy or race code.

# 8. For the orchestrator
- Your message says the five new browser tests must fail on BASE. Four do. The fifth is the control, as the fixer's report says.
- Nothing needs the maintainer.
