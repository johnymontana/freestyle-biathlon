// The one browser module that imports Relate. Vite emits the .wasm as a hashed asset.
import init, { RelateDb } from '@relate/relate-wasm'
import { isWasmTrap } from '@relate/relate-wasm/trap.js'
import wasmUrl from '@relate/relate-wasm/relate_bg.wasm?url'

export async function start() {
  const { memory } = await init({ module_or_path: wasmUrl })
  return { RelateDb, isWasmTrap, memory }
}
