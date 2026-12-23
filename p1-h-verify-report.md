**PASS WITH FINDINGS** (no blocker). Piece H, package 1.

HEAD cd245e2bfb820881931e9354eac611399afdca3d, BASE 53fa118c. 4-core cloud VM, Node 22.24 and 24.24. My timings are indicative only; M1 to M4 still need GitHub's run on the merged commit.

- The game is unchanged: `dist/` and `Glacier-Rush.html` are byte-identical at HEAD and BASE [run]. No limit was raised and no assertion removed.
- 4x, worker slowed, 2 samples at HEAD: 720 turns, 0 late, 0 missed, 525 of 525 records committed (195 empty turns left out), page 0.5 / 3.2 ms [run].
- The 1x countdown failure is caused by a browser launch flag, not by slow hardware or by this branch. I reproduced it and switched it off.
- The builder's frame figures were very probably taken without that flag [inferred], so they are not comparable with GitHub's.
- Item 1 (timeouts at most double the base): cannot be told from samples this size.

## 1. Requirements

| | State | How shown |
|---|---|---|
| H1, H2 | built | All nine names are checked; none of the old checks is gone [run, read] |
| H3 | built | Forced in: `holds.js` fails at `mind.trunkKey`, `capture.js` at `capture.intentSeq`. The BASE offline test passes on both faults. All nine names survive minifying [run] |
| H4 | built | The four tree names are only in `relate/shortcut-tPLqWGWu.js`; the capture names are in no chunk [run] |
| H5 | **part missing** | Sizes match mine at HEAD and 41bbd43 (all JS 578.7 and 578.0 KiB). The report never says whether dead code could come out (S1) |
| H6 | built | Budget file unchanged, nothing exceeded [run] |
| H7 | built, figures doubtful | Runs, base and "local" label are given; see S2 |
| H8, H9 | built, one figure unreliable | Reads, timeouts, retries and strikes agree with the older lines in my 1x run and all four 4x samples. A retry is recognised by the same `params` object being sent again; only one turn reads at a time, so I found nothing else that could be taken for one [read]. "Before reaching" comes from 50 m splits, not messages (S3) |
| H10 | built | No new assertion in the frame check; texts say "diagnostics, not effects" |
| H11 | built | Figures are copied before the heat log is saved. The moved assertions keep text and limits. A log that cannot be saved fails nothing [run]. See N1, N2 |
| H12 | built | The report says the bar was not cleanly met, tuned nothing and describes `mind.holds`. One sentence overstates (S4) |
| H13 | honestly "not shown" | My one 4x case: the first wide read took 13.2 ms, the slowest of 3 (median 7.5) |
| H14 | built | My scratch build, 1x: all of `perceive` 34 µs a turn (343 turns), `heldSteer` 9 µs a call (33 calls). No timing code in `src/` |
| H15 | built | Node 24: passes. First heat 8.5 MiB; passes 12.1, 0, 0 with history and 12.3, 2.4, 0 without. Strikes per heat equal the builder's exactly |
| H16 | built | 76 s raced, 316 turns, no console error; Relate line "0.20 ms Relate per frame · pack in 4561 ms" [run] |
| H17 | built | My 2nd heat gave 4 rows, the same four as `treeLog`. Strikes precede decisions and were in view. Kestrel Abara's second decision came about when she passed the tree; the tool does not say so |
| H18 | built | Logan Pass (31 s) and the offline file with network off (21 s): no errors, no outside requests [run] |
| H19, H20 | built | Defaults match `openMinds`; the game passes none of the options. The piece G placeholder is an HTML comment |
| H21, H23 | built | Nothing false found in README, gameplay or balance. Wording rules kept |
| H22 | right as left | The builder's proposed `AGENTS.md` sentence **is true** of `frame()`, `pace()` and `scheduler.js` [read]. Precisely: a turn parked on a twice-timed-out write does not block another |
| H24 | built | Format clean; distribution 8 of 8 on Node 22 and 24 |
| H25 | built, except S1 | |
| H26 | built | Listed under `minds.js` |

**Must not change.** N1: `git diff --stat` over `src public scripts .github docs/adr tests/fixtures package.json AGENTS.md README.md docs/balance.md` is empty. N2: golden, silent-mind (8 cases) and tape tests pass. I did not run `frozen-policies.mjs`, because the diff under `src/` and `scripts/` is empty. N3: test counts 8/8, 1/1, 1/1.

**Files outside the list:** only `tests/browser/tree-log.js`: needed, disclosed, no test of its own.

## 2. Findings

No blocker. What could have found one: comparing both builds, diffing every limit, forcing modules into the offline file, checking `treeLog` against true positions, and racing tree learning on against off.

