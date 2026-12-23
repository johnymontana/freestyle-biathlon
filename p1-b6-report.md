# Report: finding B6 of the review of #432 (Relate code loads without `?relate=1`)

## 1. Outcome
- **Fixed** in `b072c81` on `claude/relate-p1-b6` (pushed, one commit on BASE 53fa118). `src/main.js` is unchanged. **[run]**
- Without the flag, a run fetched 5 files under `assets/relate/` (10,199 bytes raw). It now fetches **0**, and no WebAssembly. With the flag, the same 17 Relate files are requested as at BASE. **[run]**
- One finding given, one fixed. No race was measured: the change only stops a load when the flag is off, so no race result should move **[inferred]**. The golden heats pass **[run]**.
- Full checks pass on the final head: `pnpm test` 2003 pass, 0 fail, 1 skipped, 1 todo. All JavaScript is 578.8 of 581.6 KiB (BASE 578.7).

## 2. What changed (`git diff --stat 53fa118..HEAD`: 4 files, +88 −3)
- `src/relate/world.js` (+6 −2): `relateWorld().open` starts with `if (!enabled) return null`, before `loadPack` or the engine is asked for. `enabled` is the existing switch in `src/relate/engine.js`. Two comments updated.
- `tests/relate-off.test.js` (new): the unit test with the flag off.
- `tests/relate-world.test.js`: new "still asks for both with the flag" test. Its set-up now describes a web page opened with `?relate=1` (`__RELATE__ = true` and a `location`); it was `__RELATE__ = false`. The existing tests need this because an open is now null when Relate is off. No existing assertion changed.
- `tests/e2e/smoke.e2e.js` (+35): five browser tests.

| Id | Grade | Reproduced? | What I did |
| --- | --- | --- | --- |
| B6 | should fix | yes, by request log on the built BASE | fixed in `b072c81` |

**Difference from the suggested fix:** the guard is in `world.js`, not `main.js`, as you ruled.

## 3. Request logs [run]
Built web bundle under `vite preview`, headless Chromium, `?e2e&seed=7` added to each address. Each page was followed through loading and the countdown, then 12 s of stepped race time (exception below).

| Page | BASE: `assets/relate/` or `.wasm` | After |
| --- | --- | --- |
| `?run=1` | 5 | 0 |
| `?rivals=3&run=1` | 5 | 0 |
| `?rivals=3&run=13` | 5 | 0 |
| `?format=pursuit&run=1` | 5 | 0 |
| Circuit through the menu (Logan Pass quarter-final, 5 rivals) | 5 | 0 |
| `?relate=1&rivals=3&run=13&perf=1` | 17 | 17 |

- The 5 at BASE are the same on every page: `pack-BPfYS_CJ.js`, `lattice-CVtuDb2h.js`, `lanes-BeE6Ui7K.js`, `course-DNmKGj5P.js`, `statements-fDw9N2rg.js`.
- Exception: at BASE the `?run=1` log stops at the start of the race, because my script asked for a pilot that a solo run lacks. The five requests were already made. The after log for that page is complete.
- The 17 with the flag, before and after: `boot`, `course`, `heat-graph`, `heat-session`, `lanes`, `lattice`, `minds`, `pack`, `race-client`, `race-worker`, `scheduler`, `seed`, `shortcut`, `statements`, `rising-wolf.rl` (.js and .gz), `relate_bg-wOaSh6HY.wasm`.
- With hashes ignored, the full request lists with the flag are identical (84 distinct addresses each). Some chunk hashes changed.
- For `?run=1` and `?rivals=3&run=13`, the only difference is the five files. Circuit also differs by one title picture.
- With the flag, the monitor line (key G) reads "pack in 9866 ms" at BASE and "pack in 9180 ms" after, with three pages running at once on software WebGL. Minds took 6 turns at BASE and 5 after. No page errors in the after logs.

## 4. Tests: failing on BASE, passing on the commit [run]
**Unit, `tests/relate-off.test.js`.** Nothing is stubbed in the module under test. The switch injected is the address (`location.search = '?rivals=3&run=13'`), which `engine.js` reads once on import, hence a file and process of its own.
- BASE: `✖ an open asks for neither the pack module nor the engine without ?relate=1`, actual `['pack','engine','engine']`, expected `[]`.
- Commit: passes.
- The matching test with the flag passes on both, as it should: it guards against switching off too much.

**Browser, `tests/e2e/smoke.e2e.js`.**

