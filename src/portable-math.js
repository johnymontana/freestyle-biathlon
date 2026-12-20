// Portable maths for the simulation and course building: the same bits on every platform.
//
// The language leaves Math.sin, Math.exp and the other transcendental functions "implementation-
// approximated", and V8's own versions give different last bits on x64 Linux and arm64 macOS, so a
// seeded heat played out differently on the two (#235). These are straight JavaScript ports of the
// fdlibm 5.3 routines named below, built only from + - * /, Math.sqrt, Math.abs, Math.floor,
// Math.trunc, comparisons and reads and writes of a double's two 32-bit words. Each of those is
// exact under IEEE 754 and JavaScript never fuses a multiply and an add, so every function returns
// the same bits everywhere. tests/portable-math.test.js pins them.
//
// Every module the heat or makeCourse reaches uses these; tests/portable-math.test.js finds those
// modules and fails on a native call there. Rendering-only code keeps the native functions.
//
// Ported from fdlibm 5.3 (k_sin.c, k_cos.c, k_tan.c, e_rem_pio2.c, s_sin.c, s_cos.c, s_tan.c,
// s_atan.c, e_atan2.c, e_exp.c, e_log.c, s_tanh.c), under this notice:
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunPro, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// Changes from fdlibm: sin, cos and tan reduce every finite argument with the three-part Cody-Waite
// reduction of e_rem_pio2.c and drop its Payne-Hanek path. Past about 1.6e6 radians the result
// loses accuracy, and past about 1e15 it is meaningless, though still the same everywhere; the
// simulation's arguments stay far below that. The reduction always makes the exponent check that
// fdlibm skips for small multiples of pi/2, which changes a few last bits of tan near those
// multiples. tanh follows s_tanh.c with Kahan's expm1 in place of fdlibm's; pow and hypot are built
// from exp, log and Math.sqrt.

const f64 = new Float64Array(1)
const u32 = new Uint32Array(f64.buffer)
const HI = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? 1 : 0
const LO = 1 - HI
// The high word as a signed 32-bit integer, as fdlibm's __HI.
const high = (x) => ((f64[0] = x), u32[HI] | 0)
const words = (hi, lo) => ((u32[HI] = hi), (u32[LO] = lo), f64[0])
const setHigh = (x, hi) => ((f64[0] = x), (u32[HI] = hi), f64[0])
const clearLow = (x) => ((f64[0] = x), (u32[LO] = 0), f64[0])
// Reading a word is slow next to a comparison, so fdlibm's tests of |x|'s high word against a
// constant become exact comparisons of |x| with the least double whose high word fails the test.
const below = (hi) => words(hi, 0)
const TINY_27 = below(0x3e400000), // 2^-27
  TINY_28 = below(0x3e300000), // 2^-28
  COS_SMALL = below(0x3fd33333),
  COS_BIG = below(0x3fe90001),
  TAN_BIG = below(0x3fe59428),
  PIO4_UP = below(0x3fe921fc), // just above pi/4
  PIO34 = below(0x4002d97c), // about 3pi/4
  PIO2_LOW = below(0x3ff921fb), // the doubles whose high word is pi/2's
  PIO2_HIGH = below(0x3ff921fc),
  EXP_BIG = below(0x40862e42),
  EXP_HALF = below(0x3fd62e43),
  EXP_ONE = below(0x3ff0a2b2)

// k_sin.c: sin on [-pi/4, pi/4] of x + y, where iy is 0 when y is zero.
const S1 = -1.66666666666666324348e-1,
  S2 = 8.33333333332248946124e-3,
  S3 = -1.98412698298579493134e-4,
  S4 = 2.75573137070700676789e-6,
  S5 = -2.50507602534068634195e-8,
  S6 = 1.58969099521155010221e-10
function kernelSin(x, y, iy) {
  if (Math.abs(x) < TINY_27) return x
  const z = x * x,
    v = z * x,
    r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))
  return iy === 0 ? x + v * (S1 + z * r) : x - (z * (0.5 * y - v * r) - y - v * S1)
}

// k_cos.c: cos on [-pi/4, pi/4] of x + y.
const C1 = 4.16666666666666019037e-2,
  C2 = -1.38888888888741095749e-3,
  C3 = 2.48015872894767294178e-5,
  C4 = -2.75573143513906633035e-7,
  C5 = 2.0875723212981748279e-9,
  C6 = -1.13596475577881948265e-11
function kernelCos(x, y) {
  const a = Math.abs(x)
  if (a < TINY_27) return 1
  const z = x * x,
    r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))
  if (a < COS_SMALL) return 1 - (0.5 * z - (z * r - x * y))
  const qx = a >= COS_BIG ? 0.28125 : words((high(x) & 0x7fffffff) - 0x00200000, 0)
  return 1 - qx - (0.5 * z - qx - (z * r - x * y))
}

