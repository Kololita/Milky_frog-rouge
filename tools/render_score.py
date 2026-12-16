"""Original looping score for Milky Frog. Run with Python, numpy and FFmpeg.
All layers of an encounter are rendered on the exact same sample grid.
Usage: python tools/render_score.py [output_directory] [track ...]
"""
import sys, subprocess, math
from functools import lru_cache
from pathlib import Path
import numpy as np

SR=32000
TAU=math.tau
OUT=Path(sys.argv[1] if len(sys.argv)>1 else 'public/audio/music')
OUT.mkdir(parents=True,exist_ok=True)
def timebase(seconds):
    return np.arange(round(seconds*SR))/SR

def noise(n,low,high):
    freqs=np.fft.rfftfreq(n,1/SR)
    mask=np.exp(-(freqs/high)**4)*(1-np.exp(-(freqs/low)**4))
    rand=rng.normal(size=(2,len(freqs)))
    x=np.fft.irfft(mask*(rand[0]+1j*rand[1]),n)
    return x/(x.std()+1e-8)

def env(t,a,d,r):
    return (1-np.exp(-t/a))*np.exp(-np.maximum(0,t-d)/r)

@lru_cache(maxsize=390)
def note(inst,midi,d):
    f=440*2**((midi-69)/12)
    sustain=inst in ('shaku','reed','bow','pad','bass','brass')
    t=timebase((d+1.35) if sustain else (3.7 if inst=='bell' else 2.0))
    p=TAU*f*t
    if inst in ('pad','bow','brass'):
        # Slow independent drift in each desk of the string section.
        sound=np.zeros_like(t)
        for i,detune in enumerate([-.0055,-.001,.002,.005]):
            q=p*(1+detune)+(.12+.0004*f)*np.sin(TAU*(4.2+.18*i)*t+i)+i*2.1
            for h in range(1,{'pad':5,'bow':8,'brass':11}[inst]):
                sound+=np.sin(h*q+.2*h)*(.84 if inst!='pad' else .65)**(h-1)/h**.46
        a={'pad':.33,'bow':.066,'brass':.03}[inst]
        x=sound*env(t,a,d,a*.8+.085)*(.85+.15*np.cos(t*5))
    elif inst=='shaku':
        # Airy bamboo flute, scoop into the pitch and delayed vibrato.
        q=p-f*.017*(1-np.exp(-t/.043))+.49*np.sin(t*30)*np.minimum(1,t*2.7)
        breath=noise(len(t),1300,5800)*(.047+.24*np.exp(-t*23))
        x=(np.sin(q)+.24*np.sin(2*q)+.17*np.sin(3*q)+breath)*env(t,.021,d,.078)
        x*=.87+.13*np.sin(t*24)
    elif inst=='shamisen':
        # Plectrum strike and a short buzzing bridge resonance.
        q=p+f*.002*(1-np.exp(-t/.02))
        x=sum(np.sin(q*(i+.00055*i*i))*np.exp(-t*(2.8+.65*i))/i**.51 for i in range(1,11))
        x+=noise(len(t),1300,6900)*(.51*np.exp(-t*97)+.1*np.exp(-t*9)*abs(np.sin(q)))
        x*=env(t,.0009,d,.08)
    elif inst=='reed':
        q=p+.32*np.sin(t*31)*np.minimum(1,t*2.8)-f*.009*(1-np.exp(-t/.03))
        x=np.sin(q)+.21*np.sin(2*q+.2)+.14*np.sin(3*q)+.045*np.sin(4*q)
        x=(x*(.93+.07*np.sin(30*t)) + noise(len(t),1200,5400)*(.035+.10*np.exp(-t*28)))*env(t,.036,d,.091)
    elif inst=='bass':
        x=(np.sin(p)+.32*np.sin(2*p)+.18*np.sin(3*p)*np.exp(-t*6)+.12*np.sin(p*.5))*env(t,.008,d,.05)*np.exp(-t*.64)
    else:
        # Inharmonic struck and plucked partials decay at different rates.
        ratios,levels,decay={
          'silk':([1,2.002,3.004,4.013,5.03,6.06,7.1,8.14],[1,.65,.24,.29,.12,.10,.06,.03],.54),
          'wood':([1,2,3.99,9.1],[1,.14,.34,.1],.22),
          'bell':([1,2.01,2.76,4.08,5.44,6.79],[1,.23,.27,.19,.08,.06],1.03),
          'wire':([1,2,3.01,4.02,5.03,6.07],[1,.4,.57,.21,.22,.19],.25)
        }[inst]
        x=sum(v*np.sin(p*r+.14*r)*np.exp(-t*(1+i*.53)/decay)
              for i,(v,r) in enumerate(zip(levels,ratios)) if f*r<14500)
        x+=.055*noise(len(t),800,6500)*np.exp(-t*82)
        x*=env(t,.0017,d,.15 if inst!='bell' else .42)
    return (x/np.max(abs(x))*np.minimum(1,(t[-1]-t)*60)).astype('f')

