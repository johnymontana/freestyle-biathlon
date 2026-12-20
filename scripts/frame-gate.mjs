// The frame-time gate (#174): compares bench reports with scripts/frame-baseline.json.
// Draw counts are deterministic for a fixed viewport, so they get a tight margin. CPU phases
// that do not depend on the GPU are divided by the page's calibration unit, as in
// scripts/perf.mjs, and fail only well past their baseline. Render time is reported only:
// software WebGL says nothing about a real GPU (#175 measures those).

// Counts may grow this much before the gate fails.
export const COUNT_MARGIN = 0.1
// Draw calls may grow at most this many as well, so a change that adds 50 always fails.
export const CALL_MARGIN = 40
export const gatedCounts = ['calls', 'triangles', 'programs', 'textures']
export const gatedPhases = ['simulate', 'minds', 'pose']
// A phase fails above this many times its baseline ratio, plus one browser timer tick.
export const PHASE_LIMIT = 3
export const TICK = 0.1

export const key = (r) => `${r.course} · ${r.rivals} rivals`

// The baseline entry for each report: median counts and each phase's mean over the unit.
export function baselineFrom(reports) {
  return Object.fromEntries(
    reports.map((r) => [
      key(r),
      {
        counts: Object.fromEntries(gatedCounts.map((name) => [name, r.counts.median[name]])),
        phases: Object.fromEntries(
          gatedPhases.map((name) => [name, Number((r.phases[name].mean / r.unit).toFixed(5))]),
        ),
      },
    ]),
  )
}

// One row per measure, each with ok and the limit it was held to.
export function compare(reports, baseline) {
  const rows = []
  for (const r of reports) {
    const base = baseline[key(r)]
    if (!base)
      throw new Error(`No frame baseline for "${key(r)}": run node scripts/bench.mjs --gate --update`)
    for (const name of gatedCounts) {
      const was = base.counts[name]
      const grow = name === 'calls' ? Math.min(was * COUNT_MARGIN, CALL_MARGIN) : was * COUNT_MARGIN
      const now = r.counts.median[name]
      rows.push({
        key: key(r),
        measure: name,
        was,
        now,
        limit: Math.floor(was + grow),
        ok: now <= was + grow,
      })
    }
    for (const name of gatedPhases) {
      const limit = PHASE_LIMIT * base.phases[name] * r.unit + TICK
      const now = r.phases[name].mean
      rows.push({
        key: key(r),
        measure: name + ' ms',
        was: base.phases[name] * r.unit,
        now,
        limit,
        ok: now <= limit,
      })
    }
    rows.push({
      key: key(r),
      measure: 'render ms (not gated)',
      was: null,
      now: r.phases.render.mean,
      limit: null,
      ok: true,
    })
  }
  return rows
}

const show = (x) => (x === null ? '–' : Number.isInteger(x) ? String(x) : x.toFixed(3))
export function gateTable(rows) {
  return [
    '| Run | Measure | Baseline | Now | Limit | |',
    '|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.key} | ${r.measure} | ${show(r.was)} | ${show(r.now)} | ${show(r.limit)} | ${r.limit === null ? 'report' : r.ok ? 'ok' : 'FAIL'} |`,
    ),
    '',
  ].join('\n')
}
