import assert from 'node:assert/strict'
import test from 'node:test'
import { stripShaderComments } from '../scripts/shader-comments.mjs'

const strip = (code, id = '/repo/src/a.js') => stripShaderComments(code, id, '/repo')

test('comment lines go from shader literals, tagged or plain, and lines keep their numbers', () => {
  const shader = 'const a = `\n  // Snow.\n  float x = 1.; // kept, on a line of code\n  #include <fog>\n`\n'
  const out = strip(shader)
  assert.equal(out, shader.replace('  // Snow.', ''))
  assert.equal(strip('const a = /* glsl */ `\n// Only this\nx\n`\n'), 'const a = /* glsl */ `\n\nx\n`\n')
  // On either side of a value.
  const parts = 'const a = `\n// one\nvec3 p = ${v};\n// two\n`\n'
  assert.equal(strip(parts), 'const a = `\n\nvec3 p = ${v};\n\n`\n')
  // A comment that runs into a value would leave the value behind.
  assert.equal(strip('const a = `\nfloat y = 1.;\n// is ${v} high\n`\n'), null)
})

test('nothing else changes', () => {
  for (const code of [
    // A comment of the module, which the minifier takes.
    '// A note\nconst a = 1\n',
    // A URL in a string, and one that starts a line of a plain template literal.
    "const a = 'https://example.com/x'\n",
    'const a = `see\n//example.com/x\nfor more`\n',
    'const page = `<style>\n// not a shader\np { float: left; }\n</style>`\n',
    // The switch that opens or closes a block comment.
    'const a = `\n/*\nfloat y = 1.;\n//*/\nfloat z = 2.;\n`\n',
    '/*\nold()\n//*/\nconst b = `float z = 2.;`\n',
  ])
    assert.equal(strip(code), null, code)
})

test('only this project’s own modules are read', () => {
  const code = 'const a = `\n// Snow.\nfloat x = 1.;\n`\n'
  for (const id of [
    '/repo/node_modules/three/src/Three.TSL.js',
    '/repo/src/node_modules/x/src/a.js',
    '/repo/node_modules/.pnpm/three/node_modules/three/src/renderers/webgpu/WebGPUBackend.js',
    '/elsewhere/src/a.js',
    '/repo/scripts/a.js',
    '/repo/src/a.css',
  ])
    assert.equal(strip(code, id), null, id)
  assert.notEqual(strip(code, '/repo/src/deep/a.js'), null)
})
