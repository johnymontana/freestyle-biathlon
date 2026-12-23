// Prototype (#430, work 7): photographs the marks of src/relate/strike-marks.js in the built game,
// at known distances from a tree on Rising Wolf, with every look at one stop taken of one frozen
// race moment. Run after `pnpm build`; it serves dist/ itself. Everything goes to --out, one JSON
// file a stop, and a stop already there is not taken again.
//
//   node scripts/relate/marks-look.mjs full --devices desktop,phone390 --qualities default
//   node scripts/relate/marks-look.mjs flat | approach | blind | tune | costs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, devices } from 'playwright'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'marks-look-out' },
    devices: { type: 'string', default: 'desktop,phone390,phone360' },
    qualities: { type: 'string', default: 'default' },
    trees: { type: 'string', default: '1382,1669' },
    distances: { type: 'string', default: '80,60,40,25,15' },
    seeds: { type: 'string', default: '1-40' },
    shades: { type: 'string', default: '0.3,0.45,0.6' },
    port: { type: 'string', default: '4197' },
  },
})
const [job = 'full'] = positionals
const DEVICES = {
  desktop: { quality: 2, options: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 } },
  // Playwright's iPhone 14 is 390 by 664, the page without the browser's bars. The height is set here.
  phone390: { quality: 1, options: { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } } },
  phone360: { quality: 1, options: { ...devices['Galaxy S24'], viewport: { width: 360, height: 780 } } },
}
const LOOKS = ['none', 'natural', 'patrol', 'both']
const numbers = (text) => text.split(',').map(Number)
const [firstSeed, lastSeed] = values.seeds.split('-').map(Number)
if (!(firstSeed >= 1 && (lastSeed ?? firstSeed) <= 100)) throw new Error('tuning seeds 1 to 100 only')
const origin = `http://127.0.0.1:${values.port}/`
mkdirSync(values.out, { recursive: true })
const file = (name) => join(values.out, name)
const write = (name, data) => writeFileSync(file(name), Buffer.from(data.split(',')[1], 'base64'))