// k_tan.c: tan on [-pi/4, pi/4] of x + y when iy is 1, -1/tan when iy is -1.
const T = [
  3.33333333333334091986e-1, 1.33333333333201242699e-1, 5.39682539762260521377e-2, 2.18694882948595424599e-2,
  8.86323982359930005737e-3, 3.59207910759131235356e-3, 1.45620945432529025516e-3, 5.88041240820264096874e-4,
  2.46463134818469906812e-4, 7.817944429395570923e-5, 7.14072491382608190305e-5, -1.85586374855275456654e-5,
  2.59073051863633712884e-5,
]
const PIO4 = 7.85398163397448278999e-1,
  PIO4LO = 3.06161699786838301793e-17
function kernelTan(x, y, iy) {
  const negative = x < 0
  if (Math.abs(x) < TINY_28) {
    if (iy === 1) return x
    if (x === 0) return 1 / Math.abs(x)
    // -1/(x + y) without the cancellation of computing it directly.
    const w = x + y
    const z = clearLow(w)
    const v = y - (z - x)
    const a = -1 / w
    const t = clearLow(a)
    return t + a * (1 + t * z + t * v)
  }
  const big = Math.abs(x) >= TAN_BIG
  if (big) {
    if (negative) ((x = -x), (y = -y))
    x = PIO4 - x + (PIO4LO - y)
    y = 0
  }
  let z = x * x
  let w = z * z
  let r = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))))
  let v = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))))
  const s = z * x
  r = y + z * (s * (r + v) + y)
  r += T[0] * s
  w = x + r
  if (big) return (negative ? -1 : 1) * (iy - 2 * (x - ((w * w) / (w + iy) - r)))
  if (iy === 1) return w
  // -1/(x + r) without the cancellation of computing it directly.
  z = clearLow(w)
  v = r - (z - x)
  const a = -1 / w
  const t = clearLow(a)
  return t + a * (1 + t * z + t * v)
}

// e_rem_pio2.c without the Payne-Hanek path: sets x - n pi/2 as y0 + y1 and returns n.
const INVPIO2 = 6.36619772367581382433e-1,
  PIO2_1 = 1.57079632673412561417,
  PIO2_1T = 6.07710050650619224932e-11,
  PIO2_2 = 6.0771005063039659766e-11,
  PIO2_2T = 2.02226624879595063154e-21,
  PIO2_3 = 2.0222662487111664558e-21,
  PIO2_3T = 8.47842766036889956997e-32
// The reduced argument y0 + y1, in a typed array: module-level bindings are slower to write.
const y = new Float64Array(2)
function remPio2(x) {
  const t = Math.abs(x)
  if (t < PIO34) {
    // |x| < 3pi/4, so n is 1 or -1.
    const sign = x > 0 ? 1 : -1
    let z = x - sign * PIO2_1
    if (t < PIO2_LOW || t >= PIO2_HIGH) {
      y[0] = z - sign * PIO2_1T
      y[1] = z - y[0] - sign * PIO2_1T
    } else {
      z -= sign * PIO2_2
      y[0] = z - sign * PIO2_2T
      y[1] = z - y[0] - sign * PIO2_2T
    }
    return sign
  }
  const n = Math.floor(t * INVPIO2 + 0.5)
  let r = t - n * PIO2_1
  let w = n * PIO2_1T
  y[0] = r - w
  // Whether y[0]'s exponent is over 16 below x's, as fdlibm tests (it also skips the test for some
  // small n); it cannot hold while |y[0]| >= |x| 2^-15.
  if (Math.abs(y[0]) < t * 3.0517578125e-5 && ((high(x) >> 20) & 0x7ff) - ((high(y[0]) >> 20) & 0x7ff) > 16) {
    // Cancellation: subtract the second and, if needed, the third part of pi/2.
    let u = r
    w = n * PIO2_2
    r = u - w
    w = n * PIO2_2T - (u - r - w)
    y[0] = r - w
    if (((high(x) >> 20) & 0x7ff) - ((high(y[0]) >> 20) & 0x7ff) > 49) {
      u = r
      w = n * PIO2_3
      r = u - w
      w = n * PIO2_3T - (u - r - w)
      y[0] = r - w
    }
  }
  y[1] = r - y[0] - w
  if (x < 0) {
    y[0] = -y[0]
    y[1] = -y[1]
    return -n
  }
  return n
}
// n mod 4 for a whole-number double of any size; & is exact while n fits 32 bits.
const quadrant = (n) => (n < 1073741824 && n > -1073741824 ? n & 3 : n - 4 * Math.floor(n / 4))

