"""Offline, deterministic skill foley for render_effects.py. Requires only NumPy."""
from pathlib import Path
import wave
import numpy as np


def skill_effects(sr):
    rng = np.random.default_rng(72183)
    rand = rng.uniform
    bank = {}
    pi2 = 2 * np.pi
    y = None

    def begin(length):
        nonlocal y
        y = np.zeros(round(sr * length))

    def layer(gain, start, attack, tail, low, high=None, glide=.045):
        """Band of turbulence or a damped mode with exponential frequency drift."""
        i = round(sr * start)
        count = min(len(y) - i, round(sr * (attack + tail * 6)))
        if count < 4:
            return
        t = np.arange(count) / sr
        env = (1 - np.exp(-t / attack)) * np.exp(-np.maximum(0, t - attack) / tail)
        if high is None or high < 0:
            final = low if high is None else -high
            w = np.sin(pi2 * (t * final + (low - final) * glide * (1 - np.exp(-t / glide))))
        else:
            f = np.fft.rfftfreq(count, 1 / sr)
            band = np.exp(-(f / high)**4) * (1 - np.exp(-(f / low)**4))
            w = np.fft.irfft(np.fft.rfft(rng.standard_normal(count)) * band, count)
            w /= max(w.std() * 2, .001)
        y[i:i+count] += gain * env * w

    def grit(count, start, span, lo, hi, level, decay, fall=0):
        for _ in range(count):
            pos = rand(0, 1)
            f = rand(lo, hi)
            layer(level * rand(.3, 1) * np.exp(-fall * pos), start + pos * span,
                  .00035, rand(.3, 1.3) * decay, f, min(14500, f * rand(1.6, 3.8)))

    def ring(at, freq, level, tail, ratios):
        for i, r in enumerate(ratios):
            layer(level / (1+i)**.72, at, .0017, tail / (1+.37*i), freq*r)

    def finish(key, tile=False, room=.12):
        nonlocal y
        # Unequal, short early reflections. No runtime convolution or delay nodes.
        for ms, coeff in ((23,.95), (39,-.64), (68,.53), (109,.38), (143,-.24)):
            d = round(ms * sr / 1000)
            y[d:] += room * coeff * y[:-d]
        if tile:
            # Wrap the extra 250 ms into the head at equal power.
            n = round(.25*sr)
            a = np.linspace(0, np.pi/2, n)
            y[:n] = y[:n]*np.sin(a) + y[-n:]*np.cos(a)
            y = y[:-n]
        else:
            n = round(.048*sr)
            y[-n:] *= np.linspace(1, 0, n)
        peak = np.max(abs(y))
        y = .84*np.tanh(y * min(2.2/peak, .164/y.std()))
        bank[key] = y

    def ignition(at, size):
        layer(size, at, .016, .23, 53, 330)
        layer(.52*size, at, .043, .18, 260, 1580)
        layer(.7*size, at, .003, .115, 182, -54)
        grit(68, at, .92, 740, 4800, size*.54, .006, 2.4)

    begin(1.32)
    ignition(0, 1)
    layer(.58, .15, .08, .33, 72, 200)
    finish('rageIgnite')
    begin(.42)
    layer(.78, 0, .008, .079, 180, 1240)
    grit(23, 0, .28, 950, 4600, .44, .005, 3)
    finish('emberFist')

    # Shift the air resonance up on intake, then release a descending gust.
    def gust(at, width, gain):
        for i, f in enumerate((280,430,780,960,690,440,310,170)):
            layer(gain*(.9-.06*i), at+i*width*.068, width*.039, width*.082, f*.6, f*1.4)
        layer(gain*.38, at+.09*width, .04*width, .16*width, 1300, 6000)

    begin(1.18)
    gust(0,.71,.9)
    gust(.22,1.24,1)
    finish('windGather')
    begin(.42)
    gust(0,.49,1)
    finish('windFist')

    begin(1.7)
    layer(1, 0, .001, .05, 170, 4900)
    layer(.95, .008, .003, .18, 173, -56)
    ring(.008, 226, .53, .42, (1,1.48,2.06,2.74,3.91,5.13,7.44,10.13))
    ring(.011, 229, .28, .39, (1,2.06,2.74,3.91))
    grit(14,.02,.27,2600,5800,.28,.01,1.8)
    finish('metalShock', room=.27)

    begin(1.35)
    for i, at in enumerate((0,.028,.082,.174,.203,.32,.47,.51,.68)):
        f = rand(190,430)
        layer(.7,at,.0007,.024,f,-f*.72)
        layer(.84,at,.0006,.018,420,rand(1600,4300))
        layer(.48,at,.005,.05,110,360)
    grit(118,0,1,1450,6200,.31,.018,.9)
    layer(.41,.02,.06,.29,320,920)
    finish('vineBind')

    def water_drops(n, span, level):
        for _ in range(n):
            f = rand(490,2140)
            at = rand(0,span)
            layer(level*rand(.18,1),at,.001,.008,f,-f*1.38,.013)
            layer(level*.7,at,.0008,.015,1900,8200)

    # Peludo's CC0 bucket splashes, cut and high-passed (see docs/音频.md).
    # Tame the close-mic transients before stacking a low swell and its spray.
    def splash(index, start, speed, gain):
        path = Path(__file__).resolve().parents[1] / 'assets-source' / 'audio' / f'splash{index}.wav'
        with wave.open(str(path)) as clip:
            data = np.frombuffer(clip.readframes(clip.getnframes()), dtype='<i2') / 32768
            step = speed * clip.getframerate() / sr
        offset = round(start * sr)
        t = np.arange(len(y) - offset) * step
        pressure = np.interp(t, np.arange(len(data)), data, right=0)
        y[offset:] += gain * np.tanh(pressure * 16)

    begin(1.65)
    splash(2, 0, .72, 1)
    splash(1, .13, .85, .82)
    splash(2, .43, 1.17, .32)
    layer(.44,0,.018,.16,85,380)
    layer(.21,.04,.072,.28,420,2100)
    layer(.09,.068,.088,.3,2200,8700)
    water_drops(125,.89,.15)
    finish('tideWard', room=.07)
    begin(.96)
    layer(.88,0,.046,.189,97,440)
    layer(.42,.04,.074,.26,800,5700)
    grit(80,.02,.67,1270,4900,.42,.01)
    finish('rainOnset')
    begin(3.45)
    for start in np.arange(0,3.4,.17):
        layer(rand(.21,.4),start,.082,.26,540,5100)
        layer(.29,start,.071,.27,110,780)
    grit(620,0,3.45,1800,6300,.57,.008)
    water_drops(135,3.45,.34)
    finish('rainBed',tile=True)

    def rocks(n, length, gain, fall):
        for _ in range(n):
            t = rand(0,length)
            a = gain*rand(.24,1)*np.exp(-fall*t/length)
            f = rand(75,290)
            layer(a,t,.001,.028,f,f*2.6)
            layer(a*.55,t,.0009,.012,f*4,f*10)

    begin(1.14)
    layer(1,0,.006,.22,58,282)
    rocks(58,.83,1,2)
    finish('rockForm')
    begin(2.25)
    rocks(240,2.25,.64,0)
    for t in np.arange(0,2.2,.105):
        layer(rand(.3,.71),t,.026,.09,55,216)
    finish('rockRoll',tile=True)
    begin(.57)
    layer(1,0,.001,.08,192,-49)
    layer(1.1,0,.001,.073,110,830)
    rocks(26,.39,.73,2)
    finish('rockCrash')

    # Distinguish a distant sky strike from an arc buzzing across a short gap.
    begin(.96)
    layer(.84,0,.058,.26,48,235)
    grit(33,.02,.64,650,4200,.31,.012)
    layer(.21,.03,.16,.27,128,690)
    finish('stormMark')
    begin(2.42)
    for at, size in ((0,1),(.016,.67),(.061,.71),(.129,.46),(.234,.33)):
        layer(size,at,.00045,.039,490,9400)
        layer(1.3*size,at,.0018,.12,87,1260)
    layer(.97,.023,.006,.21,151,-48)
    for at in (0,.11,.24,.37,.62,.74,1.17,1.44):
        layer(1.48*np.exp(-1.53*at),at,.03,.29,42,rand(135,330))
    finish('skyStrike',room=.39)
    begin(.37)
    for at in (0,.006,.021,.053,.113,.148):
        layer(.94,at,.0002,.009,610,8900)
        layer(.63,at,.0004,.022,rand(850,1300),-160,.009)
    layer(.5,0,.007,.07,133,830)
    finish('arcSnap')
    begin(2.65)
    t = np.arange(len(y))/sr
    phi = pi2*np.cumsum(99+3*np.sin(14*t)+1.9*np.cos(31*t)+rng.normal(0,11,len(t)))/sr
    y += .22*np.tanh(2.7*np.sin(phi)) + .087*np.sin(3*phi+.7*np.sin(7*phi))
    for at in np.arange(.002,2.63,.01):
        a = rand(.04,.42)
        layer(a,at,.0003,.004,380,3900)
        if rand(0,1)<.21:
            layer(.57,at,.00025,.004,1900,rand(4600,11200))
            layer(.44,at,.0004,.009,rand(510,1170),-220,.005)
    finish('arcLive',tile=True,room=.05)

    begin(.54)
    gust(0,.6,.9)
    layer(.54,.006,.005,.088,162,-344,.07)
    layer(.56,.15,.005,.051,371,-164)
    finish('armExtend')
    begin(1.05)
    for at in (0,.097,.38,.47):
        layer(.66,at,.003,.062,137,-55)
        layer(.63,at,.003,.053,63,265)
    layer(.21,.02,.18,.15,285,1660)
    finish('bloodDrain')
    begin(.85)
    layer(.95,0,.004,.068,200,775)
    layer(.54,0,.002,.1,214,-97)
    ring(.036,523,.28,.21,(1,1.51,2.59,3.16,5.03))
    finish('guardSeal')
    begin(.58)
    layer(.54,0,.041,.053,1760,8100)
    ring(.062,988,.31,.119,(1,1.5,2.01,3.005))
    finish('goldFocus')
    begin(1.26)
    ignition(.064,.65)
    ring(.003,587,.29,.32,(1,2.37,3.08,4.23))
    finish('lanternFlare')
    return bank