// Runs in the page: the frozen scene and what is asked of it.
function lab() {
  const marks = window.glacierMarks
  const { world, run } = marks
  const { race } = run
  const real = world.render.bind(world)
  marks.hold()
  world.render = () => {}
  // The graph view opens with the heat; it is a developer's tool, not what a player sees.
  document.querySelector('button[aria-label="Close graphs"]')?.click()
  for (const b of document.querySelectorAll('button')) if (b.textContent === 'Graphs') b.style.opacity = 0
  const trees = race.course.snow.trees.filter((t) => t.line === null)
  const gl = world.renderer.getContext()
  const me = (window.lab = {
    trees,
    T: world.lastTime,
    tree: (d) => trees.find((t) => t.d === d),
    draw() {
      real(me.T)
    },
    png() {
      me.draw()
      return world.renderer.domElement.toDataURL('image/png')
    },
    // Steps the race until the player is at d, and says why the stop is no good, or null.
    to(d) {
      while (race.d < d) {
        if (race.phase === 'done') return 'finished'
        window.__rush.advance(1 / 90, { pilot: true })
        me.keep(d)
      }
      return me.why()
    },
    // The pilot takes nearly every shortcut, and no stop at 1669 m can be reached from the last
    // one. Just before a fork whose shortcut runs past the stop, put the player on the piste side
    // of its trigger. The race is ours to photograph, not to count.
    keep(d) {
      const g = race.course.glades.find((g) => race.d > g.enter - 5 && race.d < g.enter && g.exit > d - 60)
      if (!g || d < g.enter || race.x * g.side < 4.2) return
      me.moved = { at: race.d, from: race.x, to: g.side * 4.2 }
      race.x = g.side * 4.2
    },
    why() {
      if (race.phase !== 'ski') return race.phase
      if (race.line) return 'fork'
      if (race.down) return 'down'
      if (race.air) return 'air'
      return world.raceCamera?.active ? 'camera' : null
    },
    // A fresh frame at a new stop: the camera and every tree's level of detail are redone.
    settle(step = 0) {
      me.T += step
      world.felt().cut()
      marks.show([])
      me.draw()
      if (!step) me.draw()
    },
    // Where a tree stands on the page, in CSS pixels, and whether its foot or crown is in view.
    place(tree) {
      const { at, h } = me.root(tree)
      const css = (y) => {
        const p = at.clone()
        p.y += y
        p.project(world.camera)
        return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight, p.z]
      }
      const [x, foot, z] = css(0)
      const [, top] = css(h)
      return { x, foot, top, inView: z < 1 && x > 0 && x < innerWidth && top < innerHeight && foot > 0 }
    },
    root(tree) {
      const at = world.camera.position.clone().set(tree.wx, 0, tree.wz)
      at.y = race.course.at(tree.d).y + race.course.snow.sample(tree.d, tree.x).height
      return { at, h: tree.h }
    },
    facts(tree) {
      const { at } = me.root(tree)
      const c = world.renderer.domElement
      const eye = world.camera.position
      return {
        d: race.d,
        x: race.x,
        speed: race.speed,
        distance: tree.d - race.d,
        camera: Math.hypot(eye.x - at.x, eye.z - at.z),
        fov: world.camera.fov,
        canvas: [c.width, c.height],
        viewport: [innerWidth, innerHeight],
        conditions: { ...world.conditions },
        mode: world.mode,
        time: world.lastTime,
        moved: me.moved ?? null,
        place: me.place(tree),
      }
    },
    // The piste trees in view beside this one, nearest first.
    others(tree, most = 6) {
      return trees
        .filter((t) => t !== tree && t.d > race.d + 4 && t.d < race.d + 160 && me.place(t).inView)
        .slice(0, most)
    },
    shade(list, value) {
      world.woodland.shade(list, value)
    },
    // The share of these points, given in CSS pixels, that the page's display or controls cover.
    covers() {
      const out = []
      for (const el of document.querySelectorAll('body *')) {
        if (el.tagName === 'CANVAS' && el === world.renderer.domElement) continue
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
        const s = getComputedStyle(el)
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        const paint =
          !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor) ||
          ['CANVAS', 'IMG', 'svg'].includes(el.tagName)
        const r = el.getBoundingClientRect()
        if (r.width * r.height > 0.5 * innerWidth * innerHeight || !r.width) continue
        if (text || paint)
          out.push([el.id || el.className?.toString() || el.tagName, r.x, r.y, r.width, r.height])
      }
      return out
    },
    gl,
  })
}

let server, browser
async function start() {
  server = spawn(
    'pnpm',
    [
      'exec',
      'vite',
      'preview',
      ...(process.env.DIST ? ['--outDir', process.env.DIST] : []),
      '--host',
      '127.0.0.1',
      '--port',
      values.port,
      '--strictPort',
    ],
    { stdio: 'ignore', detached: true },
  )
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  browser = await chromium.launch({
    // CHROMIUM names a browser of the machine's own, where Playwright's is not installed.
    executablePath: process.env.CHROMIUM,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
}

async function open(device, quality, seed, { mode = 0, options } = {}) {
  const context = await browser.newContext({ ...DEVICES[device].options, ...options })
  await context.addInitScript(
    (q) => localStorage.setItem('glacier.controls.v1', JSON.stringify({ quality: q, adaptive: false })),
    quality,
  )
  const page = await context.newPage()
  page.setDefaultTimeout(300_000)
  const log = []
  page.on('pageerror', (e) => log.push(e.message))
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && log.push(m.text()))
  await page.goto(origin + `?relate=1&graphs=debug&marks=none&e2e&run=13&rivals=1&seed=${seed}`)
  await page.locator('#start').click()
  try {
    await page.waitForFunction(() => window.__rush?.state()?.phase === 'count' && window.glacierMarks)
  } catch (error) {
    throw new Error(error.message + '\n' + log.join('\n'))
  }
  await page.evaluate(lab)
  await page.evaluate(async (m) => {
    await glacierMarks.load('both')
    lab.show = async (look, d) => {
      await glacierMarks.look(look)
      glacierMarks.show(look === 'none' ? [] : [lab.tree(d)])
    }
    glacierMarks.world.mode = m
  }, mode)
  return { page, log, close: () => context.close() }
}

// Two animation frames, for the page to show what was drawn.
const settled = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))

