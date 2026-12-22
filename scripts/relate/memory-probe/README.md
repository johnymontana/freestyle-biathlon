# Inspect the memory measurements in #414

Use Node 24 (the original runs used 24.22.3), pnpm 10 and a little-endian machine. This diagnostic relies on Node's synchronous module hooks and the private allocator layout of Relate WASM 1.7.0. It checks the binary digest before inspecting memory. It only reads bytes from an in-process fixture with generated riders. It never opens a saved career.

## Run a probe

Set `probe` in a checkout that contains these scripts. To measure an earlier revision, keep this directory in place and change into a separate, clean checkout of that revision before installing dependencies. The engine, fixture and game code come from the **current working directory**.

```sh
probe="$PWD/scripts/relate/memory-probe/run.mjs"
node scripts/relate/memory-probe/heap.test.mjs

# From the root of the revision being measured
pnpm install --frozen-lockfile
node "$probe" on --wal >wal.json 2>wal.jsonl
grep '"event":"committed-wal"' wal.jsonl
node "$probe" on >history.json 2>history.jsonl
node "$probe" off --commits >control.json 2>control.jsonl
```

Each command starts a fresh process. Use distinct output paths for each revision and run. The probe adds in-memory observation points to [the circuit fixture](../../../tests/circuit/memory-run.js). The fixture writes the work and capacity in MiB to stdout. Diagnostics go to stderr in JSON Lines, with byte counts. The [memory test](../../../tests/circuit/memory.test.js) checks the budgets without this instrumentation. It uses only the census, once after each heat has closed its minds.

- `on` or `off` selects revision history. A full run races Rising Wolf seeds 1–12 three times, keeping the world open. The fixture checks that repeated turns, revisions and restored causes match. The probe checks eight handles closed per heat, then the world, for 289 in all.
- `--commits` adds a snapshot before each commit and free. This can take considerably longer. Look for `grow` events with a `before` and an after-call `stats`. An `execute` can also grow memory. It has only the after-call snapshot.
- `--wal` runs just seed 1 through closure. It also identifies write-ahead logs at opening and during commits that grow memory. A `committed-wal` record means a live chunk reached into the extra pages and began with `MDBWAL03` followed by a first record with the rider's `Self` node. `seedBytes` counts that first JSON payload. `chunkBytes` counts the entire allocation. `glides` counts MGLIDE creations in the payload. The original opening probe stopped after 600 calls. Compare the same early calls by rider and operation.

## Read the measurements

`capacity` is the high-water mark of WASM linear memory. For each snapshot, `used` (occupied chunks including allocator overhead) plus `free` excludes 19,005,440 initial bytes and a 40-byte sentinel. The walker checks chunk boundaries, in-use flags and free-block footers. `live` counts occupied chunks, `holes` counts free chunks, `bigFree` is the largest free chunk and `largeChunks` lists occupied sizes from 256 KiB up. On repeat finishes, `deltaUsed`, `deltaLive` and `deltaFree` compare the `end` event with the same seed **12 heats earlier**.

These are observations from the original runs. Different layouts can move a growth event or avoid it entirely.

- At `22401c7`, history off, heat 28 operation 344, a commit grew memory by 3,407,872 bytes. Before it, 18,930,128 bytes were free in 18,249 pieces. The largest was 3,349,096 bytes. After it the list of large chunks gained a 3,391,848-byte entry and lost a 1,695,928-byte entry. Compared with heat 16, the finish had eight more occupied bytes. In a **separate** first heat, operation 292 showed a rider-02 log with a 1,696,200-byte seed and 4,475 glides in a 3,392,440-byte chunk. The heat 28 snapshot did not decode the payload.
- To check the 192 matched finishes, run both history modes at each of `c6ef7bd`, `8c2de1e`, `22401c7` and `40305f5`. Each trace has 24 paired finishes. Compare the largest absolute `deltaUsed` across the traces and inspect `deltaLive` separately.
- Compare `b136474` with `292392d` using `on --wal`. Matching the five observed growing logs by rider gave a reduction of 32,580 seed bytes and 65,160 chunk bytes each. For example, rider-05 at operation 316 went from 691,864 to 659,284 seed bytes. In one of three full history-on runs at `b136474`, capacity grew 2.5 MiB in heat 29 while `deltaUsed` was −24.
- At `db4f3ed`, history off, heat 15 operation 511, a commit grew memory by 2,490,368 bytes. Before it 12,713,080 bytes were free in 14,543 pieces, the largest 1,437,936. The new pages held a log that had doubled to 2,473,120 bytes. Growth on a repeat can also come from closing a mind. With history on, the first close of heats 2 and 8 added 393,216 and 262,144 bytes for a temporary block that was free again when the call returned. The bytes it left were binary records, not a log. Which structure they belong to is unknown. Use `--commits` to snapshot both kinds of call.

These snapshots can explain growth despite ample total free space. They cannot exclude small leaks, identify every transient allocation, measure resident memory on a phone or establish a stable peak for future runs. Repeated writes to one open store are a [separate experiment](../churn.mjs).
