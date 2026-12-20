// The contact sheet of the rider portraits (#169), for people to look over: pnpm cast:cards
// --sheet <file>. Kept apart from scripts/cast-cards.js so that changing it does not count as a
// change to the renderer in src/assets/cast/inputs.json.
import { riders } from '../src/rivals/cast.js'

// All portraits on one sheet, four across, each with its rider and pose: a PNG data URL.
export async function sheet(portraits) {
  const cell = 320,
    label = 44
  const canvas = document.createElement('canvas')
  canvas.width = cell * 4
  canvas.height = (cell + label) * Math.ceil(portraits.length / 4)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#0b2038'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const [i, p] of portraits.entries()) {
    const x = (i % 4) * cell,
      y = Math.floor(i / 4) * (cell + label)
    const img = new Image()
    img.src = p.url
    await img.decode()
    ctx.drawImage(img, x, y, cell, cell)
    const r = riders.find((r) => r.id === p.id)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 17px sans-serif'
    ctx.fillText(`${r.name} · ${r.stance}`, x + 10, y + cell + 18)
    ctx.fillStyle = '#ddff31'
    ctx.font = '14px sans-serif'
    ctx.fillText(p.pose, x + 10, y + cell + 37)
  }
  return canvas.toDataURL('image/png')
}