| Test | BASE | Commit |
| --- | --- | --- |
| a run alone requests no Relate file | ✖ | ✔ |
| a heat on Logan Pass requests no Relate file | ✖ | ✔ |
| a heat on Rising Wolf requests no Relate file | ✖ | ✔ |
| a Pursuit requests no Relate file | ✖ | ✔ |
| a heat with ?relate=1 requests its Relate files (control) | ✔ | ✔ |

BASE failure message: `actual: ['…/assets/relate/pack-BPfYS_CJ.js', '…/lattice-CVtuDb2h.js', '…/lanes-BeE6Ui7K.js', '…/course-DNmKGj5P.js', '…/statements-fDw9N2rg.js'], expected: []`.

**CI job:** `smoke` ("Browser smoke, soak and context-loss tests", 30-minute limit) runs them, with no workflow change; `field` selects other test names **[read]**. They add about 102 to 111 s here, 17 to 26 s each, with another browser suite running beside them **[run]**. Time on a GitHub runner is not measured.

## 5. Other checks [run]
- `pnpm format:check`: clean.
- The named focused files, plus `relate-off` and `test-shards`: 68 pass, 0 fail.
- `pnpm build`: "Verified 258 versioned assets and complete offline release". `pnpm offline`: written. `tests/distribution.test.js`: passes, so the offline file still carries no Relate code.
- `pnpm test`, once, alone on the machine: 2005 tests in 23 min. `tests/race-client.test.js` did not fail. The skip is "a read-only Relate query returns twelve riders…"; the todo is the known relatedb/relate#2165 case.
- All of `smoke.e2e.js`: 7 field tests and 19 others pass, including the seeded heats with Relate, without it and offline, which must give the same standings.

| `pnpm size` | BASE | After | Budget |
| --- | --- | --- | --- |
| entry JS | 129.3 | 129.3 | 167.7 KiB |
| all JS | 578.7 | 578.8 | 581.6 KiB |
| web build | 81461.7 | 81461.7 | 85469.9 KiB |
| Glacier-Rush.html | 81941.7 | 81941.7 | 86002.8 KiB |

## 6. What a page without the flag still requests that has to do with Relate
Nothing under `assets/relate/`. What remains is outside that folder:
- **Baked lines** (`logan-pass-*.js`, `rising-wolf-*.js`): only with a field or a Time Challenge. Meant: plain JSON, loaded without Relate (`src/relate/lines.js`, AGENTS.md). [read; matching these file names to the lines is inferred]
- **The gateway** `src/relate/engine.js` with `execute.js` (`assets/execute-*.js`, 1.8 KB): imported statically by the entry. Meant: `vite.config.js` says so and keeps it in the start-up cache. It cannot load the engine when the flag is off. [read]
- **Static imports of `main.js`**: `world.js`, `stories.js`, `career-slot.js`, `career-settings.js`, `lines.js`. No Cypher `MATCH (`, `UNWIND` or WASM name was found in any script directly under `dist/assets/` [run]. `stories.js` and `lines.js` serve heats without Relate. The two career modules are small stubs, unused without the flag; the build has always shipped them in the entry [inferred].
- `assets/stories-*.js` is the announcer's cue sheet (`src/assets/audio/stories.json`), not Relate.

**Other ways to a Relate chunk** [read]: `race-client`, `minds`, `scheduler`, `debug` and `career` in `main.js` all sit behind `relateOn`. `heat-session` (line 1464) is not guarded by name, but `openHeatSession` returns first because `loadRelate()` gives null without the flag. The Pursuit and Circuit logs confirm it is not fetched. The dynamic imports inside `src/relate/` are in modules only reached with the flag, or in `boot`, which `loadRelate` guards. I found no other leak.

## 7. Not verified
- `pnpm perf`, `test:frames`, `test:career`, `maps.e2e.js` and `frames.e2e.js` were not run.
- Chromium only, on software WebGL. I used the preinstalled Chromium build 1243 where the repository's Playwright expects 1260. CI will use its own.
- No request log for the tour's ski runs, Time Challenge, Show Off, Sprint, Individual or range practice. The runs all pass through the same `startSki` and the same open [read].
- An installed service worker updating from an older version was not tried.

## 8. For the orchestrator
- **Look first at** the set-up change in `tests/relate-world.test.js`: check that no assertion moved.
- `main.js` still calls `relateWorlds.open` on every loading screen; the call now does nothing without the flag.
- **Local quirk, not fixed:** the smoke spec stops its server by killing `pnpm`. Where a global pnpm launches another version, as here, Vite survives and the runner does not exit after the tests. It happened on BASE too. I called pnpm 10.24.0 directly for the later runs, and they exited normally.
- Nothing needs the maintainer.
