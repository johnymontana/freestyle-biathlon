import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { parse } from 'yaml'

const root = new URL('../', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')
const vault = 'docs/adr/'
const files = readdirSync(new URL(vault + 'ADR/', root)).filter((f) => f.endsWith('.md') && f !== 'index.md')
const ontology = parse(read(vault + 'ontology.yaml'))
const links = Object.values(ontology.relationships).map((r) => r.type)

test('numbered ADRs follow the Relate ontology and document review separately from availability', () => {
  assert.equal(ontology.nodes.decision.label, 'ADR')
  assert.equal(ontology.nodes.decision.properties.name.key, true)
  assert.deepEqual(links.toSorted(), ['DEPENDS_ON', 'REFINES', 'SUPERSEDES'])
  const properties = Object.keys(ontology.nodes.decision.properties)
  const index = read(vault + 'README.md')
  assert.ok(files.length)
  for (const file of files) {
    assert.match(file, /^\d{4}\.md$/)
    const source = read(vault + 'ADR/' + file)
    const match = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    assert.ok(match, file + ' needs YAML frontmatter')
    const meta = parse(match[1])
    const body = match[2].trim()
    assert.equal(meta.type, 'ADR', file)
    assert.equal(meta.name, file.slice(0, 4), file + ' needs a matching quoted ID')
    assert.match(meta.title, /\S/, file)
    assert.match(meta.area, /\S/, file)
    assert.ok(['proposed', 'accepted', 'rejected', 'superseded'].includes(meta.status), file)
    assert.ok(['planned', 'implemented', 'historical'].includes(meta.availability), file)
    assert.ok(index.includes('](ADR/' + file + ')'), file + ' missing from the index')
    assert.equal(body.split('\n')[0], '# ADR ' + meta.name + ' — ' + meta.title, file)
    assert.match(body, /^## Decision\s+[^#\s]/m, file)
    assert.ok(Array.isArray(meta.governs) && meta.governs.length, file + ' needs a governs list')
    for (const path of meta.governs)
      assert.ok(existsSync(new URL(path, root)), file + ' governs missing ' + path)
    if (meta.status === 'proposed') {
      assert.ok(!('decided' in meta || 'decided_by' in meta), file)
    } else {
      assert.match(meta.decided, /^(?:\d{4}-\d{2}-\d{2}|not recorded)$/, file)
      assert.ok(['maintainer', 'not recorded'].includes(meta.decided_by), file)
      assert.match(body, /^## Reason\s+[^#\s]/m, file)
    }
    for (const [key, value] of Object.entries(meta)) {
      if (key === 'type') continue
      if (!links.includes(key)) {
        assert.ok(properties.includes(key) && key !== 'body', file + ' unknown property ' + key)
        continue
      }
      assert.ok(Array.isArray(value) && value.length, file + ' needs a list under ' + key)
      for (const link of value) {
        const target = /^\[\[ADR\/(\d{4})\]\]$/.exec(link)?.[1]
        assert.ok(target && target !== meta.name && files.includes(target + '.md'), file + ' invalid ' + link)
        assert.ok(body.includes('](' + target + '.md)'), file + ' missing Markdown link to ' + link)
      }
    }
  }
})

test('local documentation links, screenshots and ADR evidence resolve', () => {
  const docs = [
    ...readdirSync(root).filter((name) => name.endsWith('.md')),
    ...readdirSync(new URL('docs/', root))
      .filter((name) => name.endsWith('.md'))
      .map((name) => 'docs/' + name),
    vault + 'README.md',
    ...files.map((file) => vault + 'ADR/' + file),
  ]
  for (const file of docs) {
    const markdown = read(file).replace(/```[\s\S]*?```/g, '')
    for (const [, link] of markdown.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:https?:|#)/.test(link)) continue
      const path = new URL(link.split('#')[0], new URL(file, root))
      assert.ok(existsSync(path), file + ' broken link to ' + link)
    }
  }
})