@lru_cache(None)
def drum(name):
    t=timebase(2.4)
    if name in ('drum','skin','low'):
        f={'drum':72,'skin':127,'low':53}[name]
        p=TAU*(f*t+2.3*(1-np.exp(-t*38)))
        x=(np.sin(p)+.34*np.sin(p*1.53)+.16*np.sin(p*2.12))*np.exp(-t*(f/19+1))
        x+=.34*noise(len(t),200,1750)*np.exp(-t*32)+.15*noise(len(t),1600,5300)*np.exp(-t*125)
    elif name in ('taiko','war'):
        f=74 if name=='taiko' else 56
        q=TAU*(f*t+1.35*(1-np.exp(-t*56)))
        x=sum(np.sin(q*r)*a*np.exp(-t*k) for r,a,k in [(1,1,4.4),(1.59,.65,6),(2.13,.43,7),(2.72,.32,11),(3.5,.3,13)])
        x+=.47*noise(len(t),210,2100)*np.exp(-t*25)+.22*noise(len(t),2100,6400)*np.exp(-t*78)
        x=np.tanh(x*.85)
    elif name=='rim':
        x=noise(len(t),650,6100)*np.exp(-t*22)+1.3*np.sin(1390*t)*np.exp(-t*23)
    elif name=='stick':
        x=sum(np.sin(TAU*f*t) for f in [620,1102,1766])*np.exp(-t*46)+noise(len(t),700,4500)*np.exp(-t*60)
    else:
        x=noise(len(t),4700,13400)*np.exp(-t*(2.8 if name=='wash' else 36))
    x*=env(t,.001,2,.07)
    return (x/np.max(abs(x))).astype('f')

def add(buf,x,start,level,pan):
    i=round(start*SR)%len(buf)
    gains=level*np.array([math.sqrt(.5-pan*.5),math.sqrt(.5+pan*.5)],dtype='f')
    m=min(len(x),len(buf)-i)
    buf[i:i+m]+=x[:m,None]*gains
    if m<len(x):buf[:len(x)-m]+=x[m:,None]*gains

def space(buf,wet):
    # Circular diffuse tail plus early stereo reflections. Tails wrap to bar one.
    n=len(buf)
    mono=np.fft.rfft(buf.mean(axis=1))
    for ch in range(2):
        t=timebase(2.6)
        ir=noise(len(t),205,4300)*np.exp(-t*2.5)*np.minimum(1,t*25)
        ir=ir/np.linalg.norm(ir)
        for i in [.031,.047,.061,.12]:ir[int((i+.006*ch)*SR)]+=.26
        buf[:,ch]+=wet*np.fft.irfft(mono*np.fft.rfft(ir,n),n)
    return buf

def save(name,buf,rms):
    scale=rms/(np.mean(buf**2)**.5+1e-9)
    buf=.88*np.tanh(buf*scale/.88)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',
        '-c:a','libvorbis','-q:a','4',str(OUT/(name+'.ogg'))],input=buf.astype('<f4').tobytes(),check=True)
    print(name,round(len(buf)/SR,3),flush=True)

