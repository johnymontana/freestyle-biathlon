import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from 'yaml'
import { notes, render } from '../scripts/cast.mjs'
import { moves } from '../src/freestyle.js'
import { cast, crews, PALETTE, persona, SILHOUETTES, TRAITS, validateCast } from '../src/rivals/personas.js'

// The cast bible (#163): docs/cast is the source, src/rivals/cast.js is generated from it.
const root = new URL('../', import.meta.url)
const vault = new URL('docs/cast/', root)
const ontology = parse(readFileSync(new URL('ontology.yaml', vault), 'utf8'))
const riderNotes = notes('Rider')
const crewNotes = notes('Crew')

// Ids from #52 that shipped before the cast bible. Ids are permanent: never drop or reuse one.
const SHIPPED = Array.from({ length: 12 }, (_, i) => 'rider-' + String(i + 1).padStart(2, '0'))
const PRONOUNS = ['she/her', 'he/him', 'they/them']
const STANCES = ['rival', 'wary', 'neutral', 'friendly']
const hex = /^#[0-9a-f]{6}$/

test('the vault holds twelve riders and four crews that follow its ontology', () => {
  assert.equal(riderNotes.length, 12)
  assert.equal(crewNotes.length, 4)
  const links = Object.values(ontology.relationships).map((r) => r.type)
  assert.deepEqual(links.toSorted(), ['ALLY', 'MEMBER_OF', 'MENTORS', 'RIVAL'])
  for (const [folder, list, node] of [
    ['Rider', riderNotes, ontology.nodes.rider],
    ['Crew', crewNotes, ontology.nodes.crew],
  ]) {
    assert.equal(node.label, folder)
    for (const { file, meta, body } of list) {
      assert.equal(meta.type, folder, file)
      assert.equal(file, meta.name + '.md', file + ' needs a matching quoted name')
      assert.equal(body.split('\n')[0], '# ' + meta.title, file)
      for (const key of Object.keys(meta)) {
        if (key === 'type' || links.includes(key)) continue
        assert.ok(key in node.properties && key !== 'body', `${file} unknown property ${key}`)
      }
      // Relative Markdown links in the prose resolve, so the vault reads on GitHub too.
      for (const [, link] of body.matchAll(/\]\(([^)\s]+)\)/g))
        if (!/^(?:https?:|#)/.test(link))
          assert.ok(existsSync(new URL(link, new URL(folder + '/' + file, vault))), `${file} links ${link}`)
    }
  }
  for (const { file, meta, body } of riderNotes) {
    assert.equal(meta.MEMBER_OF?.length, 1, file + ' belongs to exactly one crew')
    // The prose repeats the look and riding lines; keep it in step with the frontmatter.
    for (const slot of ['jacket', 'trousers', 'trim', 'headwear', 'skis'])
      assert.ok(body.includes('`' + meta[slot] + '`'), `${file} describes its ${slot} colour`)
    assert.ok(
      body.includes(
        `Role: ${meta.role}. Signature trick: ${meta.signature}. Toward the player: ${meta.stance}. ${meta.stance_reason}`,
      ),
      file,
    )
    assert.ok(body.includes(meta.voice), file + ' quotes its voice direction')
    const pack = meta.pack === 'none' ? 'no pack' : meta.pack + ' pack'
    assert.ok(body.includes(`Silhouette: ${meta.build} build, ${meta.headwear_style}, ${pack}.`), file)
  }
})

test('src/rivals/cast.js is generated from the vault and up to date', async () => {
  assert.equal(
    readFileSync(new URL('src/rivals/cast.js', root), 'utf8'),
    await render(),
    'run `pnpm cast` and commit the result',
  )
})

test('every rider has every field, and ids and names are unique', () => {
  assert.deepEqual(
    cast.map((p) => p.id),
    SHIPPED,
  )
  validateCast(cast)
  const shorts = new Set()
  const signatures = new Set(Object.keys(moves))
  for (const p of cast) {
    assert.equal(persona(p.id), p)
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.palette) && Object.isFrozen(p.silhouette), p.id)
    assert.ok(!/^Rider /.test(p.name), p.id + ' still has a placeholder name')
    assert.equal(p.name.split(' ')[0], p.short, p.id + ' short name is the first name')
    assert.ok(!shorts.has(p.short[0]), p.id + ' first initials stay distinct for callouts')
    shorts.add(p.short[0])
    assert.ok(PRONOUNS.includes(p.pronouns), p.id)
    for (const f of ['role', 'home', 'story', 'voice']) assert.match(p[f], /\S/, `${p.id} ${f}`)
    assert.ok(!p.story.includes('\n') && p.story.length <= 120, p.id + ' story is one line')
    assert.deepEqual(Object.keys(p.palette), PALETTE, p.id)
    for (const slot of PALETTE) assert.match(p.palette[slot], hex, `${p.id} ${slot}`)
    assert.equal(p.colour, p.palette.jacket, p.id + ' colour is the jacket')
    for (const [k, options] of Object.entries(SILHOUETTES))
      assert.ok(options.includes(p.silhouette[k]), `${p.id} ${k} ${p.silhouette[k]}`)
    assert.ok(signatures.has(p.signature), `${p.id} signature ${p.signature}`)
    assert.ok(STANCES.includes(p.stance), `${p.id} stance ${p.stance}`)
    assert.ok(/\S/.test(p.stanceReason) && p.stanceReason.length <= 100, p.id + ' stance reason is one line')
    for (const t of TRAITS) assert.ok(p[t] >= 0 && p[t] <= 1, `${p.id} ${t}`)
  }
})

