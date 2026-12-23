# Plan templates and fill scripts of the judging tool (track J)
Seven files, each in full under its name, as the orchestrator holds them outside the repository. To use them, write each to a scratch folder under its name. `fill-final.mjs` and `fill-second.mjs` import `fill.mjs` from the same folder.

## `final-template.json`

````json
{
  "id": "p1-final",
  "purpose": "Package 1: the falls and overtakes marks on 400 held-out seeds. The first 100 also check the 60 fps race, report all courses and race the mind without its tree rows.",
  "blocks": [
    {
      "label": "held-out-1",
      "start": HELD_OUT_START,
      "fps": ["unpaced", 60, 30],
      "courses": [
        "logan-pass",
        "rising-wolf",
        "lake-mcdonald",
        "garden-wall",
        "numa-woods",
        "hidden-lake",
        "reynolds-creek",
        "many-glacier",
        "two-medicine",
        "bowman-lake",
        "piegan-shoulder",
        "josephine-bowl",
        "mount-brown",
        "iceberg-lake"
      ],
      "ablate": ["trunks"]
    },
    { "label": "held-out-2", "start": HELD_OUT_START + 100 },
    { "label": "held-out-3", "start": HELD_OUT_START + 200 },
    { "label": "held-out-4", "start": HELD_OUT_START + 300 }
  ],
  "seeds": 100,
  "rules": [2, 3],
  "fps": ["unpaced", 30],
  "courses": ["logan-pass", "rising-wolf", "lake-mcdonald", "garden-wall", "numa-woods"],
  "ablate": [],
  "flags": { "learning": "off" }
}
````

## `final-ledger-entry.json`

````json
{
  "start": HELD_OUT_START,
  "seeds": 400,
  "date": "YYYY-MM-DD",
  "plan": "p1-final",
  "measured": "Package 1: falls and overtakes marks on 400 seeds, with the 60 fps check, all courses and the arm without tree rows on the first 100"
}
````

## `second-template.json`

````json
{
  "id": "p1-final-second",
  "purpose": "Package 1, decision 14: the cells that missed a mark in p1-final, on 400 more held-out seeds.",
  "second": { "of": "p1-final", "cells": CELLS },
  "blocks": [
    { "label": "second-1", "start": HELD_OUT_START },
    { "label": "second-2", "start": HELD_OUT_START + 100 },
    { "label": "second-3", "start": HELD_OUT_START + 200 },
    { "label": "second-4", "start": HELD_OUT_START + 300 }
  ],
  "seeds": 100,
  "flags": { "learning": "off" }
}
````

## `second-ledger-entry.json`

````json
{
  "start": HELD_OUT_START,
  "seeds": 400,
  "date": "YYYY-MM-DD",
  "plan": "p1-final-second",
  "measured": "Package 1, decision 14: the cells that missed in p1-final, judged on both blocks together",
  "secondOf": "p1-final"
}
````

## `fill.mjs`

````js
// Shared by fill-final.mjs and fill-second.mjs: fills a template and its ledger entry and writes both.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
export function fill({ template, entry, start, date, cells }) {
  const text = (name) =>
    readFileSync(new URL(name, import.meta.url), 'utf8')
      .replace(/HELD_OUT_START(?: \+ (\d+))?/g, (_, more = 0) => String(Number(start) + Number(more)))
      .replace('YYYY-MM-DD', date)
      .replace('"cells": CELLS', '"cells": ' + JSON.stringify(cells))
  const plan = text(template)
  JSON.parse(plan)
  const path = 'scripts/relate/held-out-blocks.json'
  const ledger = [...JSON.parse(readFileSync(path, 'utf8')), JSON.parse(text(entry))]
  const out = 'scripts/relate/measure-plan.json'
  writeFileSync(out, plan)
  writeFileSync(path, JSON.stringify(ledger, null, 2) + '\n')
  execFileSync('node_modules/.bin/prettier', ['--write', out, path], { stdio: 'inherit' })
}
export const valid = (start, date) => /^[1-9]\d{5,8}$/.test(start) && /^\d{4}-\d\d-\d\d$/.test(date)
````

## `fill-final.mjs`

````js
// Writes the final plan and its ledger entry into a worktree. Run from the worktree root:
//   node fill-final.mjs <first held-out seed> <YYYY-MM-DD>
import { fill, valid } from './fill.mjs'
const [start, date, ...rest] = process.argv.slice(2)
if (!valid(start, date) || rest.length) throw new Error('usage: fill-final.mjs <seed> <YYYY-MM-DD>')
fill({ template: 'final-template.json', entry: 'final-ledger-entry.json', start, date })
````

## `fill-second.mjs`

````js
// Writes the plan of the second block and its ledger entry into a worktree. Run from the worktree root:
//   node fill-second.mjs <first held-out seed> <YYYY-MM-DD> <course:rules:fps> [<course:rules:fps>]
// for example: node fill-second.mjs 990001 2026-12-24 garden-wall:2:unpaced rising-wolf:3:30
import { fill, valid } from './fill.mjs'
const [start, date, ...list] = process.argv.slice(2)
const cells = list.map((text) => {
  const match = /^([a-z-]+):([23]):(unpaced|30)$/.exec(text)
  if (!match) throw new Error('not a course:rules:fps cell: ' + text)
  const [, course, rules, fps] = match
  return { course, rules: Number(rules), fps: fps === 'unpaced' ? fps : Number(fps) }
})
if (!valid(start, date) || !cells.length || cells.length > 2)
  throw new Error('usage: fill-second.mjs <seed> <YYYY-MM-DD> <course:rules:fps> [<course:rules:fps>]')
fill({ template: 'second-template.json', entry: 'second-ledger-entry.json', start, date, cells })
````