# Tonics, pentatonic modes, bass movements and eight-bar melodic phrases.
# Negative degrees descend into the octave below. A dot is a rest.
scores={
 'home':(84,50,'major',[0,3,2,4,0,1,2,4],'silk','024.5.42 1..2.4.. 3.245.67 5...4... 0.2.45.4 21.2.0.. 1.24.2.1 0.......'),
 'journey':(96,48,'major',[0,4,3,2,1,3,4,0],'reed','0..1.2.4 5...4.2. 3.5..6.7 4....... 1..2.4.5 6.5.3... 2.14..1. 0.......'),
 'rest':(66,48,'major',[3,2,1,0,3,4,1,0],'bell','5...3.2. 4....... 1..2..1. 0....... 3...5..6 4...2... 1..2.... 0.......'),
 'shop':(104,52,'major',[0,3,1,4,0,3,4,0],'wood','0.2.4..5 .5.32.1. 1.3.2.1. 4..4.2.. 5.7.6.5. .3.2.1.. 42.1..2. 0.......'),
 'event':(79,50,'minor',[0,3,1,4,0,2,1,3],'silk','0...1.23 4..3.... 5..41... 3....... 0..3.4.. 2..1.... 1.2..3.. 0.......'),
 'practice':(94,50,'minor',[0,0,3,4,0,1,3,0],'wood','02.3.4.. .32.1... 3.4.5.3. 2..1.... 0..1.2.. 3.2..4.. 53.21... 0.......'),
 'combat':(128,50,'minor',[0,4,1,3,0,2,3,4],'silk','0.03.245 4.2.12.. 1.3..4.5 3..2.1.. 0.02.345 7.5.4..3 2.1.23.1 0...4.1.'),
 'samurai':(132,50,'dark',[0,0,3,1,0,4,3,0],'shaku','3..4.3.2 1.0...1. 23..5.43 2....... 3..5.67. 65..43.2 1.2..31. 0.......'),
 'stonekeeper':None,  # Dedicated arrangement below.
 'cinderWarden':(126,46,'dark',[0,1,0,4,0,1,3,4],'wire','00.3.01. 41..31.. 00.3.05. 4.31.31. 0.0.12.3 5.41.3.. 3..21.21 0...1.4.'),
 'scythemoth':(148,48,'minor',[0,2,4,3,1,4,3,2],'bell','0.24.5.7 .5.24..2 41.42..1 3..2.... 1.34.6.5 4..5.4.. 3.2.12.1 0...2.4.'),
 'victory':(100,50,'major',[0,2,3,4,0,1,4,0],'silk','0.24.5.. 7...6.5. 3..5.7.. 6..4.... 5.7..9.. 8..7.5.. 4.2.1.4. 5.......'),
 'defeat':(64,48,'minor',[0,4,3,1,0,1,4,0],'reed','5...4... 3..2.... 1....... ........ 3...2... 1..2.... 1....... 0.......'),
}

