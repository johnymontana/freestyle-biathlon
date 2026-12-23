# p1-marks3, seed guard: report

**Done. Your rule works in every tool that is given a seed.** Two kinds of heat still draw a random 32-bit seed and can land above 500000: `scripts/circuit.mjs` and the game itself. See section 4.

## 1. Head and commit
`21ec15404922de1f896a6dc0f47c55913e0253ab`, one commit on 81ab719: "Refuse held-out seeds everywhere but in the gated workflow". It changes the race key as well as the code key, since the files lie in `scripts/relate/`.

## 2. What I ran [run]
- `pnpm test`, alone on the machine: 2095 tests, 2093 pass, 0 fail, 1 skipped, 1 todo.
- `tests/held-out.test.js` 8 of 8, `measure-plan` 41 of 41, `code-key` 2 of 2. `pnpm format:check`, `pnpm build`, `actionlint`: pass.
- By hand, all refused with the guard's message: `compare.mjs --seed-start 500001` (two workers), `--seed-list 1200001`, `mind-sample.mjs --seed 700001`, `frozen-policies.mjs --seeds 500001`, `bench.mjs --seed 500001`.
- No held-out seed was raced, with or without the variable.

## 3. What was built
**Guard.** `scripts/relate/held-out.mjs`: `HELD_OUT = 500001` and `guardSeed(seed, what)`. The variable is `RELATE_HELD_OUT_RUN`. It opens the seeds only when it is all digits and equals `GITHUB_RUN_ID`, so a value left in a shell opens nothing by itself. A seed that wraps to a held-out one in 32 bits (negative, for example) is refused too.

**Runners.** `runHeat`, `runMindHeat` and `raceStrategy` call it first. `runMindHeat` used to build the course lattice as a default argument; it now does so after the guard.

**Pursuit.** The heat before goes through `runHeat` (`startFor`), so seed 400001 is refused for its derived 500001. A pursuit from the baked par times races no earlier heat, and its own seed meets the guard in the runner.

**Gate.** `measure-plan.mjs` imports the constant.
- Its messages now say 500000: `block ... is held out, so it must start above 500000`, `held-out-start must be above 500000`.
- Plan blocks from 101 to 500000 are refused altogether. The ledger's form is not checked against the constant.
- The experiment gate needed no change: it allows only 1-100 and 20001-29999.
- Test seeds changed because of the rule: the accepted manual start 100001 is now 500011, and the block that overlaps a spent one from below is 699902 instead of 499902. 100001 and 500000 joined the refused starts. No assertion is weaker.

**Workflow.** Only the step "Race complete minds and matched controls" of the `compare` job sets the variable, from `$GITHUB_RUN_ID`, just before `compare.mjs`, and only when the cell's label is not `tuning`. The gate keeps `tuning` to seeds 1-100 and every other label to 500001 and above. This holds cell by cell, so the tuning cells of a manual start do not get it. A test runs those lines from the YAML for both kinds of cell.

**Faults put in, each caught**

| Fault | Failing test |
| --- | --- |
| no call in `runHeat` | its own test and the pursuit test: "something was built" |
| no call in `runMindHeat`, in `raceStrategy` | its own test, same words |
| variable set for every cell | the workflow test |
| any digits open it | the run id test |
| constant 100001 | the constant and pursuit tests |

**Shard entry.** None needed: the new file takes 0.35 s.

## 4. Every other path to a `Heat` [read, unless marked]

| Path | Can it reach 500001? |
| --- | --- |
| `compare`, `mind-sample`, `gossip`, `quality`, `heats`, `golden`, `bake`, `range-gate` | only through the guarded runners |
| `frozen-policies.mjs --seeds` | yes: the game's own heats there skip the runners, and the other checkout may lack the guard. **I added the guard** |
| graph explorer page (`explore-store.js`) | yes: its seed field takes any 32-bit number, with minds. **I added the guard**; not opened in a browser |
| `scripts/bench.mjs --seed` | yes, up to 2^31. **I added the guard** |
| `scripts/circuit.mjs` | **yes, still.** It draws 32-bit seeds from `--seed`, and nobody picks the heat's seed. No minds. Guarding it would stop the tool |
| the game: Quick Run, Circuit | **yes, still:** `heatSeed()` is a random 32-bit number, in `src/` |
| `tests/browser/frame-budget.spec.js` | **yes, still:** it plays that game with seven minds, so on a random seed |
| game URLs `?e2e&seed=N`, `?bench=...&seed=N` | yes if typed by hand, in `src/`; the end-to-end tests use seed 7 |
| `scripts/perf.mjs` | no, seed 6 |
| `shootRange` in `shooter.mjs` | builds no `Heat`; seeds count up from 1 |
| tests that build a `Heat` themselves | they bypass the guard. I saw no seed of 500001 or more in them by grep |

A random seed hits a given block of 800 about twice in ten million heats. These are not accidents of choice, but "only the gated workflow may race a held-out seed" is not literally true for them. A test now lists every file under `scripts/` that builds a heat and fails when a new one appears.

`quality.mjs --start pursuit` also stops working for seeds from 400001 up.

## 5. Not verified
- **The workflow on GitHub.** A rehearsal must show two things:
  1. A tuning plan's cell runs without the variable. This can be tried freely.
  2. A held-out cell gets past the guard. That spends seeds, so the first real cell shows it. If the guard refuses it, the cell fails before any heat; the block is registered by then, but none of its seeds was raced.
- The explorer page and the browser, end-to-end and coverage suites.

## 6. For the docs fixer (I edited no guide)
- `CONTRIBUTING.md:139`: "choose fresh seeds above 100000" is untrue; it is above 500000.
- `CONTRIBUTING.md:233`: "the first of 100 fresh seeds above 100000" is untrue, for the same reason.
- `CONTRIBUTING.md:116`: "reserve a separate 100 seeds until decisions are frozen" is incomplete: such seeds must be below 500001, or the tool refuses them.
- `CONTRIBUTING.md:132`: "Held-out seeds run only from a pull request into `main`" is incomplete: the tools now refuse them anywhere else, and a manual start is the other way.
- `CONTRIBUTING.md:43` (explorer), `:67` (bench) and `:309` (frozen policies): could say that seeds from 500001 up are refused.
- `docs/adr/ADR/0060.md:125` speaks of held-out seeds and stays true. No design record states the rule itself.
- A code comment, not a guide: `scripts/relate/experiment-plan.mjs:12-16` says a branch's own code could race a seed written in it. That is still possible, but the runners now refuse it unless that code goes round them.