const show = (page, look, d) => page.evaluate(([l, t]) => lab.show(l, t), [look, d])

// Every look at one stop, with the masks the measurements need.
async function capture(page, name, treeD, { looks = LOOKS, masks = true } = {}) {
  const facts = await page.evaluate((d) => {
    lab.settle()
    return {
      ...lab.facts(lab.tree(d)),
      others: lab.others(lab.tree(d)).map((t) => t.d),
      covers: lab.covers(),
    }
  }, treeD)
  for (const look of looks) {
    await show(page, look, treeD)
    write(`${name}.${look}.png`, await page.evaluate(() => lab.png()))
    await settled(page)
    await page.screenshot({ path: file(`${name}.${look}.page.png`) })
  }
  await show(page, 'none', treeD)
  const again = await page.evaluate(() => lab.png())
  facts.frozen = readFileSync(file(`${name}.none.png`)).equals(Buffer.from(again.split(',')[1], 'base64'))
  if (!facts.frozen) write(`${name}.again.png`, again)
  if (masks) {
    // Each piste tree in view gets a number, this one 1, and goes black in the pictures whose bit
    // is set in it: three pictures tell seven trees apart.
    for (let bit = 0; bit < 3; bit++)
      write(
        `${name}.mask${bit}.png`,
        await page.evaluate(
          ([d, others, b]) => {
            const coded = [d, ...others].filter((_, i) => (i + 1) & (1 << b)).map(lab.tree)
            lab.shade(coded, 0)
            return lab.png()
          },
          [treeD, facts.others, bit],
        ),
      )
    // The crown again with the player's own skier out of the way.
    for (const shade of [1, 0])
      write(
        `${name}.alone${shade}.png`,
        await page.evaluate(
          ([d, s]) => {
            const { race } = glacierMarks.run
            race.hidden = true
            lab.shade([lab.tree(d)], s)
            const png = lab.png()
            delete race.hidden
            return png
          },
          [treeD, shade],
        ),
      )
  }
  await show(page, 'none', treeD)
  return facts
}

const save = (name, data) => writeFileSync(file(name + '.json'), JSON.stringify(data, null, 1) + '\n')

// Takes stops [{ name, tree, distance, take }] on one device, trying seeds until every one is good.
async function stops(device, quality, wanted, seeds, options = {}) {
  let left = wanted.filter((s) => !existsSync(file(s.name + '.json')))
  for (const seed of seeds) {
    if (!left.length) return
    const { page, log, close } = await open(device, quality, seed, options)
    for (const stop of left.toSorted((a, b) => a.tree - a.distance - (b.tree - b.distance))) {
      const why = await page.evaluate((d) => lab.to(d), stop.tree - stop.distance)
      if (why) {
        console.log(`${stop.quiet ? 'stop' : stop.name}: seed ${seed} no good, ${why}`)
        if (why === 'finished') break
        continue
      }
      const at = performance.now()
      const facts = await (stop.take ? stop.take(page) : capture(page, stop.name, stop.tree))
      if (!facts) continue
      save(stop.name, {
        ...facts,
        name: stop.name,
        device,
        quality,
        seed,
        tree: stop.tree,
        asked: stop.distance,
      })
      console.log(
        stop.quiet ? 'stop done' : `${stop.name}: seed ${seed}, frozen ${facts.frozen}`,
        `${((performance.now() - at) / 1000).toFixed(1)} s`,
      )
    }
    for (const line of new Set(log))
      if (!/GPU stall|swiftshader/i.test(line)) console.log('page:', line.slice(0, 300))
    await close()
    left = left.filter((s) => !existsSync(file(s.name + '.json')))
  }
  for (const s of left) console.log(s.quiet ? 'a stop is missing' : `${s.name}: MISSING`)
}

const seeds = Array.from({ length: (lastSeed ?? firstSeed) - firstSeed + 1 }, (_, i) => firstSeed + i)
const qualitiesOf = (device) =>
  values.qualities.split(',').map((q) => (q === 'default' ? DEVICES[device].quality : Number(q)))