def render_guardian():
    """Fault Line: 32 bars in D, half-time anvil beats against a 3+3+2 pedal."""
    beat=60/156
    stems=[np.zeros((round(128*beat*SR),2),dtype='f') for _ in range(3)]
    @lru_cache(None)
    def chug(midi,side,length):
        t=timebase(length*beat+.18)
        phase=TAU*440*2**((midi-69)/12)*(1+.003*side)*(t+.0008*(1-np.exp(-t*24)))
        pick=noise(len(t),430,3800)*np.exp(-t*64)
        body=sum(np.sin(phase*f)*a for f,a in [(1,1),(1.5,.64),(2,.38),(3,.2)])
        grain=np.tanh((body+.28*pick)*2.6)*env(t,.003,length*beat,.046)
        # Roll off fizz above the speaker cabinet's upper range.
        freqs=np.fft.rfftfreq(len(t),1/SR)
        response=(1-np.exp(-(freqs/86)**2))/(1+(freqs/2850)**6)
        return np.fft.irfft(np.fft.rfft(grain)*response,len(t)).astype('f')
    @lru_cache(None)
    def choir(midi):
        # Sustained open vowel, three slightly detuned voices. No extra attacks
        # in the band occupied by the hammer and stone debris.
        f=440*2**((midi-69)/12)
        t=timebase(beat*4+.7)
        wave=np.zeros_like(t)
        for voice,detune in enumerate((-.004,0,.004)):
            phase=TAU*f*t*(1+detune)+.21*np.sin(TAU*(4.35+.12*voice)*t+voice)+voice*1.63
            for h in range(1,12):
                hz=f*h
                weight=.32/h+(.62*math.exp(-((hz-710)/178)**2)+.35*math.exp(-((hz-1140)/215)**2))/h**.55
                wave+=weight*np.sin(phase*h)
        return (wave*env(t,.24,beat*3.52,.16)/3).astype('f')
    roots=[38,38,39,38,34,36,39,33,38,41,36,38,34,36,39,38,
           34,34,36,36,38,38,39,33,38,38,39,41,43,41,39,33]
    for bar,key in enumerate(roots):
        def play(layer,pos,sound,level,pan=0):
            add(stems[layer],sound,(bar*4+pos)*beat,level,pan)
        def hit(layer,pos,kind,vol,pan=0):
            play(layer,pos,drum(kind),vol,pan)
        def line(layer,pos,kind,midi,dur,level,pan=0):
            play(layer,pos,note(kind,midi,round(beat*dur,4)),level,pan)
        fill=bar%8==7
        bridge=16<=bar<20
        # First break: keep the sparse falls arrangement's long pedal. Occasional
        # pickups on beat four give the approach a little more weight.
        accents=[0] if bridge else [0,2] if bar%2 else [0,1.5,3]
        for j,pos in enumerate(accents):
            pitch=key+(7 if j==1 and bar%2 else 0)
            dur=2.5 if bridge else 1.24 if len(accents)==2 else .86
            for side in [-1,1]:
                play(0,pos+.009*side,chug(pitch,side,dur),.32,side*.76)
            line(0,pos,'bass',pitch-12,dur+.19,.63)
        if not bridge or bar%2==0:
            hit(0,0,'war',1)
            hit(0,0,'low',.43)
        if not bridge:
            if bar%2:hit(0,3,'taiko',.43,.16)
            for j in range(4):
                line(0,j,'bow',key+12+[0,7,12,7][j],.69,.35,-.42)
        motif=[(0,0,1.05),(1.5,7,.65),(3,12,.7)] if bar%2==0 else [(0,7,1.6),(2.5,0,.6)]
        if bridge:motif=[(0,12,2.5),(3,7,.8)]
        for pos,interval,duration in motif:
            line(0,pos,'brass',key+interval,duration,.73,.19)
            line(0,pos,'brass',key+12+interval,duration,.42,-.18)
        # First quake: answer the low horn with a single string line over
        # the original two strokes. Give every other measure a soft pickup.
        line(1,0,'brass',key+7,2.52,.29,-.18)
        if not bridge:
            hit(1,1.5 if bar%2==0 else 1,'taiko',.67,-.26)
            hit(1,2,'skin',.65,.18)
            if bar%4==2:hit(1,3.5,'taiko',.42,.26)
            for pos in (.5,2.5):hit(1,pos,'hat',.095,-.31)
            if bar%2==0:hit(1,2.75,'taiko',.32,.28)
        if bar%4==3:
            line(1,0,'brass',key+19,1.85 if fill else 2.55,.23,.22)
        elif bridge:
            line(1,0,'bow',key+24,3.35,.26,.34)
        else:
            first,last=(19,24) if bar%2==0 else (24,19)
            line(1,0,'bow',key+first,1.78,.32,.38)
            line(1,2,'bow',key+last,1.45,.27,.38)

        # Second quake: wide D minor / Phrygian chords with an A major
        # turnaround. Keep the inner voice close, even as the bass descends.
        third=3 if key in (38,43) else 4
        inner=key+12+third
        line(2,0,'brass',inner,2.9 if fill else 3.54,.32,-.37)
        line(2,0,'bow',key+19,3.58,.29,.59)
        play(2,0,choir(key+12),.57,-.52)
        play(2,0,choir(key+19),.48,.48)
        # Soprano arches over the final eight bars, then C# leads back to D.
        top=[69,69,70,69,65,67,70,73,69,72,67,69,70,72,70,69,
             65,65,67,67,69,69,70,73,69,74,75,77,79,77,75,73][bar]
        line(2,.12,'bow',top,3.12 if fill else 3.57,.24,-.56)
        if bar%4==0:
            line(2,0,'brass',key+24,1.45,.34,.24)
        if not bridge:
            # Reinforce the existing downbeat; avoid a second stream of fast hats.
            if bar%2==0:hit(2,0,'taiko',.42,.18)
            else:hit(2,2.5,'taiko',.35,.24)
            if fill:
                for j in range(3):hit(2,3.25+.25*j,'drum',.21+.066*j,.4-.4*j)
    for i,buf in enumerate(stems):
        save(['stonekeeper','stonekeeper-1','stonekeeper-2'][i],space(buf,[.128,.145,.20][i]),[.143,.070,.078][i])
    # A continuous stereo bed, outside the rhythmic stems. Restrict the spray
    # and cut sub-bass so it doesn't mask the hammer or fill every pause with hiss.
    n=len(stems[0])
    phase=TAU*np.arange(n)/n
    falls=np.zeros_like(stems[0])
    tide=.86+.105*np.sin(phase*5)+.074*np.cos(phase*11)
    pool=noise(n,175,490)*.45
    for ch in range(2):
        mist=noise(n,1150,3800)*(.18+.04*np.sin(phase*13+ch*2))
        falls[:,ch]=(pool+noise(n,310,1020)*.62+mist)*tide
    save('stonekeeper-3',falls,.018)
    render_downbeat()