**S1, should fix (report).** H5 asks whether dead code that only the old options reach could come out. The report does not answer.

**S2, should fix (report).** The builder used "local Chromium 1243". On these VMs that is a wrapper that drops `--use-angle=swiftshader`. Mine, same build, 12 s at 1x:

| | gate steps | turns | page p95 | result |
|---|---|---|---|---|
| wrapper | 11 | 58 | 0.2 ms | fails |
| wrapper, `CHROMIUM_KEEP_GL_SWITCHES=1` | 37 | 106 | 2.1 ms | passes |

The builder's 11 steps and 1x p95 of 0.3 ms fit the first row. Without the flag each worker reply waits a whole drawn frame, so page p95 and turn counts read low, and late turns may read high. Smallest fix: say so beside the table, and use Playwright's own 1260.

**S3, should fix.** `tree-log.js:6-17` interpolates between 50 m splits. Against true positions (Rising Wolf, seeds 1 to 6, paced 30):

| Rules | Decisions | Wrong side of the tree | Really too late | Error, median / p95 |
|---|---|---|---|---|
| 3 | 41 | 4, all printed as in time | 7 | 0.05 / 0.57 s |
| 2 | 61 | 1 | 2 | 0.06 / 0.61 s |

So `ridersInTime` and `metHeld` can be too high, and the report's "0.06 s after passing" is inside the error. By the letter of the brief ("a wrong figure is a wrong result") you may call this a blocker. I do not, because the method is stated in the code and no mark uses it. Fix: print `before` as approximate and do not count anything under about 0.6 s as in time. Also, 15 of the 61 were under half a second before the tree.

**S4, should fix (report).** "At 4x the wider read is itself longer than its 8 ms timeout" rests on 2 reads. GitHub's medians were 8.7 and 10.0 ms, with 4 of 15 timed out. Mine was 7.5 ms, 0 of 3 timed out, one of them at 13.2 ms.

**S5, should fix.** `CONTRIBUTING.md:106` gives the frame test's address as `?relate=1&rivals=7&run=13&perf=1`. It now also has `&capture=1` (`frame-budget.spec.js:204`).

**S6, should fix (gap older than H).** An unlisted statement module can reach the offline file unnoticed: item 3 below.

**Notes**
- N1. A console or page error while the log is being saved now fails the frame check (planted one: exit 1).
- N2. The new counting runs inside the timed `postMessage`, so its cost is charged to the page. I expect it to be tiny; not measured.
- N3. The pooled table prints `first: undefined`. The heat log also runs several seconds past the figures, so its rows need not match the read counts.
- N4. `CONTRIBUTING.md`, "the others to test that nothing changed", means the other three of five named courses. Issue #430 says trees are also struck on Iceberg Lake, Mount Brown, Josephine Bowl and Piegan Shoulder.
- N5. Guide claim checked: tree learning on and off gave identical events and splits in 18 of 18 heats on Logan Pass, Lake McDonald and Numa Woods, and in 0 of 6 on Rising Wolf (seeds 1 to 3, rules 2 and 3, paced 30).

**T8 is confirmed.** On seeds 1 and 2, rules 2, the arms `map`, `payoffs`, `what-if` and `knowledge` each show 0 differing lanes, shortcuts and winners. For piece G: `CONTRIBUTING.md` lines 118, 120, 122, 153, 203 and 205 still describe them.

## 3. Mutations

**Survived**
- A capture name misspelt in the list: matters a little, since those names are in neither build and nothing shows a typo.
- `churn.js` forced in behind `if (!__RELATE__)`: matters (S6).
- Memory run with `knows: 'own', teach: 'falls'`: minor; strikes fell to 6 to 12 a heat, unnoticed.
- Heat log button missing: passes, as intended.
- By reading only: no test imports `tree-log.js` or checks the retry count, so faults there would go unseen.

**Caught**
- `holds.js` and `capture.js` forced in; a tree name misspelt ("is in no lazy chunk"): distribution test.
- `churn.js` imported unguarded: only by the web build's lazy-file list.
- Memory run with `knows: 'none'`: "No rider learned of a struck tree".
- Page error while saving: frame check.

## 4. The three items

### Item 1. 4x before and after the wiring, same machine and test files [run]

| | 41bbd43, s1 | s2 | HEAD, s1 | s2 |
|---|---|---|---|---|
| Turns / late | 299 / 0 | 267 / 0 | 352 / 0 | 368 / 0 |
| `mind.turn` reads, timed out | 300, 1 | 272, 5 | 351, 2 | 371, 3 |
| `mind.turnAhead` reads, timed out | none | none | 3, 0 | 0 |
| Share timed out | 0.3% | 1.8% | 0.6% | 0.8% |
| Page median / p95, ms | 0.7 / 3.4 | 0.7 / 3.8 | 0.5 / 3.4 | 0.5 / 3.2 |

