#!/usr/bin/env python3
"""Original, deterministic additive/subtractive cues. No recordings or external samples."""
from pathlib import Path
import math, numpy as np, wave, subprocess, json, argparse
from scipy.signal import butter, sosfilt
P=argparse.ArgumentParser();P.add_argument('--out',type=Path,default=Path('assets/audio'));P.add_argument('--wav',type=Path);A=P.parse_args()
A.out.mkdir(parents=True,exist_ok=True)
if A.wav:A.wav.mkdir(parents=True,exist_ok=True)
SR=32000
BPM=168
BEAT=60/BPM
TW=math.tau
R=np.random.default_rng(192412)
def tf(seconds): return np.arange(round(SR*seconds),dtype=np.float64)/SR
def hz(n):return 440*2**((n-69)/12)
def wavef(f,t):return np.sin(TW*f*t)
def glide(t,a,b,tau=.034):return TW*(b*t+(a-b)*tau*(1-np.exp(-t/tau)))
def shape(t,attack=.007,release=.2):
    return (1-np.exp(-t/attack))*np.exp(-t/release)*np.minimum(1,np.maximum(0,(t[-1]-t)/.011))
def band(t,h,l):
    return sosfilt(butter(2,[h,l],btype='bandpass',fs=SR,output='sos'),R.uniform(-1,1,len(t)))
def add(bus,x,pos,amp=1,pan=0,wrap=True):
    start=round(pos*SR)
    if start>=len(bus) and not wrap:return
    xx=np.array([x*np.sqrt((1-pan)/2)*amp,x*np.sqrt((1+pan)/2)*amp]).T
    if wrap:
        start%=len(bus); n=min(len(xx),len(bus)-start);bus[start:start+n]+=xx[:n]
        if n<len(xx):bus[:len(xx)-n]+=xx[n:]
    else:
        n=min(len(xx),len(bus)-start);bus[start:start+n]+=xx[:n]
def stereo(x):return np.column_stack((x,x))
def kit(name):
    if name=='kick':
        t=tf(.30);return (np.sin(glide(t,143,47,.024))*.88+band(t,750,3900)*np.exp(-t/.019)*.31)*shape(t,.001,.074)
    if name=='snare':
        t=tf(.31);return (band(t,720,9700)*.83+wavef(177,t)*np.exp(-t/.052)*.32)*shape(t,.002,.075)
    if name=='hat':
        t=tf(.115);return (band(t,5100,12900)+wavef(8127,t)*.15)*shape(t,.001,.024)
    t=tf(.47);return (band(t,1500,9100)*.64+wavef(6407,t)*.12)*shape(t,.003,.135)
KIT={k:kit(k) for k in ['kick','snare','hat','wash']}
PROGRESSION=[(45,[57,60,64,71]),(41,[53,57,60,64]),(48,[55,60,64,67]),(43,[55,59,62,69]),
             (45,[55,60,64,69]),(41,[52,57,60,65]),(50,[53,57,60,65]),(40,[52,55,59,62])]
MOTIF=[[76,74,72,69],[76,72,74,67],[79,76,72,71],[74,71,69,67],[76,74,81,79],[77,76,72,69],[74,72,69,65],[71,74,76,0]]
def keys(note,l):
    t=tf(l);f=hz(note);p=TW*f*t
    return (np.sin(p+.42*np.sin(p*2.003)*np.exp(-t/.34))+.135*np.sin(p*3.010)*np.exp(-t/.29))*shape(t,.011,.38)
def pad(note,l):
    t=tf(l);f=hz(note);p=TW*f*t
    taper=np.sin(np.pi*np.minimum(1,t/(l-.004)))**.66
    return (np.sin(p)+.44*np.sin(p*1.003+.2*np.sin(t*2.4))+.23*np.sin(p*2.0)+.074*np.sin(p*3.0))*taper*.67
def bass(note,l,hard=False):
    t=tf(l);p=TW*hz(note)*t
    return (np.sin(p)+(.31 if hard else .12)*np.sin(p*2+(0.44+np.sin(t*7)*.17)*np.sin(p*.5))+.19*np.sin(p*3))*shape(t,.008,.29)
def fb(bus):
    src=bus.copy()
    for k,s in [(6720,.16),(13031,.087),(20291,.044)]:
        bus[:,0]+=np.roll(src[:,1],k)*s;bus[:,1]+=np.roll(src[:,0],k)*s
    return bus