export function sin(x) {
  if (Math.abs(x) < PIO4_UP) return kernelSin(x, 0, 0)
  if (!(x - x === 0)) return NaN // infinite or NaN
  const q = quadrant(remPio2(x))
  if (q === 0) return kernelSin(y[0], y[1], 1)
  if (q === 1) return kernelCos(y[0], y[1])
  if (q === 2) return -kernelSin(y[0], y[1], 1)
  return -kernelCos(y[0], y[1])
}

export function cos(x) {
  if (Math.abs(x) < PIO4_UP) return kernelCos(x, 0)
  if (!(x - x === 0)) return NaN // infinite or NaN
  const q = quadrant(remPio2(x))
  if (q === 0) return kernelCos(y[0], y[1])
  if (q === 1) return -kernelSin(y[0], y[1], 1)
  if (q === 2) return -kernelCos(y[0], y[1])
  return kernelSin(y[0], y[1], 1)
}

export function tan(x) {
  if (Math.abs(x) < PIO4_UP) return kernelTan(x, 0, 1)
  if (!(x - x === 0)) return NaN // infinite or NaN
  const odd = quadrant(remPio2(x)) % 2
  return kernelTan(y[0], y[1], odd ? -1 : 1)
}

// s_atan.c.
const ATANHI = [
  4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.570796326794896558,
]
const ATANLO = [
  2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17,
  6.12323399573676603587e-17,
]
const AT = [
  3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.1111110405462355788e-1,
  9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2,
  -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.6531572744216915527e-2, 1.62858201153657823623e-2,
]
export function atan(x) {
  const hx = high(x),
    ix = hx & 0x7fffffff
  if (ix >= 0x44100000) {
    // |x| >= 2^66, or NaN.
    if (x !== x) return x
    return hx > 0 ? ATANHI[3] + ATANLO[3] : -ATANHI[3] - ATANLO[3]
  }
  let id = -1
  if (ix < 0x3fdc0000) {
    if (ix < 0x3e200000) return x
  } else {
    x = Math.abs(x)
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) ((id = 0), (x = (2 * x - 1) / (2 + x)))
      else ((id = 1), (x = (x - 1) / (x + 1)))
    } else if (ix < 0x40038000) ((id = 2), (x = (x - 1.5) / (1 + 1.5 * x)))
    else ((id = 3), (x = -1 / x))
  }
  const z = x * x,
    w = z * z
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))))
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))))
  if (id < 0) return x - x * (s1 + s2)
  const r = ATANHI[id] - (x * (s1 + s2) - ATANLO[id] - x)
  return hx < 0 ? -r : r
}

// e_atan2.c.
const PI = 3.141592653589793116,
  PI_LO = 1.2246467991473531772e-16,
  PI_O_2 = 1.570796326794896558,
  PI_O_4 = 7.85398163397448279e-1
export function atan2(y, x) {
  if (x !== x || y !== y) return NaN
  if (x === 1) return atan(y)
  const hx = high(x),
    hy = high(y),
    ix = hx & 0x7fffffff,
    iy = hy & 0x7fffffff
  const m = ((hy >> 31) & 1) | ((hx >> 30) & 2)
  if (y === 0) return m < 2 ? y : m === 2 ? PI : -PI
  if (x === 0) return hy < 0 ? -PI_O_2 : PI_O_2
  if (ix === 0x7ff00000) {
    if (iy === 0x7ff00000) return [PI_O_4, -PI_O_4, 3 * PI_O_4, -3 * PI_O_4][m]
    return [0, -0, PI, -PI][m]
  }
  if (iy === 0x7ff00000) return hy < 0 ? -PI_O_2 : PI_O_2
  const k = (iy - ix) >> 20
  const z = k > 60 ? PI_O_2 + 0.5 * PI_LO : hx < 0 && k < -60 ? 0 : atan(Math.abs(y / x))
  if (m === 0) return z
  if (m === 1) return -z
  if (m === 2) return PI - (z - PI_LO)
  return z - PI_LO - PI
}

// e_exp.c.
const LN2HI = 6.9314718036912381649e-1,
  LN2LO = 1.90821492927058770002e-10,
  INVLN2 = 1.442695040888963387,
  P1 = 1.66666666666666019037e-1,
  P2 = -2.77777777770155933842e-3,
  P3 = 6.61375632143793436117e-5,
  P4 = -1.6533902205465251539e-6,
  P5 = 4.13813679705723846039e-8,
  TWOM1000 = 9.3326361850321887899e-302