| Source | Before | After | Ratio (rough 95%) |
|---|---|---|---|
| Mine | 6/572, 1.0% | 5/725, 0.7% | 0.7 (0.2 to 2.2) |
| GitHub [read] | 5/289, 1.7% | 29/698, 4.2% | 2.4 (0.9 to 6.2) |
| Builder [read] | 2/289, 0.7% | 8/933, 0.9% | 1.2 |

**Cannot be told.** Both intervals include 2, and reads within a heat are not independent, so the true intervals are wider. GitHub's point estimate is over the target, and the builder's "exactly twice" compares counts from unequal numbers of reads. "No late turn" held for me and for GitHub at BASE, not for the builder. My 3 wide reads say nothing about the wide read. Every timed-out decision read was retried.

### Item 2. The 1x countdown check

**It passes here** with the pinned Chromium 1260: 28 gate steps, 30 draws. My countdown probe:

| Browser | Gate steps | Draws | Typical reply |
|---|---|---|---|
| 1260, 4 cores | 28 to 31 | 31 to 36 | 3 ms |
| 1260, 2 cores | 29 to 31 | 30 to 32 | 3 ms |
| 1260, 1 core | 28 | 28 | 4 ms |
| 1260 without `--use-angle=swiftshader` | 10 | 28 | 630 to 725 ms |
| 1243 wrapper | 10 | 27 to 28 | 220 ms |
| 1243 wrapper, flag kept | 36 | 39 | 2 ms |

**What decides the number.** The gate takes at most one step a draw. A step counts `dt` of at most 0.12 s, so a 3 s countdown gives at least 25 draws however slow the machine. The first 17 steps need 42 worker replies. With the flag a draw handles about 4 replies; without it, 1, so 42 cannot fit in 28 draws. That the page waits on drawing is inferred; the rest is measured.

**Does it measure what its message says?** No. The engine needed only 156 to 264 ms for those 17 steps, so there was time; replies per draw ran out. `gateMs` also grows when a step fails, so more than 16 does not prove that a tip arrived [read].

**Calibration by measurement.** Count worker replies per countdown draw in the same run. If draws times replies per draw is under 42, fail with a message naming the browser setup. Otherwise require the exchange itself: at least one delivery confirmed. I have no measurement that supports a lower limit, and suggest none. For local runs, use Playwright's own browser or set `CHROMIUM_KEEP_GL_SWITCHES=1`.

### Item 3. The offline check

I put `if (!__RELATE__) import('./relate/statements/churn.js')` into `src/main.js`. **All 8 distribution tests passed**, at HEAD and at BASE. The smallest sound check is one line in the existing loop over `item.modules` in the offline test:

`assert.doesNotMatch(id, /\/src\/relate\/statements\//)`

It passes on clean code and fails for `churn.js` and `senses.js` [run]. A ban on all of `src/relate/` would be wrong: `lines.js` and `stories.js` belong in the offline file. Keep the name list for the web build's lazy-chunk check.

## 5. What I ran

- `pnpm test`, Node 22, alone: 2,003 tests, 2,001 pass, 0 fail, 1 skipped, 1 todo.
- `format:check`, `build`, `offline`, `size`: clean.
- Frame check: HEAD at 1x and 4x, 41bbd43 at 4x, all pass. My first 4x start at HEAD failed at once because I had just stopped a redundant 1x BASE run and the port was still busy; no figure comes from it.
- Heats in Node: tuning seeds 1 to 12 only, mass start. No held-out seed.
- Checkout clean, worktrees removed, nothing pushed or posted. `origin`'s push address is set to `no-push`.

## 6. Not verified

- M1 to M4 on GitHub for this commit; 6x; WebKit and Firefox.
- 1x at BASE: not finished, as HEAD passed and the game is identical.
- The full suite on Node 24 (only distribution and memory).
- The builder's screenshot and capture JSON were not published. The capture text has its 4 rows, but "in view", "in time" and "still struck it" cannot be checked. A useful screenshot would show the rider and the struck tree together, with the time and rider named; the builder says theirs shows no hold.
- The guide's reasons for keeping options off (routes, hazards, payoffs, vetoes): matched to issue #430, not re-raced.
- The builder's Node timings of the first wide read and node census.

## 7. For the orchestrator

- Decide whether S3 stays a should-fix.
- Tell workers on these VMs about the wrapper: any local frame figure taken through it is not comparable with GitHub's.
- `AGENTS.md` still needs the maintainer's word; the proposed text is accurate.
