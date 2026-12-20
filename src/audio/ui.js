// Interface sounds (#183): which cue a pressed button makes, how loud each is, and the gate that
// keeps every one of them silent until a user gesture has started the audio clock.

export const uiLevels = { move: 0.3, select: 0.4, back: 0.35, flip: 0.45 }

export const uiCue = (button) =>
  /\b(close|back|exit|cancel|main menu)\b/i.test(button.getAttribute('aria-label') + ' ' + button.textContent)
    ? 'back'
    : 'select'

// An AudioContext made before any gesture stays suspended; a sound is only scheduled once it runs.
export const audible = (ctx) => !!ctx && ctx.state === 'running'