def render_downbeat():
    """A single D drum for both phrase entries, independent of the loop."""
    global rng
    rng=np.random.default_rng(7180)
    t=timebase(1.55)
    # Let the stone sample own the initial crack. Drum skin blooms behind it,
    # settles on D2, and carries enough upper modes for laptop speakers.
    p=TAU*(73.416*t+1.18*(1-np.exp(-t/.029)))
    shell=sum(amp*np.sin(ratio*p)*np.exp(-t/decay) for ratio,amp,decay in [
        (1,1,.31),(1.51,.45,.22),(2.02,.46,.19),(2.68,.23,.125),(4.14,.14,.087)])
    sub=.58*np.sin(.5*p)*np.exp(-t/.27)
    skin=.28*noise(len(t),240,1500)*np.exp(-t/.058)
    dry=np.tanh((shell+sub+skin)*(1-np.exp(-t/.005))*1.18)
    # Non-circular reflections: no reverse tail leaking into the leading edge.
    room=np.empty((len(t),2))
    for ch in range(2):
        ir=noise(len(t),120,1900)*np.exp(-t/.21)*np.minimum(1,t/.044)
        ir/=np.linalg.norm(ir)
        ir[round(SR*(.048+.014*ch))]+=.48
        n=2*len(t)
        wet=np.fft.irfft(np.fft.rfft(dry,n)*np.fft.rfft(ir,n),n)[:len(t)]
        room[:,ch]=(dry+.31*wet)*np.clip((1.55-t)/.22,0,1)
    save('stonekeeper-downbeat',room,.255)

def render_charge(n,beat,key,scale,roots):
    # Same 24 bars as the combat score. The implied tempo halves to 74 BPM.
    buf=np.zeros((n,2),dtype='f')
    for bar in range(24):
        i=bar%8
        r=roots[i]
        root=r if r<3 else r-5
        def voice(kind,degree,pos,dur,level,pan):
            octave,step=divmod(root+degree,5)
            sample=note(kind,key+12*octave+scale[step],round(dur*beat,3))
            add(buf,sample,(bar*4+pos)*beat,level,pan)
        voice('pad',0,0,3.65,.31,-.32)
        voice('pad',3,0,3.45,.24,.39)
        # A high suspended ninth, a slow double pulse and fragments of the bell theme.
        if i in (1,3,5,7):voice('bow',6,.5,2.55,.084,.22)
        voice('bass',-5,0,1.48,.21,0)
        for pos,level in [(0,.27),(2,.15)]:
            add(buf,drum('low'),(bar*4+pos)*beat,level,0)
        if i!=6:voice('bell',[5,8,7,6,5,6,8,5][i],.5 if i%2 else 0,1.9,.105,-.24)
        if i in (2,5,7):voice('silk',3,2.5,.83,.1,.34)
    save('scythemoth-3',space(buf,.41),.099)

