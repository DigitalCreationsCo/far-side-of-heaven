"""Frame, mono, spectrum and loop measurements for the mix and its AAC proof."""
from pathlib import Path
from collections import Counter
import json
import subprocess
import hashlib
import numpy as np
from scipy import signal
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt

dest = Path(__file__).parent / 'report'
load = lambda name: json.loads((dest / name).read_text(encoding='utf8'))
session = load('session.json')
proof = load('summary.json')
frames = load('frames.json')
cues = session['cues']
sr, fps, duration = 48000, 60, 48
frame = sr // fps
at = lambda name: next(c['t'] for c in cues if c['type'] == name)
amp_db = lambda value: 20 * np.log10(np.maximum(1e-12, value))
rms = lambda x: np.sqrt(np.mean(x * x))
round4 = lambda x: round(float(x), 4)

def read(name, sha):
    payload = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i',
        str(dest / name), '-map', '0:a:0', '-f', 'f32le', '-c:a', 'pcm_f32le', '-'])
    assert hashlib.sha256(payload).hexdigest() == sha
    samples = np.frombuffer(payload, dtype='<f4').reshape(-1, 2).astype(np.float64)
    assert samples.shape == (sr * duration, 2) and np.all(np.isfinite(samples))
    return samples

def seam(x):
    region = np.concatenate((x[-2400:], x[:2400]))
    steps = np.abs(np.diff(region, axis=0))
    slope = steps[len(region)//2 - 1]
    return dict(delta=[round4(v) for v in slope],
                stepVsLocalRMS=[round4(v) for v in slope / np.sqrt(np.mean(steps**2, axis=0))],
                percentile100ms=[round4(v) for v in 100*(steps <= slope).mean(axis=0)])

def spectrum(x):
    f, p = signal.welch(x, sr, nperseg=8192, axis=0)
    p = p.mean(axis=1)
    bands = [0, 25, 80, 200, 500, 1000, 2000, 5000, 9000, sr/2]
    return {f'{lo:g}-{hi:g} Hz': round4(100 * p[(f>=lo) & (f<hi)].sum()/p.sum())
            for lo, hi in zip(bands, bands[1:])}

def mono_test(x):
    mono = x.mean(axis=1)
    filt = signal.butter(2, [220, 8300], btype='band', fs=sr, output='sos')
    filtered = signal.sosfilt(filt, np.vstack((x[-sr:], x)), axis=0)[sr:]
    return dict(monoChangeDB=round4(amp_db(rms(mono) / rms(x))),
                phoneBandMonoChangeDB=round4(amp_db(rms(filtered.mean(axis=1)) / rms(filtered))),
                channelCorrelation=round4(np.corrcoef(x.T)[0, 1]))

x = read('lanternfall.wav', session['pcmSHA256'])
y = read('lanternfall.m4a', proof['pcmSHA256'])
assert all(abs(round(c['t']*fps) / fps - c['t']) < 1e-7 for c in cues)
assert all(len(v) == fps * duration for v in frames.values())
assert proof['pass'] and abs(proof['integratedLUFS'] + 14) <= .1 and proof['truePeakDBTP'] <= -1
t, m, s = np.genfromtxt(dest/'loudness.csv', delimiter=',', skip_header=1, usecols=(0,1,2)).T
low = np.where((t > at('breath')) & (t < at('battle')), m, np.inf).argmin()
high = np.nanargmax(m)
features = dict(minimumDuringHoldLUFS=m[low], holdWindowEnd=t[low],
                globalMomentaryMaxLUFS=m[high], peakWindowEnd=t[high],
                reveal400msLUFS=m[np.argmin(abs(t-at('battle')-.4))])
audit = dict(cues=dict(Counter(c['source'] for c in cues)), samplesPerFrame=frame,
             measuredAAC=features, pcmJoin=seam(x), aacJoin=seam(y), stereo=mono_test(y),
             aacPowerPercent=spectrum(y), cueHash=session['cueHash'])
print(json.dumps(audit, indent=2))
(dest/'audit.json').write_text(json.dumps(audit, indent=2)+'\n', encoding='utf8')

bg, axes, text, tick, grid = '#0b121e', '#0f1928', '#f2f6fa', '#a9bace', '#2a3748'
colors = dict(score='#67e1da', hull='#ffc778', air='#9daeff', fold='#ff96bd')
names = dict(score='Orchestra', hull='Cockpit', air='Atmosphere', fold='Fold')
plt.rcParams.update({'figure.facecolor':bg, 'axes.facecolor':axes, 'text.color':text,
    'axes.labelcolor':tick, 'xtick.color':tick, 'ytick.color':tick, 'axes.edgecolor':grid,
    'axes.titleweight':'bold', 'font.size':12, 'axes.titlesize':15, 'axes.titlepad':14})
fig = plt.figure(figsize=(17.76, 9.7), dpi=100)
gs = fig.add_gridspec(2,3,height_ratios=[1.18,1], left=.062, right=.969, top=.80, bottom=.13,
                      wspace=.20,hspace=.40)
fig.text(.062,.938,'L A N T E R N F A L L    /    A U D I O', color=colors['score'], weight='bold')
fig.text(.06,.87,'Pilot’s perspective', fontsize=28, weight='bold')
fig.text(.969,.938,f'{len(cues)} marks    /    {frame} samples per frame    /    48 kHz stereo',ha='right',color=tick)
fig.text(.969,.872,'Mono level change   %+.2f dB' % audit['stereo']['monoChangeDB'], fontsize=17, ha='right')
def style(ax):
    ax.grid(axis='y',color=grid, linewidth=.65)
    ax.tick_params(length=0, pad=8)
    ax.set_axisbelow(True)
def stems(ax, start, end, keys, smooth=1):
    times=(np.arange(fps*duration)+.5)/fps
    for key in keys:
        values=np.array(frames[key])
        if smooth>1:
            energy=sum(np.roll(10**(.1*values), i-smooth//2) for i in range(smooth)) / smooth
            values=10*np.log10(energy)
        ax.plot(times,values,lw=1.6,color=colors[key],label=names[key])
    ax.set(xlim=(start,end),ylim=(-55,-7),yticks=[-50,-40,-30,-20,-10])
    style(ax)
main=fig.add_subplot(gs[0,:])
stems(main,0,48,colors,5)
main.set(xticks=range(0,49,2), ylabel='RMS   /   dBFS')
main.legend(loc='upper right', bbox_to_anchor=(1.01,1.19), ncol=4, frameon=False, fontsize=12)
main.set_title('Post-fader levels',loc='left')
for cue in cues:
    if cue['type'] in ('battle','breakup','entry','breath'):
        main.axvline(cue['t'],ls='--',color=tick,lw=.8,alpha=.64)
for j,(a,b,title,labels,tracks) in enumerate([
    (13.8,20.3,'Storm to sea', [('rain','Rain'), ('spray','Spray'), ('fireball','Impact')], ['score','air']),
    (24.4,28.7,'The held breath', [('breath','Lift'),('rcs','RCS'),('battle','Fleet')], ['score','hull'])]):
    ax=fig.add_subplot(gs[1,j])
    stems(ax,a,b,tracks)
    ax.set_title(title,loc='left')
    for key,label in labels:
        ts=[c['t'] for c in cues if c['type']==key and a<=c['t']<b]
        pos=max(ts, key=lambda v:next(c['strength'] for c in cues if c['t']==v))
        ax.axvline(pos, color=tick,lw=.8, ls='--')
        ax.text(pos,-10,label,ha='center',va='center',fontsize=10,backgroundcolor=axes)
ax=fig.add_subplot(gs[1,2])
style(ax)
ax.set_title('Loop boundary',loc='left')
ns=96
for q,label,color,ls in [(x,'PCM',colors['score'],'-'),(y,'AAC',colors['hull'],'--')]:
    seq=np.concatenate((q[-ns:],q[:ns])).mean(axis=1)
    ax.plot(1000*np.arange(-ns,ns)/sr,seq,color=color,label=label,lw=1.8,ls=ls)
ax.set(xlim=(-2,2),xticks=range(-2,3))
ax.axvline(0,color=tick,ls=':',lw=1)
ax.legend(loc='upper left',frameon=False,ncol=2,fontsize=10)
fig.text(.062,.047,'Elapsed seconds     /     Overview averaged over five frames. Detail shows individual frames.',color=tick)
fig.text(.968,.047,'Mono amplitude     /     Milliseconds from the join',ha='right',color=tick)
fig.savefig(dest/'perspective.png')
plt.close(fig)
