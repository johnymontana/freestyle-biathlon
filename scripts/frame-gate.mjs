// The frame-time gate (#174): compares bench reports with scripts/frame-baseline.json.
// Draw counts are deterministic for a fixed viewport, so they get a tight margin. CPU phases
// come from the page's CPU pass (src/frame-trial.js): the same seeded heat run again without
// drawing, in rounds that alternate with the calibration workload, keeping the fastest round
// of each. The gate holds each phase's ratio to the calibration unit to its baseline. A slow
// or busy runner slows both, and contention only adds time, so the fastest rounds still
// agree; the phases' means in drawn frames swing with software WebGL and are reported only.
// Render time is reported only: software WebGL says nothing about a real GPU (#175).

// Counts may grow this much before the gate fails.
export const COUNT_MARGIN = 0.1
// Draw calls may grow at most this many as well, so a change that adds 50 always fails.
export const CALL_MARGIN = 40
export const gatedCounts = ['calls', 'triangles', 'programs', 'textures']
export const gatedPhases = ['simulate', 'minds', 'pose']
// A phase fails above this many times its baseline ratio.
export const PHASE_LIMIT = 1.5

export const key = (r) => `${r.course} · ${r.rivals} rivals`

// How to move the baseline, CPU ratios included: from the runner's own reports.
export const REMEDY =
  'download the frame-reports artifact from the CI run (gh run download <run id> -n frame-reports), run node scripts/bench.mjs --gate --update --from frame-reports.json and say why in the pull request'

// Reports a baseline may come from: the gate's own run, on an isolated page.
export function checkGateReports(reports) {
  for (const r of reports)
    if (!r.cpu?.isolated || r.rate !== 1 || r.canvas !== '640×360' || !/swiftshader/i.test(r.gpu ?? ''))
      throw new Error(`"${key(r)}" is not a report from node scripts/bench.mjs --gate`)
}

// Ratios are a few ten-thousandths: keep four significant figures.
const ratio = (ms, unit) => Number((ms / unit).toPrecision(4))

// The baseline entry for each report: median counts and each phase's ratio to the unit.
// keep: a baseline whose CPU ratios stay, as a run on another machine should not replace the
// runner's (CONTRIBUTING.md); a run it has none for takes this report's.
export function baselineFrom(reports, keep = {}) {
  return Object.fromEntries(
    reports.map((r) => [
      key(r),
      {
        counts: Object.fromEntries(gatedCounts.map((name) => [name, r.counts.median[name]])),
        cpu:
          keep[key(r)]?.cpu ??
          Object.fromEntries(gatedPhases.map((name) => [name, ratio(r.cpu.phases[name], r.cpu.unit)])),
      },
    ]),
  )
}

// One row per measure, each with ok and the limit it was held to.
export function compare(reports, baseline) {
  const rows = []
  for (const r of reports) {
    const base = baseline[key(r)]
    if (!base?.cpu) throw new Error(`No frame baseline for "${key(r)}": ${REMEDY}`)
    // Without isolation the page's clock steps by 0.1 ms, coarser than a rider's policy call.
    if (!r.cpu?.isolated) throw new Error(`The bench page for "${key(r)}" was not cross-origin isolated`)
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
    // Shown in milliseconds a frame at this page's unit.
    for (const name of gatedPhases) {
      const was = base.cpu[name] * r.cpu.unit
      const now = r.cpu.phases[name]
      rows.push({
        key: key(r),
        measure: name + ' ms',
        was,
        now,
        limit: PHASE_LIMIT * was,
        ok: now <= PHASE_LIMIT * was,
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

const show = (x) => (x === null ? '–' : Number.isInteger(x) ? String(x) : x.toPrecision(3))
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
