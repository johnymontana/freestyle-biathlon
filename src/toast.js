// A short status line over every screen, read out by screen readers.
let box, timer

export function toast(message, seconds = 7) {
  if (!box) {
    box = document.createElement('div')
    box.id = 'toast'
    box.setAttribute('role', 'status')
    box.hidden = true
    box.onclick = () => (box.hidden = true)
    document.body.append(box)
  }
  box.textContent = message
  box.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (box.hidden = true), seconds * 1000)
}
