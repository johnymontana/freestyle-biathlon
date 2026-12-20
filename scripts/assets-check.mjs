// Asset pipeline check. Reports which generators this machine can run, and with --run
// regenerates their assets in a temporary git worktree and compares them with the
// tracked files. Tracked assets and Blender scenes in .cache-assets are never touched.
// See docs/assets.md#check-the-asset-pipeline.
//
//   pnpm assets:check                  list the tools and which generators are ready
//   pnpm assets:check -- --run         run every ready generator and compare its output
//   pnpm assets:check -- --run skier   run only the named generators
//
// Tool locations can be overridden with BLENDER (a Blender 4.5 binary), BLENDER_PYTHON
// (a Python with bpy 4.5), AUDIO_PYTHON (a Python with numpy and scipy) and KOKORO_DIR
// (the directory holding kokoro-v1.0.onnx and voices-v1.0.bin).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CACHE = join(ROOT, '.cache-assets')
const GLTFPACK = join(CACHE, 'tools/node_modules/gltfpack')
const MODELS = 'src/assets/models/'
const AUDIO = 'src/assets/audio/'

export const GENERATORS = [
  { name: 'skier', tool: 'blender', script: 'scripts/skier.py', outputs: [MODELS + 'skier.glb'] },
  {
    name: 'helicopter',
    tool: 'blender',
    script: 'scripts/helicopter.py',
    outputs: [MODELS + 'helicopter.glb'],
  },
  { name: 'venue', tool: 'blender', script: 'scripts/venue.py', outputs: [MODELS + 'venue.glb'] },
  {
    name: 'nature',
    tool: 'blender',
    script: 'scripts/nature.py',
    outputs: [MODELS + 'wildlife.glb', MODELS + 'forest.glb'],
  },
  {
    name: 'score',
    tool: 'audio',
    script: 'scripts/audio/score.py',
    outputs: [
      ...['lift-off', 'night-line', 'cold-snap'].map((name) => AUDIO + name + '.mp3'),
      // The race music stems and stingers (#180).
      ...['lift-off', 'night-line', 'cold-snap'].flatMap((name) =>
        ['drums', 'bass', 'harmony', 'lead'].map((stem) => `${AUDIO}stems/${name}-${stem}.mp3`),
      ),
      AUDIO + 'stems/stingers.mp3',
      AUDIO + 'stems.json',
    ],
  },
  {
    name: 'slope',
    tool: 'audio',
    script: 'scripts/audio/slope.py',
    outputs: [AUDIO + 'slope.mp3', AUDIO + 'slope.json'],
  },
  {
    name: 'booth',
    tool: 'voice',
    script: 'scripts/audio/booth.py',
    outputs: [AUDIO + 'booth.mp3', AUDIO + 'booth.json', AUDIO + 'calls.mp3', AUDIO + 'calls.json'],
  },
]

const run = (cmd, args, options = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...options })
const ok = (cmd, args, options) => {
  const result = run(cmd, args, options)
  return result.status === 0 ? result.stdout.trim() : null
}
const firstLine = (text) => text?.split('\n')[0] ?? null
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Parse the JSON chunk of a binary glTF file. */
export function glbJson(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('Not a binary glTF file')
  const length = view.getUint32(12, true)
  if (view.getUint32(16, true) !== 0x4e4f534a) throw new Error('The first glTF chunk is not JSON')
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
}

/** The parts of a glTF that the game depends on: names, bones, shape keys and counts. */
export function glbStructure(json) {
  const count = (index) => (index === undefined ? 0 : json.accessors[index].count)
  const nodes = json.nodes ?? []
  // gltfpack keeps names on nodes. Name each mesh after the first node that uses it.
  const owner = (index) => nodes.find((node) => node.mesh === index)?.name ?? ''
  return {
    nodes: nodes.map((node) => node.name ?? ''),
    materials: (json.materials ?? []).map((material) => material.name ?? ''),
    skins: (json.skins ?? []).map((skin) => ({
      name: skin.name ?? '',
      joints: skin.joints.map((joint) => nodes[joint].name ?? ''),
    })),
    meshes: (json.meshes ?? []).map((mesh, index) => ({
      name: mesh.name ?? owner(index),
      shapeKeys: mesh.extras?.targetNames ?? [],
      primitives: mesh.primitives.map((primitive) => ({
        attributes: Object.keys(primitive.attributes).sort(),
        vertices: count(primitive.attributes.POSITION),
        indices: count(primitive.indices),
        targets: primitive.targets?.length ?? 0,
        material: primitive.material ?? null,
      })),
    })),
  }
}

