import { readFile } from 'node:fs/promises'
import { natureLoader } from '../src/nature.js'

export async function library(name) {
  const data = await readFile(new URL('../src/assets/models/' + name + '.glb', import.meta.url))
  const { scene } = await natureLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  return scene
}
