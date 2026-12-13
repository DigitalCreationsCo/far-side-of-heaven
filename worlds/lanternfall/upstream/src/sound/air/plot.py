"""CPU-only diagnostic for the 12 to 24 second region, fed by check.mjs."""
import json
import sys
import numpy as np
from scipy import signal
import matplotlib.pyplot as plt
from matplotlib.ticker import ScalarFormatter

events = json.loads(sys.argv[1])
fs = 48000
x = np.frombuffer(sys.stdin.buffer.read(), dtype='<f4').reshape((-1, 2))
active = x[4800:round(10.88*fs)]
rms = np.sqrt(np.mean(active**2, axis=0, dtype=float))
peak = abs(x).max()
corr = np.corrcoef(active.T)[0,1]
print(f'12.1 to 22.88 s, L/R RMS = {rms}, absolute peak = {peak:.5f}, r = {corr:.3f}')
def db(power):
    return 10 * np.log10(np.maximum(power, 1e-14))

freq, p = signal.welch(active.T, fs, nperseg=8192)
for lo, hi in [(0,32), (32,125), (125,500), (500,1000), (1000,2000), (2000,5000), (5000,24000)]:
    band = p[:, (freq>=lo) & (freq<hi)].sum()
    print(f'{lo} to {hi} Hz, {db(band/p.sum()):.2f} dB relative to broadband')
# Multiresolution view. At high frequencies use a shorter analysis window
# to resolve drop impacts. Long windows at bass frequencies reveal resonance.
def spec(window):
    energy = []
    for ch in x.T:
        f, t, mag = signal.spectrogram(ch, fs, 'hann', window, window-240, detrend=False)
        energy.append(mag[f<=6100])
    return f[f<=6100], t+12, np.mean(energy, axis=0)

ink, slate, line = '#f1f6fa', '#adbecf', '#34414f'
left, right = '#7cd9fc', '#ffb07d'
plt.rcParams.update({'figure.facecolor':'#111922', 'axes.facecolor':'#10141a',
                    'text.color':ink, 'xtick.color':slate, 'ytick.color':slate,
                    'axes.edgecolor':line, 'axes.labelcolor':slate, 'font.size':10})
fig = plt.figure(figsize=(16, 8.5), dpi=125)
grid = fig.add_gridspec(3, 1, height_ratios=[1.18,2.8,1.22],
                        left=.058, right=.977, bottom=.086, top=.863, hspace=.16)
levels, spectrum, detail = [fig.add_subplot(grid[j]) for j in range(3)]
fig.text(.059, .943, 'LANTERNFALL    /    Exterior air', fontsize=20, fontweight='bold')
fig.text(.059, .907, '48 kHz stereo    /    60 fps cues    /    Unmastered stem    /    Spectrogram in dBFS per Hz', color=slate)
fig.text(.977,.944, f'Active RMS   {rms[0]:.3f} L    {rms[1]:.3f} R      |      Peak   {20*np.log10(peak):.1f} dBFS      |      Correlation   {corr:.2f}', ha='right')
fig.text(.977,.907,'Left', ha='right',color=left)
fig.text(.93,.907,'Right', ha='right',color=right)
frames = x.reshape(-1, 800, 2)
times = (np.arange(len(frames))+.5)/60+12
levels.plot(times, db((frames**2).mean(axis=1))[:,0], linewidth=1.15, color=left)
levels.plot(times, db((frames**2).mean(axis=1))[:,1], linewidth=1.05, color=right, alpha=.9)
levels.set(ylabel='Frame RMS (dBFS)', ylim=(-63,-1), yticks=[-60,-45,-30,-15])
levels.grid(axis='y',color=line, alpha=.67)
levels.tick_params(axis='x', labelbottom=False)
for w, lo, hi in [(4096,24,550), (960,550,6100)]:
    f, t, p = spec(w)
    use = (f>=lo) & (f<hi)
    spectrum.imshow(db(p[use]), origin='lower', aspect='auto', interpolation='bilinear', cmap='magma',
                    vmin=-96, vmax=-43, extent=(t[0],t[-1],lo,hi))
spectrum.set_yscale('log')
spectrum.set(ylim=(24,6000),ylabel='Frequency (Hz)',yticks=[32,63,125,250,500,1000,2000,4000])
spectrum.yaxis.set_major_formatter(ScalarFormatter())
for ax in [levels, spectrum]:
    ax.set(xlim=(12,24), xticks=range(12,25))
    for i, event in enumerate(events):
        t = event['t']
        ax.axvline(t,color=ink,ls=':',lw=.78,alpha=.68)
        if ax is levels:
            tag = event['type'].capitalize()
            pos = -57 if i in (2,5,7,10,12) else -47
            if i==0: pos=-10
            if i==1: pos=-10
            ax.text(t+.02,pos,tag,fontsize=9.6,color=ink)
hit = next(e['t'] for e in events if e['type']=='fireball')
time = 12+np.arange(len(x))/fs
for j, colour in [(1,right),(0,left)]:
    detail.plot(time,x[:,j],color=colour,alpha=.85,linewidth=.57)
detail.axvline(hit,color=ink,ls=':',lw=1.3)
detail.set(xlim=(hit-.1,hit+.5),ylabel='Amplitude',xlabel='Film time (s)',ylim=(-.68,.68))
detail.text(hit-.092,.42,'Fireball',fontsize=10.5)
detail.grid(axis='y',color=line,alpha=.6)
fig.savefig('air-spectrogram.png')
