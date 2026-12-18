import * as T from 'three'

export function canvasMap(w, h, paint) {
  const can = document.createElement('canvas')
  can.width = w
  can.height = h
  paint?.(can.getContext('2d'), w, h)
  const tex = new T.CanvasTexture(can)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function snowPoint() {
  return canvasMap(64, 64, (c) => {
    const gr = c.createRadialGradient(32, 32, 3, 32, 32, 31)
    gr.addColorStop(0, 'white')
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = gr
    c.fillRect(0, 0, 64, 64)
  })
}
