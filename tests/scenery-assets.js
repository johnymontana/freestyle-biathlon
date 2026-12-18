import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

export function inflate(path) {
  const data = gunzipSync(readFileSync(new URL('../src/assets/' + path + '.bin', import.meta.url)))
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.length)
}
