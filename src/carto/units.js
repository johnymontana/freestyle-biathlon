// Units of measure (#300): everything is stored and computed in metres and metres a second, and
// turned into the player's units here, as it is written. No DOM; settings call setUnits().
const FOOT = 0.3048,
  MILE = 1609.344

let us = false
export const setUnits = (units) => {
  us = units === 'us'
}
export const usUnits = () => us

const grouped = (n) => Math.round(n).toLocaleString('en-US')
const trim = (n, digits) => String(+n.toFixed(digits))

// Metres of one unit of height, for contour levels and axis ticks at round values.
export const heightUnit = () => (us ? FOOT : 1)
export const heightName = () => (us ? 'ft' : 'm')
// A height as a bare number, "2,641", and with its unit, "2,641 m" or "8,665 ft".
export const heightNumber = (m) => grouped(m / heightUnit())
export const height = (m) => heightNumber(m) + ' ' + heightName()
// A short length to a tenth under ten metres: "3.2 m", "10.5 ft".
export const short = (m) => (m < 10 ? (m / heightUnit()).toFixed(1) + ' ' + heightName() : height(m))

// A distance on the ground: "850 m", "4.2 km", "27 km"; "750 ft", "0.5 mi", "17 mi".
export function distance(m, feet = us) {
  if (!feet) {
    if (Math.round(m) < 1000) return Math.round(m) + ' m'
    return trim(m / 1000, m >= 9950 ? 0 : 1) + ' km'
  }
  // Under a fifth of a mile in feet, to the nearest ten past a hundred.
  const ft = m / FOOT
  if (ft < 1050) return grouped(ft < 100 ? ft : Math.round(ft / 10) * 10) + ' ft'
  const mi = m / MILE
  return trim(mi, mi >= 9.95 ? 0 : mi < 0.95 ? 2 : 1) + ' mi'
}
// A distance along a course to a hundredth: "1.23 km", "0.76 mi".
export const along = (m) => (us ? (m / MILE).toFixed(2) + ' mi' : (m / 1000).toFixed(2) + ' km')

// Ground speeds: "63 km/h", "39 mph". Drift, climb and flying speeds: "4.2 m/s", "13.8 ft/s".
export const perSpeed = () => (us ? 3600 / MILE : 3.6)
export const speedNumber = (ms) => Math.round(ms * perSpeed())
export const speedName = () => (us ? 'mph' : 'km/h')
export const speed = (ms) => speedNumber(ms) + ' ' + speedName()
export const rateNumber = (ms, digits = 1) => (ms / heightUnit()).toFixed(digits)
export const rateName = () => heightName() + '/s'
export const rate = (ms, digits) => rateNumber(ms, digits) + ' ' + rateName()

export const depth = (cm) => (us ? trim(cm / 2.54, 0) + ' in' : cm + ' cm')
export const areaNumber = (km2) => (us ? km2 / (MILE / 1000) ** 2 : km2)
export const areaName = () => (us ? 'mi²' : 'km²')

// Round lengths for scale bars, range rings and distance marks: [metres, ...], ascending.
const METRES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]
const FEET = [50, 100, 200, 500, 1000]
  .map((ft) => ft * FOOT)
  .concat([0.25, 0.5, 1, 2, 5, 10, 20, 30].map((mi) => mi * MILE))
export const roundLengths = () => (us ? FEET : METRES)
// The spacing of a course's distance marks: 500 m, or a quarter mile.
export const markSpacing = () => (us ? MILE / 4 : 500)

// Text written in metric by code that knows no units, such as a race's warnings:
// "Range 01 · 120 m" becomes "Range 01 · 394 ft".
const METRIC = /(\d[\d,]*(?:\.\d+)?) (km|cm|hectares|m\/s|m)(?![\w/])/g
export const inUnits = (text) =>
  us && text
    ? text.replace(/ feet \([\d,]+ m\)/g, ' feet').replace(METRIC, (_, n, unit) => {
        const v = +n.replaceAll(',', '')
        if (unit === 'cm') return depth(v)
        if (unit === 'm/s') return rate(v)
        if (unit === 'hectares') return grouped(v * 2.471) + ' acres'
        return unit === 'km' ? distance(v * 1000) : n.includes('.') ? short(v) : height(v)
      })
    : text