export function exp(x) {
  const negative = x < 0,
    ax = Math.abs(x)
  if (ax >= EXP_BIG) {
    // |x| >= 709.78, or not finite.
    if (x !== x || x === Infinity) return x
    if (x === -Infinity) return 0
    if (x > 7.09782712893383973096e2) return Infinity
    if (x < -7.4513321910194110842e2) return 0
  }
  let hi = 0,
    lo = 0,
    k = 0
  if (ax >= EXP_HALF) {
    // |x| > ln2 / 2: x = k ln2 + r.
    k = ax < EXP_ONE ? (negative ? -1 : 1) : Math.trunc(INVLN2 * x + (negative ? -0.5 : 0.5))
    hi = x - k * LN2HI
    lo = k * LN2LO
    x = hi - lo
  } else if (ax < TINY_28) return 1 + x
  const t = x * x
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))))
  if (k === 0) return 1 - ((x * c) / (c - 2) - x)
  const y = 1 - (lo - (x * c) / (2 - c) - hi)
  if (k >= -1021) return setHigh(y, high(y) + (k << 20))
  return setHigh(y, high(y) + ((k + 1000) << 20)) * TWOM1000
}

// e_log.c: the natural logarithm.
const TWO54 = 1.8014398509481984e16,
  LG1 = 6.66666666666673513e-1,
  LG2 = 3.999999999940941908e-1,
  LG3 = 2.857142874366239149e-1,
  LG4 = 2.222219843214978396e-1,
  LG5 = 1.818357216161805012e-1,
  LG6 = 1.531383769920937332e-1,
  LG7 = 1.479819860511658591e-1
export function log(x) {
  let hx = high(x)
  let k = 0
  if (hx < 0x00100000) {
    // Zero, negative, NaN with the sign bit, or subnormal.
    if (x === 0) return -Infinity
    if (hx < 0 || x !== x) return NaN
    k -= 54
    x *= TWO54
    hx = high(x)
  }
  if (hx >= 0x7ff00000) return x + x
  k += (hx >> 20) - 1023
  hx &= 0x000fffff
  const i = (hx + 0x95f64) & 0x100000
  x = setHigh(x, hx | (i ^ 0x3ff00000)) // x or x/2, in [sqrt(2)/2, sqrt(2)]
  k += i >> 20
  const f = x - 1
  const dk = k
  if ((0x000fffff & (2 + hx)) < 3) {
    // -2^-20 <= f < 2^-20
    if (f === 0) return k === 0 ? 0 : dk * LN2HI + dk * LN2LO
    const R = f * f * (0.5 - 0.33333333333333333 * f)
    return k === 0 ? f - R : dk * LN2HI - (R - dk * LN2LO - f)
  }
  const s = f / (2 + f),
    z = s * s,
    w = z * z
  const R = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7))) + w * (LG2 + w * (LG4 + w * LG6))
  if (((hx - 0x6147a) | (0x6b851 - hx)) > 0) {
    const hfsq = 0.5 * f * f
    return k === 0 ? f - (hfsq - s * (hfsq + R)) : dk * LN2HI - (hfsq - (s * (hfsq + R) + dk * LN2LO) - f)
  }
  return k === 0 ? f - s * (f - R) : dk * LN2HI - (s * (f - R) - dk * LN2LO - f)
}

// x to the power y for x >= 0, as exp(y log x). Whole powers in the simulation are written as
// products instead; this is for fractional ones.
export function pow(x, y) {
  if (y === 0) return 1
  if (x !== x || y !== y || x < 0) return NaN
  if (x === 1) return 1
  if (x === 0) return y > 0 ? 0 : Infinity
  return exp(y * log(x))
}

// x², for whole powers written as products.
export const square = (x) => x * x

// sqrt(x² + y²). Not Math.hypot, which the language also leaves approximated.
export const hypot = (x, y) => Math.sqrt(x * x + y * y)

// e^x - 1 without cancellation near zero (Kahan's method: the rounding in e^x cancels out).
function expm1(x) {
  const e = exp(x)
  if (e === 1) return x
  const m = e - 1
  if (m === -1) return -1
  return (m * x) / log(e)
}

// s_tanh.c, with expm1 as above.
export function tanh(x) {
  const a = Math.abs(x)
  if (a > 22) return x > 0 ? 1 : -1
  if (a < 3.725290298461914e-9) return x // 2^-28
  let r
  if (a >= 1) r = 1 - 2 / (expm1(2 * a) + 2)
  else {
    const t = expm1(-2 * a)
    r = -t / (t + 2)
  }
  return x < 0 ? -r : r
}