/** List the paths at which two plain JSON values differ, up to `limit` entries. */
export function differences(expected, actual, path = '', out = [], limit = 20) {
  if (out.length >= limit) return out
  if (typeof expected !== 'object' || expected === null || typeof actual !== 'object' || actual === null) {
    if (expected !== actual)
      out.push(`${path || '(root)'}: ${JSON.stringify(expected)} → ${JSON.stringify(actual)}`)
    return out
  }
  if (Array.isArray(expected) !== Array.isArray(actual)) {
    out.push(`${path || '(root)'}: array and object differ`)
    return out
  }
  if (Array.isArray(expected) && expected.length !== actual.length)
    out.push(`${path}.length: ${expected.length} → ${actual.length}`)
  for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const next = Array.isArray(expected) ? `${path}[${key}]` : `${path}.${key}`
    if (!(key in expected)) out.push(`${next}: added`)
    else if (!(key in actual)) out.push(`${next}: removed`)
    else differences(expected[key], actual[key], next, out, limit)
    if (out.length >= limit) break
  }
  return out
}

function mp3Format(path) {
  const text = ok('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration:stream=sample_rate,channels,bit_rate',
    '-of',
    'json',
    path,
  ])
  if (!text) return null
  const { streams, format } = JSON.parse(text)
  const [stream] = streams
  const number = (value) => (value === undefined ? null : +value)
  return {
    sampleRate: number(stream.sample_rate),
    channels: number(stream.channels),
    bitRate: number(stream.bit_rate),
    duration: number(format.duration),
  }
}

/** Compare one regenerated file with its tracked bytes. Returns a list of structural problems. */
export function compareFile(path, expected, actual, { probe = mp3Format, tracked, regenerated } = {}) {
  if (path.endsWith('.glb'))
    return differences(glbStructure(glbJson(expected)), glbStructure(glbJson(actual)))
  if (path.endsWith('.json')) return differences(JSON.parse(expected), JSON.parse(actual))
  if (path.endsWith('.mp3')) {
    const [a, b] = [probe(tracked), probe(regenerated)]
    if (!a || !b) return ['ffprobe could not read the file']
    const problems = []
    for (const key of ['sampleRate', 'channels', 'bitRate'])
      if (a[key] !== null && b[key] !== null && a[key] !== b[key])
        problems.push(`${key}: ${a[key]} → ${b[key]}`)
    // One MPEG frame at 44.1 kHz lasts 26 ms. Encoders may pad by a frame.
    if (a.duration === null || b.duration === null) problems.push('ffprobe reported no duration')
    else if (Math.abs(a.duration - b.duration) > 0.05)
      problems.push(`duration: ${a.duration} s → ${b.duration} s`)
    return problems
  }
  return []
}

function pythonModules(python, modules) {
  const code = `import importlib, importlib.metadata\nfor m in ${JSON.stringify(modules)}:\n    mod = importlib.import_module(m)\n    try:\n        v = importlib.metadata.version(m)\n    except Exception:\n        v = getattr(mod, '__version__', '?')\n    print(m, v)`
  const text = python && ok(python, ['-c', code])
  return text ? Object.fromEntries(text.split('\n').map((line) => line.split(' '))) : null
}

// The pinned Blender release. Other versions export different GLBs.
export const BLENDER_SERIES = '4.5.'

