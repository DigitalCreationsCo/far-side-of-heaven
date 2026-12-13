"""Called by check.mjs. Analyse the actual stereo PCM without touching an audio device."""
import json, sys
import numpy as np
from scipy import signal
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

sr = 48000
cues = json.loads(sys.argv[1])
x = np.frombuffer(sys.stdin.buffer.read(), dtype='<f4').reshape(2, -1).astype(float)
db = lambda p: 10*np.log10(np.maximum(1e-15, p))
f, power = signal.welch(x, sr, nperseg=8192, axis=1)
p = np.mean(power, axis=0)
print('Stereo correlation %.3f' % np.corrcoef(x)[0,1])
for lo, hi in [(0,30), (30,100), (100,250), (250,500), (500,1000), (1000,2000),
               (2000,5000), (5000,24000)]:
    energy = p[(f >= lo) & (f < hi)].sum()
    print('%5d-%5d Hz  %6.2f dBFS   %6.2f dB relative to full band' %
          (lo, hi, db(energy*(f[1]-f[0])), db(energy/p.sum())))
for lo, hi in [(0,5),(5,11),(11,14),(14,20),(20,25.5),(25.5,27),(27,41),(41,48)]:
    a = x[:,int(sr*lo):int(sr*hi)]
    print('%4.1f-%4.1f s  %6.2f dBFS' % (lo, hi, db(np.mean(a*a))))

bg, ink, muted = '#0b1422', '#ebf3f6', '#adbdce'
plt.rcParams.update({'figure.facecolor':bg, 'axes.facecolor':bg, 'axes.edgecolor':'#304156',
                     'axes.labelcolor':muted,'text.color':ink,'xtick.color':muted,
                     'ytick.color':muted,'font.size':10})
fig = plt.figure(figsize=(16,10),dpi=135)
gs = fig.add_gridspec(3,3, height_ratios=[2,1,1], left=.069, right=.969, top=.89,
                     bottom=.074, hspace=.45, wspace=.24)
fig.text(.069,.95,"LANTERNFALL    /    Pilot's hull", weight='bold', fontsize=21)
fig.text(.969,.951,"48 kHz stereo   /   2,304,000 frames   /   Unmastered", ha='right',
         color=muted,fontsize=12)

def spectrum(ax, lo, hi, win, hop, high, title):
    # Amplitude-normalised stereo power per Hann bin. Both channels contribute
    # independently so that highly panned strikes do not disappear in the sum.
    a = x[:, round(lo*sr):round(hi*sr)]
    f,t,s = signal.spectrogram(a,sr,window='hann',nperseg=win,noverlap=win-hop,
                               scaling='spectrum',detrend=False)
    top = np.searchsorted(f,high)
    z = db(s[:,:top].mean(axis=0))
    ax.imshow(z, origin='lower', aspect='auto', interpolation='nearest', cmap='magma',
              vmin=-90, vmax=-27,extent=(lo+t[0]-hop/(2*sr),lo+t[-1]+hop/(2*sr),
                                         0,f[top]))
    ax.set_title(title,loc='left',fontsize=12,pad=9,weight='bold')
    ax.set_ylabel('Hz')
    ax.set_xlabel('Time (s)')
    ax.set_xlim(lo,hi)
    return ax

a = spectrum(fig.add_subplot(gs[0,:]),0,48,4096,1200,3100,
             'Full stem     /     Stereo spectral power per bin, -90 to -27 dBFS')
a.set_xticks(np.arange(0,49,2))
for t, label in [(5,'Fold'),(11,'Fold'),(20,'Pull-up'),(25.85,'Breath'),
                 (30.67,'Recoil'),(34.3,'Release'),(38.2,'Ice / debris'),(41,'Fold')]:
    a.text(t,2820,label,ha='center',fontsize=9)
    a.axvline(t,0,.86,color='white',lw=.6,alpha=.4,ls='--')

b = fig.add_subplot(gs[1,:])
for row,color in [(0,'#72e4d2'),(1,'#faad6d')]:
    rms = db(np.mean(x[row].reshape(-1,800)**2,axis=1))
    b.plot((np.arange(2880)+.5)/60,rms, lw=.75, alpha=.9, color=color,
           label=['Left','Right'][row])
b.set_xlim(0,48); b.set_xticks(np.arange(0,49,2)); b.set_ylim(-68,-11)
b.grid(alpha=.14); b.legend(ncol=2,loc='lower right',frameon=False)
b.set_ylabel('dBFS'); b.set_xlabel('Time (s)')
b.set_title("Frame RMS     /     800 samples per delivery frame",loc='left',
            weight='bold',fontsize=12,pad=9)

for n, (lo,hi,title) in enumerate([(.65,1.3,'Canopy contacts and RCS'),
                                    (30.54,31.38,'Twin recoil and return stroke'),
                                    (33.68,34.65,'Bay doors and release')]):
    a = spectrum(fig.add_subplot(gs[2,n]),lo,hi,1024,72,2600,title)
    a.set_xticks(np.linspace(lo+.036,hi-.036,5).round(2))
    for cue in cues:
        t = cue['t']
        if lo<t<hi:
            a.axvline(t,0,.8,color='white',ls='--',lw=.65,alpha=.67)
            a.text(t,2260,cue['type'],ha='center',fontsize=9)

fig.savefig('hull.png')