const jobs = {
  async full() {
    for (const device of values.devices.split(','))
      for (const quality of qualitiesOf(device))
        await stops(
          device,
          quality,
          numbers(values.trees).flatMap((tree) =>
            numbers(values.distances).map((distance) => ({
              name: `full-${device}-q${quality}-${tree}-${distance}`,
              tree,
              distance,
            })),
          ),
          seeds,
        )
  },
  // Snowfall and grey light.
  async flat() {
    for (const device of values.devices.split(','))
      await stops(
        device,
        DEVICES[device].quality,
        [60, 40, 25].map((distance) => ({ name: `flat-${device}-1382-${distance}`, tree: 1382, distance })),
        seeds,
        { mode: 2 },
      )
  },
  // Shades and shapes, chosen at a tree the blind test does not use.
  async tune() {
    const shades = numbers(values.shades)
    for (const device of values.devices.split(','))
      await stops(
        device,
        DEVICES[device].quality,
        numbers(values.distances).map((distance) => ({
          name: `tune-${device}-1129-${distance}`,
          tree: 1129,
          distance,
          async take(page) {
            const facts = await capture(page, this.name, 1129, { looks: ['none', 'patrol'], masks: false })
            for (const shade of shades) {
              await page.evaluate((s) => (glacierMarks.shade = s), shade)
              await show(page, 'natural', 1129)
              write(`${this.name}.natural${shade}.png`, await page.evaluate(() => lab.png()))
              await settled(page)
              await page.screenshot({ path: file(`${this.name}.natural${shade}.page.png`) })
            }
            return facts
          },
        })),
        seeds,
      )
  },
  // One frame every 0.2 s of race time from 80 m to the tree, all four scenes of each.
  async approach() {
    for (const device of values.devices.split(','))
      await stops(
        device,
        DEVICES[device].quality,
        [
          {
            name: `approach-${device}-1382`,
            tree: 1382,
            distance: 80,
            async take(page) {
              const frames = []
              await page.evaluate(() => lab.settle())
              for (let i = 0; i < 60; i++) {
                const facts = await page.evaluate((d) => {
                  if (glacierMarks.run.race.d > d) return null
                  if (lab.why()) return { why: lab.why() }
                  lab.settle(0.2)
                  return lab.facts(lab.tree(d))
                }, 1382)
                if (!facts) break
                if (facts.why) return console.log('approach broken:', facts.why) ?? null
                for (const look of LOOKS) {
                  await show(page, look, 1382)
                  await page.evaluate(() => lab.draw())
                  await settled(page)
                  await page.screenshot({
                    path: file(`${this.name}.${String(i).padStart(2, '0')}.${look}.page.png`),
                  })
                }
                frames.push(facts)
                await page.evaluate(() => window.__rush.advance(0.2, { pilot: true }))
              }
              return { frames }
            },
          },
        ],
        seeds,
      )
  },
  // The blind test: whole pages from other heats, numbered in a shuffled order. The key is not
  // printed. Four heats show every stop in all four scenes; a fifth marks another tree in view.
  async blind() {
    const order = []
    for (const device of values.devices.split(','))
      for (const tree of numbers(values.trees))
        for (const distance of numbers(values.distances))
          for (let heat = 0; heat < 5; heat++) order.push({ device, tree, distance, heat })
    const deck = existsSync(file('blind-deck.json'))
      ? JSON.parse(readFileSync(file('blind-deck.json')))
      : order
          .map((o) => ({ ...o, at: Math.random() }))
          .sort((a, b) => a.at - b.at)
          .map((o, i) => ({ ...o, id: String(i + 1).padStart(3, '0') }))
    writeFileSync(file('blind-deck.json'), JSON.stringify(deck))
    for (const device of values.devices.split(','))
      for (let heat = 0; heat < 5; heat++) {
        const mine = deck.filter((o) => o.device === device && o.heat === heat)
        // Each heat has seeds of its own to try, so no two frames show one moment.
        const own = seeds.filter((s) => (s - firstSeed) % 5 === heat)
        await stops(
          device,
          DEVICES[device].quality,
          mine.map((o) => ({
            name: 'blind-' + o.id,
            tree: o.tree,
            distance: o.distance,
            quiet: true,
            async take(page) {
              const { trees, distances } = values
              const i = numbers(distances).indexOf(o.distance) + 2 * numbers(trees).indexOf(o.tree)
              const phone = device === 'desktop' ? 0 : 1
              const facts = await page.evaluate((d) => {
                lab.settle()
                const facts = lab.facts(lab.tree(d))
                facts.near = lab
                  .others(lab.tree(d), 12)
                  .map((t) => ({ d: t.d, distance: t.d - facts.d, place: lab.place(t) }))
                return facts
              }, o.tree)
              let look = LOOKS[(i + heat + phone) % 4]
              let marked = o.tree
              if (heat === 4) {
                look = LOOKS[1 + ((i + phone) % 3)]
                const near = facts.near.filter((t) => t.distance > 12 && t.distance < 90)
                if (!near.length) return null
                marked = near[Math.floor(o.at * 997) % near.length].d
              }
              await show(page, look, marked)
              await page.evaluate(() => lab.draw())
              await settled(page)
              await page.screenshot({ path: file(`blind-${o.id}.page.png`) })
              return { ...facts, look, marked: look === 'none' ? null : marked, decoy: heat === 4 }
            },
          })),
          own,
        )
      }
  },
  // Draw calls, triangles, frame time and the time of show() with 0, 10 and 40 marked trees.
  async costs() {
    await stops(
      'desktop',
      1,
      [
        {
          name: 'costs',
          tree: 1382,
          distance: 25,
          take: (page) =>
            page.evaluate(async () => {
              const m = glacierMarks
              const { race } = m.run
              lab.settle()
              const pixel = new Uint8Array(4)
              const frame = () => {
                const at = performance.now()
                lab.draw()
                lab.gl.readPixels(0, 0, 1, 1, lab.gl.RGBA, lab.gl.UNSIGNED_BYTE, pixel)
                return performance.now() - at
              }
              const { info } = m.world.renderer
              info.autoReset = false
              const count = () => {
                info.reset()
                lab.draw()
                return { ...info.render }
              }
              const draws = {}
              const all = race.course.snow.trees
              for (const look of ['none', 'natural', 'patrol', 'both']) {
                await m.look(look)
                m.show([lab.tree(1382)])
                draws[look] = count()
              }
              // Eight extra places in view, where no tree stands.
              const extra = Array.from({ length: 8 }, (_, i) => ({
                d: race.d + 14 + 6 * i,
                x: (i % 2 ? 1 : -1) * (3 + i * 0.7),
                radius: 2.8,
                seed: i,
              }))
              const near = all.toSorted((a, b) => Math.abs(a.d - 1382) - Math.abs(b.d - 1382))
              const cases = { 0: [], 10: near.slice(0, 10), 40: [...all, ...extra] }
              for (const [n, list] of Object.entries(cases)) {
                m.show(list)
                draws['both, ' + n] = count()
              }
              info.autoReset = true
              const times = { 0: [], 10: [], 40: [] }
              const shows = { 0: [], 10: [], 40: [] }
              const keys = Object.keys(cases)
              for (let i = 0; i < 110; i++)
                for (let k = 0; k < 3; k++) {
                  const n = keys[(i + k) % 3]
                  const at = performance.now()
                  m.show(cases[n])
                  shows[n].push(performance.now() - at)
                  // The first frame after show() also uploads the new instances: time the second.
                  frame()
                  if (i >= 5) times[n].push(frame())
                  await new Promise((r) => setTimeout(r))
                }
              const at = (list, q) => list.toSorted((a, b) => a - b)[Math.floor(q * (list.length - 1))]
              const stats = (o) =>
                Object.fromEntries(
                  Object.entries(o).map(([n, l]) => [
                    n,
                    { n: l.length, median: at(l, 0.5), p95: at(l, 0.95) },
                  ]),
                )
              return { ...lab.facts(lab.tree(1382)), draws, frame: stats(times), show: stats(shows) }
            }),
        },
      ],
      seeds,
      { options: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 } },
    )
  },
}

try {
  await start()
  await jobs[job]()
} finally {
  await browser?.close()
  if (server) process.kill(-server.pid)
}
