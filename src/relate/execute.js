// Runs one statement on a RelateDb handle. Shared by the browser engine, the
// Node gateway and the bench, so it imports no Relate build.

export class RelateError extends Error {
  constructor(message, statement, detail) {
    super(message)
    this.name = 'RelateError'
    this.statement = statement
    this.detail = detail
  }
}

// `statement` is { name, text } from the catalog. Returns the envelope.
export function execute(db, statement, params) {
  const envelope = JSON.parse(db.execute(statement.text, params == null ? null : JSON.stringify(params)))
  if (envelope.error != null)
    throw new RelateError(`${statement.name}: ${envelope.error}`, statement, envelope)
  return envelope
}

// The one clock for timing Relate work.
export const now = () => performance.now()