def arrange(kind):
    bars=16 if kind in ['explore','danger','boss'] else 8 if kind=='menu' else 4
    beat=BEAT if kind in ['explore','danger','boss'] else .66 if kind=='menu' else .54
    loop=kind not in ['victory','loss']
    bus=np.zeros((round(SR*bars*4*beat),2))
    for bar in range(bars):
        i=bar%8
        root,ch=PROGRESSION[i]
        t=bar*beat*4
        if kind=='loss':root,ch=[(40,[52,55,59,62]),(41,[53,57,60,64]),(45,[52,55,60,64]),(45,[52,57,60,64])][i]
        if kind=='victory':root,ch=[(41,[53,57,60,64]),(43,[55,59,62,69]),(48,[52,55,60,64]),(48,[55,60,64,72])][i]
        if kind!='danger':
            for k,n in enumerate(ch):
                ms=beat*6.3 if loop else beat*4.7
                add(bus,pad(n+(0 if kind!='boss' else -12),ms),t-.13*beat if loop else t,.056 if kind!='boss' else .038,[-.56,.34,-.25,.58][k],loop)
            if kind=='boss':
                for k,n in enumerate([root-12,root,root-12,root+7,root-11,root-12]):
                    add(bus,bass(n,beat*.57,True),t+beat*[0,.75,1.65,2.0,2.75,3.45][k],.175,.03)
            else:
                for k,n in enumerate([root-12,root-12,root-5]):
                    add(bus,bass(n,beat*(1.25 if kind=='explore' else 2.8)),t+beat*[0,1.75,3.0][k],.14 if kind=='explore' else .075,0,loop)
        if kind in ['explore','menu','victory','loss']:
            motif= MOTIF[i] if loop else ([72+i*2,76+i,79+i,81] if kind=='victory' else [76-i*2,72-i,69-i,0])
            for k,n in enumerate(motif):
                if n and (kind!='explore' or bar%4!=3 or k==0):
                    add(bus,keys(n-(12 if kind=='loss' else 0),beat*2.04),t+beat*[0,.75,1.49,2.72][k],.087,[-.39,.32,-.24,.41][k],loop)
        if kind in ['danger','boss','explore']:
            hard=kind!='explore'
            kseq=[0,1.47,2.55,3.52] if bar%4==3 else [0,2.51]+([.76] if bar%4==2 else [])
            for q in kseq:add(bus,KIT['kick'],t+q*beat,.22 if hard else .06,0)
            for q in [1,3]+([3.73] if bar%4==3 else []):add(bus,KIT['snare'],t+q*beat,.24 if hard else .054,0)
            for k in range(8):
                add(bus,KIT['hat'],t+(k*.5+.06*(k%2))*beat,(.084 if hard else .032)*[.63,.83,1,.55][k%4],[-.4,.35,.43,-.29][k%4])
            if hard:
                if bar%4==0:add(bus,KIT['wash'],t,.12,.31)
                for q,shift in [(0,0),(.71,12),(1.65,0),(2.35,7),(3.22,0)]:
                    add(bus,bass(root-12+shift,beat*.70,True),t+q*beat,.102 if kind=='danger' else .081)
            if kind=='boss':
                for q,m in [(1.48,0),(3.02,1)]:
                    add(bus,keys(ch[2]+m,beat*1.35),t+q*beat,.084,.42 if m else -.39)
    fb(bus)
    if not loop:
        tail=min(len(bus),round(SR*.75));bus[-tail:]*=np.linspace(1,0,tail)[:,None];bus[:450]*=np.linspace(0,1,450)[:,None]
    return bus
