"""Render original one-shot effects with 100 ms of guard space between cues.
Run with Python + numpy + ffmpeg. Output directory defaults to public/audio.
"""
import sys, subprocess, json
from pathlib import Path
import numpy as np

dest=Path(sys.argv[1] if len(sys.argv)>1 else 'public/audio')
dest.mkdir(parents=True,exist_ok=True)
sr=32000
rng=np.random.default_rng(71)
samples=[]
index={}

def sound(name,length,*voices):
    y=np.zeros(round(length*sr))
    for volume,start,attack,decay,mode,a,b in voices:
        i=round(sr*start)
        t=np.arange(len(y)-i)/sr
        if mode=='noise':
            f=np.fft.rfftfreq(len(t),1/sr)
            z=np.fft.rfft(rng.normal(size=len(t)))
            wave=np.fft.irfft(z*np.exp(-(f/b)**4)*(1-np.exp(-(f/a)**4)),len(t))
            wave/=wave.std()*1.85
        elif mode=='tone':
            wave=np.sin(2*np.pi*(a*t+(b-a)*t*t/(2*t[-1])))
        else:
            wave=np.sin(2*np.pi*(b*t+(a-b)*.034*(1-np.exp(-t/.034))))
        y[i:]+=volume*wave*(1-np.exp(-t/attack))*np.exp(-np.maximum(t-attack,0)/decay)
    y*=np.minimum(1,(len(y)-1-np.arange(len(y)))/(.018*sr))
    y=np.tanh(y/max(abs(y))*1.6)*.84
    index[name]=[sum(map(len,samples))/sr,length]
    samples.extend((y,np.zeros(int(sr*.10))))

def n(vol,start,lo,hi,decay,attack=.001):
    return (vol,start,attack,decay,'noise',lo,hi)
def thud(vol,start,a,b,decay):
    return (vol,start,.0015,decay,'drop',a,b)
def tone(vol,start,f,decay,ratio=1,attack=.002):
    return (vol,start,attack,decay,'tone',f,f*ratio)
def metal(base,tail=1):
    return [tone(.7/(i+1)**.52,0,base*r,tail*(.34-i*.05)) for i,r in enumerate([1,1.51,2.12,2.83,4.22,5.47])]

sound('jump',.23,n(.9,0,190,1920,.048,.006),tone(.32,0,237,.085,2.8,.012))
sound('step',.19,n(.95,0,147,700,.023),n(.25,.021,1240,5700,.018),thud(.38,0,128,69,.042))
sound('land',.29,n(.83,0,88,560,.049),n(.5,.024,840,3220,.027),thud(.85,0,211,63,.085))
sound('perfect',1.18,*metal(880),*metal(1320,.82),n(1.4,0,620,9500,.018),thud(1.5,.002,267,57,.1),n(.3,.023,5150,11200,.15,.05))
sound('shatter',.92,n(1,0,710,11300,.077),thud(1,0,420,45,.129),*[tone(.27,rng.random()*.16,f,.075,.92) for f in (762,1083,1496,2677,3275,4164,5221,6401)])
sound('slash',.36,n(.87,0,360,2600,.063,.022),n(.47,.035,2020,7000,.053),tone(.17,0,1435,.098,.29,.023))
sound('charge',.88,tone(.49,0,197,.4,3.25,.16),tone(.37,0,297,.4,3.25,.17),n(.56,.02,320,4500,.29,.19))
sound('projectile',.47,thud(.94,0,1100,90,.092),n(.94,0,360,2440,.116,.018),tone(.25,0,870,.1,.24))
sound('thunder',1.84,n(1,0,1550,9900,.018),n(.94,.024,140,3930,.109),thud(1.25,0,188,44,.26),n(.79,.057,30,230,.52),n(.45,.35,80,860,.18),n(.25,.76,70,200,.27))
sound('rock',1.3,thud(.95,0,260,48,.23),n(1,0,40,390,.34),*[n(.5,rng.random()*.4,300,2700,.031) for _ in range(11)])
sound('water',1.44,n(.72,0,280,5400,.35,.09),n(.5,0,280,1010,.4),*[tone(.17,rng.random()*.65,300+rng.random()*1050,.033,3) for _ in range(19)])
sound('fire',1.42,n(1,0,40,510,.4,.09),n(.58,0,620,3460,.27,.035),*[n(.34,rng.random()*.86,820,6600,.011) for _ in range(13)])
sound('wind',.87,n(.9,0,182,1830,.17,.085),tone(.32,.012,363,.21,2.3,.07),n(.34,.18,1530,6420,.12))
sound('skill',.94,tone(.65,0,294,.17),tone(.47,.05,440,.18),tone(.36,.1,660,.24),n(.62,0,500,2350,.115,.035),thud(.45,.021,211,85,.105))
sound('ultimate',1.64,*metal(293,1.7),thud(1.53,.07,216,48,.37),n(.94,.08,180,1650,.24,.04),tone(.35,.15,880,.35))
sound('phase',2.23,*metal(147,2.65),n(.42,0,130,1640,.89,.48),tone(.18,0,110,1.3,2,.37),tone(.12,0,220,1.5,2,.43))
sound('fall',.93,n(1,0,65,1570,.18),thud(1.22,0,202,42,.28),tone(.23,0,312,.19,.23))
sound('heal',.75,*[tone(.49,i*.088,f,.138,1.02) for i,f in enumerate((440,554,659,880))])
sound('select',.12,tone(.7,0,676,.026),tone(.4,.014,1014,.021),n(.16,0,442,2670,.015))
sound('loot',.76,*[tone(.43,i*.06,f,.14) for i,f in enumerate((659,880,1318,1760))])
sound('win',1.79,*[tone(.43,i*.118,f,.28) for i,f in enumerate((294,370,440,587,880))],n(.15,.1,4300,9200,.37,.08))
# Broad transient, falling bass and scattered rock fragments.
sound('hammer',1.72,n(1.1,0,700,6300,.021),thud(1.8,.004,238,49,.32),thud(.97,.018,156,88,.26),
      n(1.36,.009,60,560,.32),n(.5,.115,42,190,.46),*[n(.46,rng.random()*.53,410,3300,.04) for _ in range(15)])
# Leading splash, a travelling crest, then the small bubbles behind the wave.
sound('surge',2.18,n(.63,0,130,660,.48,.042),n(.73,0,620,5400,.34,.086),
      n(.81,.19,260,1700,.47,.23),n(.71,.44,1060,6900,.38,.18),n(.54,.83,360,3600,.34,.15),
      *[n(.32,rng.random()*1.36,880,7900,.033,.012) for _ in range(47)],
      *[tone(.15,rng.random()*1.55,rng.uniform(350,1410),.025,4,.004) for _ in range(42)])
subprocess.run(['ffmpeg','-y','-v','error','-ar',str(sr),'-ac','1','-f','f32le','-i','-','-c:a','libvorbis','-q:a','6',str(dest/'effects.ogg')],input=np.concatenate(samples).astype('<f4').tobytes(),check=True)
(dest/'effects.json').write_text(json.dumps(index,indent=2)+'\n',newline='\n')
