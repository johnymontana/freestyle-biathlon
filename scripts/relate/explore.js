// #382, the dev-server-only exception to #23 ground rule 3. A developer
// types query text here. Neither a saved file nor a URL supplies that text.
import heightUrl from '../../src/assets/geo/glacier.bin?url'
import { unpack } from '../../src/terrain.js'
import { lines, makeCourse } from '../../src/geo.js'
import { readCapture } from '../../src/heat-capture.js'
import { start } from '../../src/relate/boot.js'
import { createEngine, explain } from '../../src/relate/engine.js'
import { graphView } from '../../src/relate/graph-view.js'
import { sizes } from '../../src/relate/statements/career.js'
import { inspection, rowLimit } from '../../src/relate/statements/explore.js'
import { graphRows, openGraph } from './explore-store.js'

const byId = (id) => document.getElementById(id)
const json = (value) => JSON.stringify(value, null, 2)
const source = byId('source')
const file = byId('capture')
const controls = byId('controls')
const status = byId('status')
const reads = byId('reads')
const query = byId('query')
const params = byId('params')
let engine, grid, store, view

function choices() {
  const capture = source.value === 'capture'
  const field = ['mind', 'paddock'].includes(source.value) || (capture && !file.files.length)
  byId('courseChoice').hidden = !field && source.value !== 'pack'
  byId('fileChoice').hidden = !capture
  byId('riderChoice').hidden = source.value !== 'mind'
  for (const label of document.querySelectorAll('.field')) label.hidden = !field
}

async function action(message, fn) {
  controls.disabled = true
  byId('results').hidden = true
  status.className = ''
  status.textContent = message
  try {
    await fn()
  } catch (error) {
    status.className = 'error'
    status.textContent = error.message
  } finally {
    controls.disabled = false
  }
}

function results(rows, plan) {
  const table = byId('table')
  table.replaceChildren()
  const columns = Object.keys(rows[0] ?? {})
  const header = table.createTHead().insertRow()
  for (const name of columns) header.appendChild(document.createElement('th')).textContent = name
  const body = table.createTBody()
  for (const row of rows) {
    const tr = body.insertRow()
    for (const key of columns) {
      const value = row[key]
      tr.insertCell().textContent = typeof value === 'string' ? value : JSON.stringify(value)
    }
  }
  byId('plan').textContent = json(plan)
  byId('results').hidden = false
  const graph = graphRows(rows)
  byId('drawing').hidden = !graph.nodes.length
  if (graph.nodes.length) {
    view.clear()
    view.update(graph)
  }
}

async function run() {
  if (!store) throw new Error('Open a graph first.')
  const values = JSON.parse(params.value)
  if (!values || typeof values !== 'object' || Array.isArray(values))
    throw new Error('Use a JSON object for the parameters.')
  const statement = inspection(query.value)
  const samples = []
  let plan, rows
  try {
    plan = explain(store.handle, statement.explain, values)
    rows = await engine.call(store.handle, statement.read, values, samples)
  } catch (error) {
    if (store.source === 'pack' && /WriteOnReadOnlyAccessDatabase|NoVariablesInScope/.test(error.message))
      throw new Error('Course packs are read-only. Use a query that returns rows.')
    throw error
  }
  if (!rows) throw new Error('Relate stopped. Reload the page.')
  const [size] = await engine.call(store.handle, sizes)
  byId('size').textContent = size.nodes + ' nodes · ' + size.rels + ' relationships'
  const shown = rows.slice(0, rowLimit)
  results(shown, plan)
  const count = shown.length === 1 ? '1 row' : shown.length + ' rows'
  status.textContent = count + ' · ' + samples[0].toFixed(2) + ' ms'
}

function choose() {
  const read = store.reads.find(({ statement }) => statement.name === reads.value)
  query.value = read.statement.text
  params.value = json(read.params)
  return run()
}

async function courseFor(id) {
  if (!grid) {
    const response = await fetch(heightUrl)
    if (!response.ok) throw new Error('Could not load Glacier terrain.')
    const body = response.body.pipeThrough(new DecompressionStream('gzip'))
    grid = unpack(await new Response(body).arrayBuffer())
  }
  return makeCourse(grid, id)
}

async function open(name) {
  const kind = source.value
  const count = byId('count').valueAsNumber
  const seed = byId('seed').valueAsNumber
  const index = byId('index').valueAsNumber - 1
  const log = kind === 'capture' && file.files.length ? readCapture(await file.files[0].text()) : null
  const example = kind === 'career' || kind === 'feud'
  if (kind !== 'pack' && !log && !example) {
    if (
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 7
    )
      throw new Error('Enter a whole-number seed and 1–7 rivals.')
    if (kind === 'mind' && (!Number.isInteger(index) || index < 0 || index >= count))
      throw new Error('Choose a rival in this field.')
  }
  const id = log?.course.id ?? byId('course').value
  const course = example || !lines.some((line) => line.id === id) ? null : await courseFor(id)
  const next = await openGraph(engine, course, { source: kind, count, seed, index, log })
  if (!next.handle) throw new Error('Could not open the graph.')
  if (store) await (store.close ? store.close() : engine.free(store.handle))
  store = { ...next, source: kind }
  byId('title').textContent = store.title
  byId('size').textContent = ''
  reads.replaceChildren(...store.reads.map(({ statement }) => new Option(statement.name, statement.name)))
  if (name) reads.value = name
  await choose()
}

async function init() {
  engine = createEngine({ ...(await start()), timeoutMs: 5000 })
  view = graphView(byId('graph'), {
    onSelect: (node, links) => (byId('selected').textContent = node ? json({ ...node, links }) : ''),
  })
  byId('graph').onkeydown = (event) => {
    if (event.key === 'ArrowRight') view.select(1)
    if (event.key === 'ArrowLeft') view.select(-1)
  }
  for (const { id, name } of lines) byId('course').add(new Option(name, id, false, id === 'rising-wolf'))
  source.onchange = file.onchange = choices
  choices()
  query.readOnly = params.readOnly = false
  byId('open').onclick = () => action('Opening graph…', () => open())
  byId('run').onclick = () => action('Running…', run)
  reads.onchange = () => action('Running…', choose)
  for (const button of byId('examples').querySelectorAll('button')) {
    button.onclick = () => {
      source.value = button.dataset.source
      choices()
      action('Opening example…', () => open(button.value))
    }
  }
  await open()
}

if (import.meta.env.DEV) action('Opening Rising Wolf…', init)