/** Find the tools on this machine. Each entry is null when missing. */
export function detectTools(env = process.env) {
  const tools = { missing: {} }

  const bpyPython = [env.BLENDER_PYTHON, join(CACHE, 'blender/bin/python')].find((p) => p && existsSync(p))
  const bpy = bpyPython && ok(bpyPython, ['-c', 'import bpy; print(bpy.app.version_string)'])
  const binary = [env.BLENDER, 'blender', '/Applications/Blender.app/Contents/MacOS/Blender'].find(
    (p) => p && ok(p, ['--version']),
  )
  const binaryVersion = binary && /Blender (\S+)/.exec(ok(binary, ['--version']))?.[1]
  const pinned = (version) => version?.startsWith(BLENDER_SERIES)
  if (bpy && !pinned(bpy)) tools.missing.blender = `Blender 4.5.4: bpy in ${bpyPython} is ${bpy}`
  else if (!bpy && binary && !pinned(binaryVersion))
    tools.missing.blender = `Blender 4.5.4: ${binary} is ${binaryVersion ?? 'an unknown version'}`
  else if (bpy) tools.blender = { version: `bpy ${bpy}`, command: (script) => [bpyPython, [script]] }
  else if (binary)
    tools.blender = {
      version: `Blender ${binaryVersion}`,
      command: (script) => [
        binary,
        ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--'],
      ],
    }
  else tools.missing.blender = 'Blender 4.5.4, or bpy 4.5.4 in .cache-assets/blender'

  tools.gltfpack = existsSync(join(GLTFPACK, 'cli.js'))
    ? JSON.parse(readFileSync(join(GLTFPACK, 'package.json'), 'utf8')).version
    : null
  if (!tools.gltfpack) tools.missing.gltfpack = 'gltfpack 0.25.0 in .cache-assets/tools'

  const encoders = ok('ffmpeg', ['-hide_banner', '-encoders'])
  tools.ffmpeg = encoders?.includes('libmp3lame') ? firstLine(ok('ffmpeg', ['-version'])) : null
  if (!tools.ffmpeg) tools.missing.ffmpeg = 'FFmpeg with libmp3lame'

  let modules = null
  const audioPython = [env.AUDIO_PYTHON, join(CACHE, 'audio/bin/python'), 'python3'].find(
    (p) => (modules = pythonModules(p, ['numpy', 'scipy'])),
  )
  tools.python = audioPython ? { path: audioPython, modules } : null
  if (!tools.python) tools.missing.python = 'a Python 3 with numpy and scipy'

  const kokoro = audioPython && pythonModules(audioPython, ['kokoro_onnx'])
  tools.kokoro = kokoro?.kokoro_onnx ?? null
  if (!tools.kokoro) tools.missing.kokoro = 'kokoro-onnx 0.6.1 in the audio Python'

  const voiceDir = [env.KOKORO_DIR, join(CACHE, 'kokoro')].find(
    (dir) => dir && ['kokoro-v1.0.onnx', 'voices-v1.0.bin'].every((file) => existsSync(join(dir, file))),
  )
  tools.voiceModel = voiceDir ?? null
  if (!voiceDir)
    tools.missing.voiceModel = 'kokoro-v1.0.onnx and voices-v1.0.bin in KOKORO_DIR or .cache-assets/kokoro'
  return tools
}

/** The tools each generator needs, by key in detectTools().missing. */
export const NEEDS = {
  blender: ['blender', 'gltfpack'],
  audio: ['ffmpeg', 'python'],
  voice: ['ffmpeg', 'python', 'kokoro', 'voiceModel'],
}

export const missingFor = (generator, tools) => NEEDS[generator.tool].filter((key) => key in tools.missing)

function generate(generator, tools, tree) {
  const [cmd, args] =
    generator.tool === 'blender'
      ? tools.blender.command(generator.script)
      : [tools.python.path, [generator.script, ...(generator.tool === 'voice' ? [tools.voiceModel] : [])]]
  const start = performance.now()
  const result = run(cmd, args, { cwd: tree, maxBuffer: 1 << 28 })
  const seconds = (performance.now() - start) / 1000
  return {
    seconds,
    status: result.status,
    signal: result.signal,
    log: (result.stderr || result.stdout || '').trim().split('\n').slice(-8),
  }
}

/**
 * Fill a temporary worktree with HEAD, the working tree's changes to tracked files and its
 * untracked files that Git does not ignore. Throws if the local changes cannot be applied.
 */
function fillScratchTree(tree) {
  const add = run('git', ['worktree', 'add', '--detach', '--quiet', tree, 'HEAD'], { cwd: ROOT })
  if (add.status !== 0) throw new Error(add.stderr)
  const diff = ['diff', '--no-ext-diff', '--no-color', '--no-textconv', '--binary', 'HEAD']
  const patch = run('git', diff, { cwd: ROOT, maxBuffer: 1 << 30 }).stdout
  const apply = patch && run('git', ['apply', '--whitespace=nowarn'], { cwd: tree, input: patch })
  if (apply && apply.status !== 0) throw new Error('Could not apply local changes: ' + apply.stderr)
  const others = run('git', ['ls-files', '--others', '--exclude-standard', '-z'], { cwd: ROOT }).stdout
  for (const path of others.split('\0').filter(Boolean)) {
    mkdirSync(dirname(join(tree, path)), { recursive: true })
    cpSync(join(ROOT, path), join(tree, path))
  }
  symlinkSync(join(ROOT, 'node_modules'), join(tree, 'node_modules'))
  mkdirSync(join(tree, '.cache-assets'))
  if (existsSync(join(CACHE, 'tools'))) symlinkSync(join(CACHE, 'tools'), join(tree, '.cache-assets/tools'))
}