def effect(k):
    t=tf({'smg':.21,'rifle':.30,'shotgun':.43,'rail':.76,'splash':.53,'waterhit':.19,'step':.15,'stepwet':.24,
          'relay':1.26,'pulse':1.0,'warden':1.03,'pop':.31,'reload':.25,'hit':.18,'heal':.48,'shard':.54,'ui':.095,'spit':.39,'dive':.56}[k])
    x=np.zeros_like(t)
    if k in ['smg','rifle','shotgun','rail']:
        i=['smg','rifle','shotgun','rail'].index(k); f=[190,170,130,92][i]
        zap=np.sin(glide(t,f,[61,54,42,32][i],.035+i*.02))*shape(t,.001,.05+i*.032)
        crack=band(t,660,8300)*shape(t,.001,.026+i*.022)
        mech=(wavef(833+i*396,t)+wavef(1299-i*94,t)*.4)*shape(t,.006,.045)
        x=zap*.46+crack*.69+mech*.13
        if i==3:x+=np.sin(glide(t,1400,144,.11)+np.sin(glide(t,331,78,.16))*1.5)*shape(t,.024,.19)*.31
    elif k in ['splash','waterhit','stepwet','dive','spit']:
        x=band(t,650,6100)*shape(t,.002,.12)*.62 + np.sin(glide(t,192,69,.077))*shape(t,.01,.079)*.29
        for i in range(9):
            offset=.016+i*.019;u=np.maximum(0,t-offset)
            x+=np.sin(glide(u,125+i*48,260+i*37,.021))*(t>offset)*np.exp(-u/.027)*np.minimum(1,u*310)*.036
        if k=='dive':x=band(t,85,710)*shape(t,.019,.25)*.74+x*.31
        if k=='spit':x+=np.sin(glide(t,510,93,.085))*shape(t,.016,.12)*.24
    elif k in ['relay','shard','ui','heal','hit']:
        notes={'relay':[55,62,67,71,74,79], 'shard':[69,74,81], 'ui':[76], 'heal':[60,67,72], 'hit':[59,83]}[k]
        for i,n in enumerate(notes):
            off=(.071 if k!='relay' else .109)*i;u=np.maximum(0,t-off)
            f=hz(n)
            x+=(wavef(f,u)+.33*wavef(f*2.001,u))*np.minimum(1,u*220)*(t>=off)*np.exp(-u/(.14 if k!='ui' else .025))*.20
    elif k in ['pulse','warden','pop']:
        x=np.sin(glide(t,146 if k!='warden' else 80,42,.13)+1.15*wavef(32,t))*shape(t,.004,.20)*.55
        x+=band(t,190,3200)*shape(t,.01,.25)*.44
        if k=='warden':x+=np.sin(glide(t,401,136,.20)+wavef(92,t)*1.72)*shape(t,.03,.32)*.22
    elif k in ['reload','step']:
        x=band(t,440 if k=='reload' else 130,5300)*shape(t,.001,.046)*.67
        x+=wavef(117 if k=='step' else 712,t)*shape(t,.003,.055)*.28
    out=stereo(x);n=min(len(x)-1,round(SR*.049))
    if n>0:out[n:,1]+=.13*x[:-n]
    tail=min(len(t),round(.017*SR));out[-tail:]*=np.linspace(1,0,tail)[:,None]
    return out
def ambience(k):
    t=tf(8);n=R.uniform(-1,1,len(t))
    x=band(t,65,720)*.13 + (wavef(55 if k=='pump' else 43.625,t)+wavef(109,t)*.45)*.023
    L=len(t); win=np.sin(np.pi*np.arange(L)/L)**.74
    x*=win
    out=stereo(x)
    for i in range(13):
        d=tf(.61);snd=np.sin(glide(d,230+i*21,490+i*32,.035))*shape(d,.008,.10)*.37+band(d,300,2800)*shape(d,.021,.15)*.25
        add(out,snd,(i*.619+i*i*.009)%8,.11 if k=='pump' else .095,[-.66,.32,.51,-.29][i%4])
    return fb(out)
manifest={}
def write(name,array,gain,loop):
    peak=np.max(np.abs(array))
    data=np.int16(np.tanh(array*gain)*32765)
    path=(A.wav or A.out)/(name+'.wav')
    with wave.open(str(path),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes(data.astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-i',str(path),'-c:a','libvorbis','-q:a','5','-map_metadata','-1',str(A.out/(name+'.ogg'))],check=True)
    if not A.wav:path.unlink()
    manifest[name]={'frames':len(array),'sampleRate':SR,'duration':round(len(array)/SR,6),'loop':loop,'peakBeforeLimiter':round(float(peak*gain),5)}
for k in ['menu','explore','danger','boss','victory','loss']:write(k,arrange(k),{'menu':1.69,'explore':1.60,'danger':1.36,'boss':1.51,'victory':1.72,'loss':1.47}[k],k not in ['victory','loss'])
for k in ['smg','rifle','shotgun','rail','splash','waterhit','step','stepwet','relay','pulse','warden','pop','reload','hit','heal','shard','ui','spit','dive']:write(k,effect(k),.95,False)
for k in ['pump','hall']:write(k,ambience(k),2.1,True)
(A.out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
