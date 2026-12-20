"""Ski foley, helicopter loops and range sounds for the Web Audio sampler."""
import numpy as np
from numpy import sin, exp, pi
from render import band, rms, sprite

SR = 44100
rng = np.random.default_rng(115)
bank = {}


def time(seconds):
    return np.arange(round(SR * seconds)) / SR


def noise(t, lo, hi):
    x = band(rng.normal(size=len(t)), lo, hi, SR)
    return x / rms(x)


def rough(t, hz):
    knots = int(t[-1]*hz) + 2
    return np.interp(t*hz, np.arange(knots), rng.uniform(.32, 1.5, knots))


def grains(t, count, lo, hi):
    # Short, randomly scattered contacts with a few much louder than the rest.
    x = np.zeros(len(t))
    at = rng.integers(len(x), size=int(count*t[-1]))
    x[at] = rng.normal(size=len(at))**3
    x = band(x, lo, hi, SR)
    return x / rms(x)


def bed(key, create, seconds=6.45):
    # Crossfade in PCM. Playback uses the exact loopStart/loopEnd cue points.
    fade = round(.45*SR)
    w = np.linspace(0, pi/2, fade)
    x = create(time(seconds))
    x[:fade] = x[-fade:]*np.cos(w) + x[:fade]*sin(w)
    x = x[:-fade]
    bank[key] = .103*np.tanh(.69*x/rms(x)) / .515


bed("wind", lambda t:
    (noise(t, 48, 265)*rough(t, 7) + .5*noise(t, 240, 1490) +
     .15*noise(t, 1600, 4100))*rough(t, 1.6))
bed("snow", lambda t:
    (noise(t, 450, 3500)*rough(t, 23) + .52*noise(t, 3200, 9300) +
     .21*grains(t, 2800, 2200, 8900) + .65*noise(t, 100, 740))*rough(t, 6))
bed("edge", lambda t:
    ((.86*noise(t, 870, 5300) + noise(t, 210, 830) + .28*grains(t, 6200, 800, 6600)) *
     rough(t, 52) + noise(t, 82, 205)*rough(t, 16))*rough(t, 5))
bed("powder", lambda t:
    (noise(t, 100, 750)*rough(t, 25) + .51*noise(t, 900, 3400) +
     .56*grains(t, 1750, 650, 2700))*rough(t, 4))


def hit(key, x, level=.78):
    x[:40] *= np.linspace(0, 1, 40)
    x[-1300:] *= np.linspace(1, 0, 1300)
    bank[key] = level*np.tanh(x)


def decay(t, at, tau):
    v = np.maximum(0, t-at)
    return np.minimum(1, v*1250)*exp(-v/tau)


def dive(t, lo, hi, rate):
    return sin(2*pi*(lo*t + (hi-lo)*(1-exp(-rate*t))/rate))


t = time(.91)
binding = noise(t, 780, 7500)*(decay(t, .002, .008)+.63*decay(t, .027, .017))
snow = noise(t, 240, 2300)*rough(t, 94) + .22*grains(t, 1900, 2000, 7900)
spray = (snow + .53*noise(t, 1600, 6300))*np.minimum(t/.088, 1)
hit("land", .93*dive(t, 48, 134, 31)*decay(t, .004, .073) + .28*binding +
    .59*spray*decay(t, .067, .177) + .46*noise(t, 75, 301)*decay(t, .027, .138))
hit("pop", .29*binding + .33*dive(t, 215, 276, 52)*exp(-27*t) +
    .52*spray*decay(t, .055, .099) + .38*noise(t, 150, 890)*decay(t, .056, .156))
hit("cut", (.51*snow + .29*noise(t, 2200, 7500))*decay(t, .01, .136)*np.minimum(1, t*16))
hit("lock", binding + .75*sin(2*pi*830*t)*exp(-41*t))
hit("pulse", .8*dive(t, 53, 124, 52)*(decay(t, 0, .054)+.67*decay(t, .13, .048)))

t = time(.66)
hit("load", (.33*noise(t, 330, 2100)+.15*dive(t, 640, 56, 1.3))*sin(pi*t/.66)**2)
u = (t-.228)/.119
hit("spin", (.43*noise(t, 83, 625) + .21*noise(t, 510, 3600) +
             .28*dive(t, 94, 410, 5))*exp(-u**2))
