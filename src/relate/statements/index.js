// Statement catalog convention: each statement is a frozen
// { name, text, kind, budgetMs }, where kind is 'schema', 'read' or 'write'.
// Each area adds a file beside this one and registers its statements here.
export const KINDS = Object.freeze(['schema', 'read', 'write'])

export function statement(name, text, kind, budgetMs) {
  if (!KINDS.includes(kind)) throw new Error(`${name}: unknown statement kind ${kind}`)
  return Object.freeze({ name, text, kind, budgetMs })
}
