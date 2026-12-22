import { parseAst } from 'vite'

// The minifier drops JavaScript comments but not the ones inside shaders, which it sees as text. In
// this project's own modules, blank the comment lines of template literals that hold GLSL.
// Everything else stays as it is: other strings, other template literals and installed packages.
const GLSL = /\b(?:vec[234]|mat[34]|float(?=\s)|gl_[A-Z]\w+)\b[^;`]*;|#include </
// A whole line, unless it opens or closes a block comment, as `//*/` does.
const COMMENT = /(?<=\n)[ \t]*\/\/(?!.*(?:\/\*|\*\/)).*(?=\n)/g

function literals(node, found = []) {
  if (Array.isArray(node)) for (const child of node) literals(child, found)
  else if (node && typeof node === 'object') {
    if (node.type === 'TemplateLiteral') found.push(node)
    for (const key in node) if (key !== 'loc') literals(node[key], found)
  }
  return found
}

// The module's code without them, or null for one that is not the project's or has none.
export function stripShaderComments(code, id, root) {
  if (!id.startsWith(root + '/src/') || !id.endsWith('.js') || id.includes('/node_modules/')) return null
  if (!code.includes('`')) return null
  let out = code
  // From the end, so earlier offsets stay true.
  const parts = literals(parseAst(code))
    .filter(({ start, end }) => {
      const tagged = /\/\*\s*glsl\s*\*\/\s*$/.test(code.slice(0, start))
      return tagged || GLSL.test(code.slice(start, end))
    })
    .flatMap((t) => t.quasis)
  for (const { start, end } of parts.sort((a, b) => b.start - a.start))
    out = out.slice(0, start) + out.slice(start, end).replace(COMMENT, '') + out.slice(end)
  return out === code ? null : out
}