t = time(1.5)
hit("boost", (noise(t, 64, 610)*.51+.24*noise(t, 2000, 7300)+
              .38*dive(t, 320, 46, 1.7))*decay(t, 0, .389)*np.minimum(1, t*13))

# Short percussive crack, diffuse canyon reflections and a separate steel hit.
shot = .97*noise(t, 200, 6900)*exp(-45*t)+1.25*dive(t, 59, 250, 35)*exp(-22*t)
shot += .43*noise(t, 102, 695)*exp(-6*t)
for at, level in [(.13, .196), (.27, .141), (.41, .075)]:
    shot += noise(t, 230, 2600)*decay(t, at, .109)*level
hit("shot", shot)
hit("steel", .41*sum(sin(2*pi*f*t)*exp(-t*d) for f, d in
    [(722, 13), (1514, 6), (2366, 15), (3090, 17)]) + .6*noise(t, 1400, 5950)*exp(-65*t))

# Three blade passes per revolution, with a stronger slap on the first.
def rotor(t):
    phase = 2*pi*6*t + .04*sin(2*pi*t)
    chop = ((1 + np.cos(3*phase)) / 2)**5 * (1 + .38*np.cos(phase))
    thump = .81*sin(9*phase) + .59*sin(12*phase) + noise(t, 62, 230)
    return (chop + .12)*thump + .43*chop*noise(t, 250, 1400)


def turbine(t):
    shaft = 2*pi*465*t + .55*sin(2*pi*3*t)
    whine = .36*sin(shaft) + .18*sin(2*shaft) + .09*sin(5*shaft)
    return whine + .68*noise(t, 175, 740) + .44*noise(t, 1050, 4900)


bed("rotor", rotor)
bed("turbine", turbine)

# Rival sounds (#179). Heard from a distance through each rider's emitter, so they are drier and
# shorter than the player's close foley. The carve loop is three seconds, two turns long.
bed("carve", lambda t:
    (noise(t, 420, 4300)*rough(t, 19) + .45*grains(t, 2300, 1400, 7200) +
     .5*noise(t, 110, 620))*(.55 + .45*sin(2*pi*t/1.5)**2), 3.45)
t = time(.6)
hit("scrape", (noise(t, 950, 6600)*rough(t, 70) + .5*grains(t, 5200, 900, 6000)) *
    np.minimum(1, t*45)*exp(-t*5.5), .62)
t = time(.7)
hit("thud", .85*dive(t, 52, 122, 30)*decay(t, .003, .062) +
    .5*noise(t, 180, 1900)*decay(t, .035, .13), .72)
t = time(1.0)
hit("surge", (.5*noise(t, 80, 900) + .3*dive(t, 260, 58, 2.2) + .16*noise(t, 1800, 6200)) *
    decay(t, 0, .3)*np.minimum(1, t*10), .66)
t = time(1.2)
# A rider going by: a bright rush peaking as they pass, with the low body of their wake after it.
hit("whoosh", noise(t, 320, 4800)*exp(-((t-.42)/.15)**2) +
    .55*noise(t, 85, 640)*exp(-((t-.55)/.24)**2) + .2*grains(t, 2600, 1300, 6400)*exp(-((t-.45)/.2)**2))
t = time(1.1)
tumble = sum(level*(dive(t-at, 60, 130, 28)*decay(t, at, .05) + .7*noise(t, 220, 2400)*decay(t, at+.02, .12))
             for at, level in [(0, .8), (.19, .55), (.43, .38)])
hit("fall", tumble + .3*noise(t, 900, 5200)*decay(t, .05, .35), .74)
t = time(.45)
hit("shove", .9*dive(t, 88, 165, 40)*decay(t, .002, .05) + .45*noise(t, 400, 3000)*decay(t, 0, .03) +
    .25*noise(t, 1500, 6000)*decay(t, .012, .045), .7)
t = time(1.4)
# A shot from another lane: duller crack, more of the valley's answer.
far = .8*noise(t, 150, 2300)*exp(-32*t) + .7*dive(t, 55, 160, 30)*exp(-18*t)
for at, level in [(.17, .2), (.36, .15), (.6, .1), (.86, .05)]:
    far += noise(t, 180, 1500)*decay(t, at, .13)*level