function removeScratchTree(tree) {
  run('git', ['worktree', 'remove', '--force', tree], { cwd: ROOT })
  rmSync(tree, { recursive: true, force: true })
  run('git', ['worktree', 'prune'], { cwd: ROOT })
}

function report(tools) {
  const version = (value) => value ?? 'missing'
  console.log('| Tool | Version |\n|---|---|')
  console.log(`| Blender | ${version(tools.blender?.version)} |`)
  console.log(`| gltfpack | ${version(tools.gltfpack)} |`)
  console.log(`| FFmpeg with libmp3lame | ${version(tools.ffmpeg)} |`)
  const modules = tools.python?.modules
  console.log(
    `| Python numpy, scipy | ${modules ? `${tools.python.path}: numpy ${modules.numpy}, scipy ${modules.scipy}` : 'missing'} |`,
  )
  console.log(`| kokoro-onnx | ${version(tools.kokoro)} |`)
  console.log(`| Kokoro voice model | ${version(tools.voiceModel)} |\n`)
  console.log('| Generator | Outputs | Ready |\n|---|---|---|')
  for (const generator of GENERATORS) {
    const missing = missingFor(generator, tools)
    const outputs = generator.outputs.map((path) => path.split('/').pop()).join(', ')
    console.log(
      `| ${generator.name} | ${outputs} | ${missing.length ? 'no: ' + missing.map((key) => tools.missing[key]).join('; ') : 'yes'} |`,
    )
  }
}

export function parseArgs(argv) {
  const flags = argv.filter((arg) => arg.startsWith('-'))
  const names = argv.filter((arg) => !arg.startsWith('-'))
  const badFlags = flags.filter((flag) => flag !== '--run' && flag !== '--')
  if (badFlags.length) throw new Error(`Unknown option: ${badFlags.join(', ')}`)
  const unknown = names.filter((name) => !GENERATORS.some((g) => g.name === name))
  if (unknown.length) throw new Error(`Unknown generator: ${unknown.join(', ')}`)
  if (names.length && !flags.includes('--run')) throw new Error('Name generators only with --run')
  return { run: flags.includes('--run'), names }
}

function main(argv) {
  const options = parseArgs(argv)
  const tools = detectTools()
  report(tools)
  if (!options.run) return 0
  const chosen = GENERATORS.filter((g) => !options.names.length || options.names.includes(g.name))

  // Ctrl-C reaches the generator too. Let it stop, then remove the worktree.
  let interrupted = false
  const stop = () => (interrupted = true)
  process.on('SIGINT', stop).on('SIGTERM', stop)
  let failed = false
  let compared = 0
  const tree = mkdtempSync(join(tmpdir(), 'glacier-assets-'))
  try {
    fillScratchTree(tree)
    console.log('\n| Generator | Seconds | File | Bytes | Structure |\n|---|---:|---|---|---|')
    for (const generator of chosen) {
      if (interrupted) break
      if (missingFor(generator, tools).length) {
        // A generator named on the command line must run.
        if (options.names.length) failed = true
        console.log(`| ${generator.name} | | | skipped | tools missing |`)
        continue
      }
      const expected = Object.fromEntries(
        generator.outputs.map((path) => [path, readFileSync(join(tree, path))]),
      )
      const result = generate(generator, tools, tree)
      if (result.signal) interrupted = true
      if (result.status !== 0) {
        failed = true
        console.log(
          `| ${generator.name} | ${result.seconds.toFixed(1)} | | | FAILED (exit ${result.status}) |`,
        )
        console.error(result.log.join('\n'))
        continue
      }
      for (const path of generator.outputs) {
        const actual = readFileSync(join(tree, path))
        const same = sha256(actual) === sha256(expected[path])
        const problems = same
          ? []
          : compareFile(path, expected[path], actual, {
              tracked: join(ROOT, path),
              regenerated: join(tree, path),
            })
        if (problems.length) failed = true
        compared += 1
        const bytes = same ? 'identical' : `${expected[path].length} → ${actual.length}`
        console.log(
          `| ${generator.name} | ${result.seconds.toFixed(1)} | ${path} | ${bytes} | ${problems.length ? problems.join('; ') : 'match'} |`,
        )
      }
    }
  } finally {
    removeScratchTree(tree)
    process.off('SIGINT', stop).off('SIGTERM', stop)
  }
  if (interrupted) {
    console.error('\nInterrupted.')
    return 130
  }
  if (!compared) {
    console.error('\nNo generator ran, so nothing was compared.')
    return 1
  }
  if (failed) console.error('\nA generator failed or its output differs in structure from the tracked asset.')
  return failed ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
