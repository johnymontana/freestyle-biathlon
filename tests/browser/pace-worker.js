// The game's race worker with a note of when it took up each message and when it answered, for
// tests/browser/pace.spec.js. It runs as a dedicated worker, and in the frame of ./race-worker-cpu.js,
// which sets self.postMessage before this module loads and takes self.onmessage after it. So there is no
// top-level await here. The game's own requests and replies pass through unchanged.
import '/src/relate/race-worker.js'

const receive = self.onmessage
const send = self.postMessage.bind(self)
// [id, taken up, answered, whether another request was open meanwhile], on this side's clock.
let notes = []
const open = new Map()

// The smallest step this clock is seen to take, in ms.
function clockStep() {
  let least = Infinity
  let last = performance.now()
  for (let steps = 0; steps < 200;) {
    const now = performance.now()
    if (now === last) continue
    least = Math.min(least, now - last)
    last = now
    steps++
  }
  return least
}

// What the harness asks between heats: the time, the clock's step, or the notes so far.
function answer({ pace }, at) {
  if (pace === 'ping') return send({ pace, taken: at })
  if (pace === 'step') return send({ pace, step: clockStep() })
  send({ pace, notes })
  notes = []
}

self.onmessage = (event) => {
  // Before the first read of event.data, which unpacks the message.
  const at = performance.now()
  const { data } = event
  if (data.pace) return answer(data, at)
  const note = [data.id, at, null, open.size > 0]
  for (const other of open.values()) other[3] = true
  open.set(data.id, note)
  notes.push(note)
  receive(event)
}

self.postMessage = (reply) => {
  const at = performance.now()
  send(reply)
  const note = open.get(reply.id)
  if (!note) return
  note[2] = at
  open.delete(reply.id)
}