hit("rifle", far, .7)
t = time(.7)
hit("ring", .4*sum(sin(2*pi*f*t)*exp(-t*d) for f, d in [(745, 11), (1561, 8), (2410, 17)]) +
    .3*noise(t, 1200, 4800)*exp(-80*t), .6)
# Venue, crowd and interface sounds (#183). The crowd loop and swell play from venue points
# through the emitters; the start, finish and menu sounds are unplaced.
def chatter(t, voices=26):
    # Many voices: band noise with a formant that wanders, each swelling in and out.
    x = np.zeros(len(t))
    for v in range(voices):
        f = rng.uniform(260, 900)
        x += noise(t, f*.8, f*1.7)*rough(t, rng.uniform(1.5, 4))**2
    return x / rms(x)


def claps(t, rate):
    x = np.zeros(len(t))
    at = rng.integers(len(x) - 2000, size=int(rate*t[-1]))
    for a in at:
        x[a:a+1500] += rng.normal(size=1500)*exp(-np.arange(1500)/150)
    return band(x, 900, 6500, SR)


def cowbell(t, at, pitch):
    v = np.maximum(0, t-at)
    return (t > at)*(sin(2*pi*pitch*v) + .6*sin(2*pi*pitch*1.48*v))*exp(-v*9)


bed("crowd", lambda t: chatter(t) + .25*claps(t, 7)/rms(claps(t, 7)) + .4*noise(t, 90, 400)*rough(t, .8), 4.45)
t = time(2.6)
swell = np.minimum(1, t/.5)*exp(-np.maximum(0, t-.9)/.7)
cheer = chatter(t, 34)*(.4 + swell) + .8*claps(t, 60)/rms(claps(t, 60))*swell
cheer += sum(.5*cowbell(t, at, p) for at, p in [(.3, 562), (.42, 588), (.71, 562), (.95, 611), (1.2, 575)])
hit("cheer", cheer/rms(cheer)*.35, .8)

# The start: a beep for each of three, a horn for go and the gate.
t = time(.28)
hit("beep", (sin(2*pi*1046*t) + .25*sin(2*pi*2093*t))*np.minimum(1, t*400)*exp(-t*3)*(t < .22) * .7, .6)
t = time(1.3)
horn = sum(sin(2*pi*f*n*t)/n for f in (466, 554) for n in range(1, 8))
hit("horn", np.tanh(1.4*horn)*np.minimum(1, t*30)*np.minimum(1, (1.25-t)*12).clip(0), .55)
t = time(.42)
hit("clack", .9*noise(t, 600, 5200)*exp(-t*70) + .7*sin(2*pi*190*t)*exp(-t*40) +
    .5*noise(t, 300, 2400)*decay(t, .07, .02), .75)

# The finish: a podium sting and a medal bell, played higher for gold and lower for bronze.
t = time(2.4)
chord = [523.25, 659.25, 783.99, 1046.5]
podium = sum(sin(2*pi*f*n*t + .1*sin(2*pi*5*t))/n**1.2 for f in chord for n in range(1, 6))
podium *= np.minimum(1, t/.02)*exp(-t*1.1)
podium += .4*sum(sin(2*pi*f*t)*decay(t, at, .4) for f, at in [(1568, 0), (2093, .12), (2637, .24)])
hit("podium", podium/rms(podium)*.25, .7)
t = time(1.2)
hit("medal", sum(sin(2*pi*f*t)*exp(-t*d) for f, d in [(1318, 3), (3290, 7), (5930, 12)]) * .6 +
    .3*noise(t, 3000, 9000)*exp(-t*90), .65)

# Menus: move, select, back and a card flip.
t = time(.12)
hit("move", sin(2*pi*1800*t)*exp(-t*90)*.5 + .3*noise(t, 2500, 7000)*exp(-t*160), .45)
t = time(.18)
hit("select", (sin(2*pi*880*t)*(t < .06) + sin(2*pi*1318*t)*(t >= .06))*exp(-t*18)*.6, .5)
hit("back", (sin(2*pi*1318*t)*(t < .06) + sin(2*pi*880*t)*(t >= .06))*exp(-t*18)*.5, .45)
t = time(.3)
hit("flip", noise(t, 1200, 7000)*exp(-((t-.08)/.04)**2)*.8 + .4*sin(2*pi*1500*t)*decay(t, .15, .02), .5)
sprite("slope", bank, SR, 128)
