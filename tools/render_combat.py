"""Original combat foley. Offline mono rendering, no downloads or runtime DSP."""
import numpy as np


def combat_effects(sr):
    rng = np.random.default_rng(721)
    rand = rng.uniform
    out = {}

    def start(key, duration):
        nonlocal y
        y = np.zeros(round(duration*sr))
        out[key] = y

    def layer(at, level, lo, hi, decay, rise=.001):
        # Excite a broad damped resonance. Restrict each grain to its audible tail.
        i = round(at*sr)
        count = min(len(y)-i, round((rise*3 + decay*6)*sr))
        if count < 4:
            return
        t = np.arange(count)/sr
        f = np.fft.rfftfreq(count, 1/sr)
        energy = (1-np.exp(-(f/lo)**4))*np.exp(-(f/hi)**2)
        band = np.fft.irfft(np.fft.rfft(rng.normal(size=count))*energy, count)
        env = (1-np.exp(-t/rise))*np.exp(-np.maximum(t-rise, 0)/decay)
        y[i:i+count] += level * env * band / max(band.std(), 1e-6)

    def body(at, gain, freq, decay):
        # A few inharmonic modes under the noisy contact, with no long pitch sweep.
        i = round(at*sr)
        t = np.arange(len(y)-i)/sr
        for ratio, amp in [(1, 1), (1.46, .53), (2.34, .31), (4.16, .16)]:
            phase = 2*np.pi*freq*ratio*(t+.002*(1-np.exp(-t/.009)))
            y[i:] += gain*amp*np.sin(phase)*(1-np.exp(-t/.001))*np.exp(-t*ratio/decay)

    def chips(at, span, count, gain, pitch=1):
        for _ in range(count):
            u = rand(0, 1)
            size = rand(.45, 1.25)
            t = at + u*span
            weight = gain*rand(.3, 1)*(1-.73*u)
            layer(t, weight, 380*pitch/size, 3600*pitch/size, .009*size, .0004)
            layer(t+.002, weight*.88, 150*pitch/size, 720*pitch/size, .022*size)

    def weight(gain, freq, tail):
        layer(0, .68*gain, 540, 4600, .012, .00035)
        layer(.003, gain, 145, 920, .036)
        body(.005, 1.1*gain, freq, tail)
        layer(.011, .82*gain, 48, 212, tail*.81, .006)

    def air(gain, scale=1):
        layer(0, gain, 120*scale, 750*scale, .060/scale, .046/scale)
        layer(.024/scale, .47*gain, 690*scale, 2960*scale, .041/scale, .032/scale)

    def wash(at, gain, duration):
        # Moving water: overlapping soft bands and irregular droplets, no rising tones.
        for offset, lo, hi, amp in [(0, 115, 525, .72), (.08, 390, 1340, .55),
                                    (.23, 890, 3800, .31), (.48, 270, 1630, .45)]:
            layer(at+duration*offset, gain*amp, lo, hi, duration*.19, duration*.094)
        for _ in range(55):
            u = rand(0, .9)
            layer(at+u*duration, gain*rand(.09, .37)*(1-u), rand(490, 1650),
                  rand(2580, 6230), rand(.005, .024), .003)

    y = None
    start('fistAir', .21)
    air(1, 1.65)
    start('palmAir', .32)
    air(1, .94)
    layer(.048, .46, 90, 280, .063)
    start('bodyHit', .195)
    weight(.75, 115, .043)
    layer(.011, .44, 1000, 3600, .019)
    start('palmHit', .285)
    weight(1, 86, .073)
    layer(.015, .48, 280, 1520, .029)
    start('dive', .49)
    weight(.95, 78, .092)
    chips(.035, .21, 14, .25)
    start('bladeAir', .36)
    air(1, 1.17)
    layer(.028, .29, 2380, 8100, .074, .006)
    start('staticArc', .41)
    for i in range(10):
        layer(i*.018, rand(.31, .84), 720, 6500, rand(.003, .017), .0003)
    layer(.012, 1, 118, 450, .074)

    # Guardian. Wind and movement are deliberately drier than the two terrain events.
    start('stoneDraw', .93)
    layer(0, 1, 60, 260, .27, .13)
    layer(.10, .43, 210, 1100, .18, .08)
    chips(.03, .45, 22, .46, .67)
    start('stoneSweep', .52)
    air(.87, .65)
    chips(.028, .21, 12, .26, .67)
    start('stoneShoulder', .43)
    layer(0, 1, 80, 460, .085, .035)
    layer(.05, .57, 270, 1500, .056)
    chips(.018, .22, 9, .26, .62)
    start('stoneUppercut', .35)
    air(.81, 1.13)
    chips(.012, .08, 8, .35)
    start('stoneKnuckle', .50)
    weight(.96, 97, .105)
    chips(.021, .28, 17, .41, .75)
    start('stoneStomp', .62)
    weight(1, 85, .093)
    wash(.012, .64, .53)
    start('stoneTap', .46)
    weight(1, 112, .082)
    body(.009, .26, 367, .056)
    chips(.028, .203, 12, .31)
    start('stoneLeap', .63)
    weight(1, 86, .125)
    chips(.018, .32, 24, .37, .85)
    layer(.014, .51, 160, 660, .082)

    # Slabs lift concentrically over 210 ms, then fall back in the next half second.
    start('stoneWave', 1.11)
    weight(1, 65, .18)
    for i in range(4):
        at = i*.059
        layer(at, .75-i*.092, 43, 220, .12, .014)
        chips(at, .095, 12, .52, .82)
    layer(.52, .46, 74, 340, .096, .032)
    chips(.46, .37, 32, .39, .69)

    # The long fault opens from the impact point, tearing outwards into smaller cracks.
    start('stoneRift', 1.52)
    weight(1.1, 54, .24)
    layer(.006, .93, 750, 5900, .024, .0005)
    layer(.017, .81, 37, 153, .31, .044)
    for i, at in enumerate([.031, .074, .135, .173, .26, .33, .425, .52, .65, .79]):
        v = .91 * np.exp(-at*2.33)
        layer(at, v, 260, rand(1400, 3700), .015, .0006)
        layer(at+.008, v, 75, 430, .073)
        chips(at, .125, 11, v*.68)
    chips(.55, .69, 38, .23)
    start('stoneJet', .73)
    wash(0, 1, .62)
    layer(0, .49, 240, 1850, .074, .008)
    start('stoneTide', 1.27)
    wash(0, 1, 1.13)

    for key, data in out.items():
        # A short diffuse reflection for the stone deck. Keep the start sample aligned.
        if key.startswith('stone'):
            dry = data.copy()
            for delay in (.043, .069, .097, .137, .18):
                offset = round(delay*sr)
                data[offset:] += dry[:-offset] * (.14*np.exp(-delay*8))
        data *= np.minimum(1, np.arange(len(data))[::-1]/(.025*sr))
        data[:] = .82*np.tanh(1.54*data/np.max(np.abs(data)))
    return out
