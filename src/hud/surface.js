// What the readout above the speedometer says of the snow under the skis.
import { UNDERFOOT } from '../ski-contact.js'

// s: a skier's contact (../ski-contact.js). -> { text, caution }: whether it is a warning.
export function surface({ shock, well, ice, moguls, powder }) {
  if (shock > 0.1) return { text: 'Recovering', caution: true }
  if (well > UNDERFOOT.well) return { text: 'Tree well', caution: true }
  if (ice > UNDERFOOT.ice) return { text: 'Ice · low grip', caution: true }
  if (moguls > 0.49) return { text: 'Moguls', caution: false }
  if (powder < 0.1) return { text: 'Packed snow', caution: false }
  return { text: 'Powder · ' + Math.round(powder * 20) * 5 + ' cm', caution: false }
}