def render(name,score):
    global rng
    rng=np.random.default_rng(713+list(scores).index(name))
    note.cache_clear()
    drum.cache_clear()
    if name=="stonekeeper":return render_guardian()
    bpm,key,mode,roots,lead,mel=score
    scale={'major':[0,2,4,7,9],'minor':[0,3,5,7,10],'dark':[0,1,5,7,8]}[mode]
    beat=60/bpm
    hot=name in ('samurai','cinderWarden','scythemoth','combat')
    soft=name in ('rest','defeat','event')
    bars=24 if hot else (8 if name in ('victory','defeat') else 16)
    N=round(4*beat*SR)*bars
    beat=N/SR/(bars*4)
    count=3 if name in ('samurai','scythemoth') else 2 if name=='cinderWarden' else 1
    stems=[np.zeros((N,2),dtype='f') for _ in range(count)]
    def pitched(inst,deg,pos,length,vol,pan=0,layer=0):
        octv,n=divmod(deg,5)
        if layer>=count:return
        x=note(inst,key+12*octv+scale[n],round(length*beat,3))
        add(stems[layer],x,(bar*4+pos)*beat+rng.uniform(-.009,.009),vol*rng.uniform(.89,1.03),pan)
    def hit(kind,pos,vol,pan=0,layer=0):
        if layer<count:
            add(stems[layer],drum(kind),(bar*4+pos)*beat+rng.uniform(-.006,.006),vol*rng.uniform(.87,1),pan)
    for bar in range(bars):
        i=bar%8
        section=bar//8
        r=roots[i]
        root=r if r<3 else r-5
        if name=='samurai':
            # Dedicated arrangements share only the sample grid and mixer.
            japan=name=='samurai'
            if japan:
                for j in ([0,1.5,2.75] if i%2==0 else [0,2,3,3.5]):
                    hit('taiko',j,.88 if j==0 else .57,-.14)
                for j in ([.5,2,3.5] if i%2==0 else [.75,1.5,2.5]):
                    hit('stick',j,.19,.33)
                for j,off in enumerate([0,3,5,3,0,1,3,5]):
                    if j in (1,4,6) and section!=1:continue
                    pitched('shamisen',root+off,j*.5,.38,.42 if j%3==0 else .25,-.34)
                # A koto arpeggio answers each long flute breath.
                if i in (3,7) or section==1:
                    for j,deg in enumerate([0,2,3,5,6,8,7,5]):
                        pitched('silk',deg+2,.5+j*.4,.82,.26,.4)
                for j in (0,1.5,2.5,3.25,3.5,3.75):
                    hit('skin',j,.62,.35,1)
                    pitched('shamisen',root+(3 if j%1 else 0),j,.21,.53,.24,1)
                for j,off in enumerate([5,3,2,3,5,6,8,6]):
                    pitched('bow',off,j*.5,.41,.32,-.3,2)
                    if j%2==0:hit('war',j*.5,.64,0,2)
                if i%2==1:
                    for j in range(6):hit('taiko',2.5+j*.25,.28+j*.086,-.33,2)
            else:
                # Heavy 3+3+2 accents, doubled low brass, bowed ostinato and drum flams.
                pattern=[0,1.5,3] if i%2==0 else [0,1,2.5,3.5]
                for j in pattern:
                    hit('war',j,1.08);hit('taiko',j+.037,.56,.32)
                    pitched('bass',root-5,j,.81,.63)
                    pitched('brass',root,j,.59,.44,-.25)
                    pitched('brass',root+3,j+.018,.48,.33,.27)
                for j,off in enumerate([0,0,3,0,0,3,5,3]):
                    pitched('bow',root+off,j*.5,.33,.32,-.4)
                    if j%2:hit('skin',j*.5,.44,.24)
                for j in (1,3):hit('rim',j,.52,-.24)
                for j in range(16):
                    if j%4 in (0,3):hit('drum',j*.25,.71,.25,1)
                    if j%4 in (1,2):hit('rim',j*.25,.29,-.19,1)
                    if j%2:pitched('brass',root+5,j*.25,.18,.36,.33,1)
                for j,off in enumerate([8,7,5,3]):
                    pitched('bow',root+off,j,.85,.44,-.24,2)
                    pitched('brass',root+off-5,j,.8,.4,.35,2)
                    hit('war',j+.5,.86,0,2)
                if i%2:hit('wash',3,.38,0,2)
            if i in (0,4):hit('wash',0,.26)
            if section!=1 or i>=4:
                phrase=mel.split()[i]
                for j,ch in enumerate(phrase):
                    if ch=='.':continue
                    length=next((k*.5 for k,c in enumerate(phrase[j+1:],1) if c!='.'),4-j*.5)
                    deg=int(ch)+5
                    pitched(lead,deg,j*.5,length*.83,.31 if japan else .56,.14)
                    if section==2:
                        pitched('shamisen' if japan else 'bow',deg-5,j*.5,length*.73,.43,-.26)
            if i%4==3:
                for j in range(4):hit('taiko',3+j*.25,.24+j*.15,.2)
            continue
        # Restrained sustained harmony with open voicings.
        for a,deg in enumerate((root,root+3,root+5)):
            pitched('pad',deg,0,3.84,.22 if hot else .17,[-.4,.35,.14][a])
        if section!=1 or i>=4:
            for j,ch in enumerate(mel.split()[i]):
                if ch=='.':continue
                deg=int(ch)
                dur=next((k*.5 for k,c in enumerate(mel.split()[i][j+1:],1) if c!='.'),4-j*.5)
                inst=lead if section!=2 else ('reed' if lead!='reed' else 'silk')
                pitched(inst,deg+(0 if inst=='brass' else 5),j*.5,dur*.88,.21 if inst=='reed' else .29,.09)
                if section==2 and dur>=1:
                    pitched('silk',deg,.02+j*.5,dur,.18,-.24)
        if section==1 or (i in (3,7) and not soft):
            for j,offset in enumerate([3,5,7,5] if i%2==0 else [7,6,5,3]):
                pitched('silk' if lead!='silk' else 'wood',root+offset,.5+j,.65,.17,-.37)
        if hot:
            for j in range(8):
                offset=[0,3,5,0,3,0,6,3][(j+2*(i%2))%8]
                pitched('bow',root+offset,j*.5,.31,.16 if j%2 else .28,-.36)
            for j in [0,1.5,2.5]:
                pitched('bass',root-5,j,.85,.37)
                hit('low',j,.74)
            for j in ([0,1.5,2,3.25] if name=='scythemoth' else [0,.75,1.5,2.75,3.5]):
                hit('skin',j,.41 if j%1 else .52,.22)
            for j in [1,3]:
                hit('rim',j,.36)
                if name=='cinderWarden':pitched('bell',root+3,j,.19,.2,.3)
            for j in range(8):hit('hat',j*.5,.12 if j%2 else .063,-.28)
            if i%4==3:
                for j in range(5):hit('drum',2.75+j*.25,.15+.08*j,.24)
            # Layer 1 is a rhythmic answer; layer 2 adds the high countermelody.
            for j in range(16):
                if j%4!=2:
                    pitched('wire',root+[5,8,10,8,7,5,3,5][j%8],j*.25,.24,.17 if j%2 else .26,.38,1)
                if j%4 in (0,3):hit('drum',j*.25,.48,-.25,1)
                if j%4!=0:hit('hat',j*.25,.14,.24,1)
            if count>2:
                for j,o in enumerate([5,3,7,6] if i%2 else [3,5,6,8]):
                    pitched('bow',root+o+5,j,.77,.32,.24,2)
                    hit('skin',j+.5,.55,-.15,2)
                    hit('rim',j+.75,.34,.2,2)
                pitched('brass',root+3,0,1.4,.34,.29,2)
                if i%2==0:hit('wash',0,.32,0,2)
        else:
            pitched('bass',root-5,0,2.7,.21)
            for j,deg in enumerate([0,3,5,7,5,3,6,3]):
                if j%2==0 and soft:continue
                if j in (3,6) and section==0:continue
                pitched('silk' if soft else 'wood',root+deg,.5*j,.5,.115 if soft else .145,-.32 if j%2 else .36)
            if not soft:
                for j in (0,2.5):hit('drum',j,.36)
                for j in [1,3]:hit('stick',j,.13,.34)
                for j in range(4):hit('hat',j+.5,.074,-.32)
                if i%2:pitched('bass',root-2,2.5,1,.18)
            if i in (0,4):pitched('bell',root+10,0,1.5,.08,.4)
        if i==0:hit('wash',0,.27 if hot else .085,.06)
    # Slow filtered ambient beds follow their actual room, not a global loop.
    n=N
    for ch in (0,1):
        t=np.arange(n)/n
        drift=.72+.18*np.cos(TAU*(t*5+.08*ch))+.10*np.sin(TAU*t*11)
        if name in ('rest','samurai','journey','event','home'):
            stems[0][:,ch]+=(noise(n,320,1800)*.009+noise(n,2200,7100)*.004)*drift
        elif name=='cinderWarden':
            stems[0][:,ch]+=noise(n,38,420)*.026*drift
    for l,buf in enumerate(stems):
        save(name+('' if not l else '-'+str(l)),space(buf,.21 if hot else .34),
             (.132 if hot else .108) if l==0 else (.071 if l==1 else .061))

    if name=='scythemoth':render_charge(N,beat,key,scale,roots)

if __name__=='__main__':
    for name in sys.argv[2:] or scores:
        render(name,scores[name])