// Build widens a rider by about 2 cm a side, too little to see at a distance or in a shadow, so
// headwear and pack alone tell the twelve outlines apart (#165).
test('every rider has its own headwear and pack', () => {
  const outlines = cast.map((p) => p.silhouette.headwear + ' + ' + p.silhouette.pack)
  assert.equal(new Set(outlines).size, cast.length, outlines.join(', '))
})

test('four crews of three, with the spread of roles #52 asks for', () => {
  assert.equal(crews.length, 4)
  const roles = (r) => cast.filter((p) => p.role === r).length
  for (const c of crews) {
    assert.match(c.trim, hex, c.id)
    assert.equal(c.members.length, 3, c.id)
    const members = c.members.map(persona)
    for (const p of members) {
      assert.equal(p.crew, c.id)
      assert.equal(p.palette.trim, c.trim, p.id + ' wears the crew trim')
    }
    assert.ok(members.filter((p) => p.role === 'expert').length <= 1, c.id + ' has at most one expert')
  }
  assert.equal(roles('expert'), 2)
  assert.equal(roles('novice'), 2)
  for (const r of ['sharpshooter', 'showman', 'bold', 'cautious']) assert.equal(roles(r), 1, r)
})

test('ally and rival links run both ways, and every rider has a rival', () => {
  for (const p of cast) {
    for (const key of ['allies', 'rivals', 'mentors'])
      for (const other of p[key]) {
        assert.ok(persona(other), `${p.id} ${key} ${other}`)
        assert.notEqual(other, p.id)
      }
    for (const other of p.allies) assert.ok(persona(other).allies.includes(p.id), `${p.id} ALLY ${other}`)
    for (const other of p.rivals) assert.ok(persona(other).rivals.includes(p.id), `${p.id} RIVAL ${other}`)
    for (const other of p.mentors)
      assert.ok(!persona(other).mentors.includes(p.id), `${p.id} MENTORS ${other}`)
    assert.ok(p.rivals.length, p.id + ' needs a rival')
  }
})

// Jackets stay apart under normal vision and the three dichromacies (Machado et al. 2009 at full
// severity), measured in OKLab, and apart from the player's jacket and the snow (ADR 0031).
const linear = (h) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
const VISION = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}
const oklab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const seen = (rgb, matrix) =>
  oklab(matrix.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))))
const apart = (a, b) =>
  Math.min(
    ...Object.values(VISION).map((m) => {
      const [p, q] = [seen(a, m), seen(b, m)]
      return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
    }),
  )
// The player's jacket as baked by the skier generator (RED, ORANGE, FLAME and DARK), and fresh snow.
const PLAYER = /RED, ORANGE, FLAME, DARK = (\S+), (\S+), (\S+), (\S+)\n/
  .exec(readFileSync(new URL('scripts/skier.py', root), 'utf8'))
  .slice(1)
  .map((h) => linear('#' + h.slice(2).toLowerCase()))
const SNOW = linear('#f4f7fb')
// About the smallest gap twelve jackets can keep from each other and the player's four colours
// under all four kinds of vision; the cast holds 0.065.
const GAP = 0.06

test('jacket colours stay apart from each other, the player and the snow under colour-blind vision', () => {
  const jackets = cast.map((p) => [p.id, linear(p.palette.jacket)])
  for (const [id, j] of jackets) {
    for (const p of PLAYER)
      assert.ok(apart(j, p) >= GAP, `${id} is close to the player's jacket: ${apart(j, p).toFixed(3)}`)
    assert.ok(apart(j, SNOW) >= GAP, `${id} is close to the snow`)
  }
  for (let i = 0; i < jackets.length; i++)
    for (let k = i + 1; k < jackets.length; k++) {
      const d = apart(jackets[i][1], jackets[k][1])
      assert.ok(d >= GAP, `${jackets[i][0]} and ${jackets[k][0]} are ${d.toFixed(3)} apart`)
    }
})

const relate = (() => {
  try {
    execFileSync('relate', ['--version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

test('a read-only Relate query returns twelve riders with their crews and links', { skip: !relate }, () => {
  const out = execFileSync(
    'relate',
    [
      'query',
      '--database',
      'docs/cast',
      '--snapshot-format',
      'markdown',
      '--read-only',
      '--mode',
      'jsonl',
      'MATCH (r:Rider)-[:MEMBER_OF]->(c:Crew) OPTIONAL MATCH (r)-[l:ALLY|RIVAL|MENTORS]->(o:Rider) ' +
        'RETURN r.name AS id, c.name AS crew, count(l) AS links ORDER BY id',
    ],
    { cwd: new URL('.', root), encoding: 'utf8' },
  )
  const rows = out.trim().split('\n').map(JSON.parse)
  assert.deepEqual(
    rows.map((r) => r.id),
    SHIPPED,
  )
  for (const r of rows) {
    const p = persona(r.id)
    assert.equal(r.crew, p.crew)
    assert.equal(r.links, p.allies.length + p.rivals.length + p.mentors.length, r.id)
  }
})
