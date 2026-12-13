"""Inspect the score with python spectrogram.py after node inspect.mjs --pcm."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy import signal
import numpy as np
from matplotlib.ticker import FixedLocator

sr=48000
audio=np.fromfile("qa.f32",dtype="<f4").reshape(-1,2)
mono=audio.mean(axis=1)
bands=np.geomspace(32,9600,520)
# Use long windows for bass and short windows for fast transients.
def magnitude(bin_size,rows):
    f,t,s=signal.stft(mono,sr,nperseg=bin_size,noverlap=bin_size-1200)
    y=np.interp(rows,f,np.arange(len(f)))
    idx=y.astype(int)
    w=(y-idx)[:,None]
    return np.abs(s[idx])*(1-w)+np.abs(s[idx+1])*w
M=np.vstack([magnitude(n,bands[(bands>=a)&(bands<b)]) for a,b,n in
    [(0,490,12288),(490,1650,6144),(1650,10000,2400)]])
fig,axes=plt.subplots(3,1,sharex=True,figsize=(18,9.6),dpi=100,
                   gridspec_kw=dict(height_ratios=[6,1.5,1]))
fig.subplots_adjust(left=.055,right=.966,top=.90,bottom=.065,hspace=.12)
fig.set_facecolor('#090d1e')
fig.text(.054,.949,"LANTERNFALL    /    orchestral score",color='#f6f2ec',fontsize=19,fontweight=700)
fig.text(.965,.947,"48 s     •     48 kHz stereo     •     pre-master     •     120 bpm in three",color='#a1b1c3',fontsize=13,ha='right')
for ax in axes:
    ax.set_facecolor('#090d1e')
    ax.tick_params(colors='#acbdd0',labelsize=11,length=0,pad=6)
    for sp in ax.spines.values(): sp.set_visible(False)
    for time,tag in [(0,'Rings'),(5,'Moon'),(11,'Orbit'),(14,'Storm'),(20,'Climb'),(25.83,'Hold'),(27,'Battle'),(37.3,'Split'),(41,'Return')]:
        for color in ['#a0d3e4']:
            ax.axvline(time,color=color,alpha=.37,lw=.8)
        if ax is axes[0]:
            ax.text(time+(.12 if tag!='Hold' else -.12),1.012,tag,transform=ax.get_xaxis_transform(),
                    ha='left' if tag!='Hold' else 'right',color='#e7f2f7',fontsize=11)
axes[0].imshow(20*np.log10(M+1e-8),origin='lower',extent=(0,48,0,520),aspect='auto',
               vmin=-83,vmax=-27,cmap='magma',interpolation='bilinear')
ticks=[36,55,90,150,240,390,620,1000,1500,2200,3300,5000,8000]
axes[0].set_yticks(np.interp(ticks,bands,np.arange(len(bands))),[str(x) for x in ticks])
axes[0].set_ylabel('Frequency (Hz)',color='#acbdd0',labelpad=12)
B=audio.reshape(-1,2400,2)
tx=(np.arange(len(B))+.5)*.05
rms=10*np.log10(np.mean(B**2,axis=(1,2)))
peak=20*np.log10(np.max(abs(B),axis=(1,2)))
axes[1].fill_between(tx,-55,rms,color='#4599a9')
axes[1].plot(tx,peak,color='#ffca84',lw=1)
axes[1].set_yticks([-45,-30,-15,0])
axes[1].set_ylim(-53,4)
axes[1].set_ylabel('dBFS',color='#acbdd0')
B=audio.reshape(-1,4800,2)
tx=(np.arange(len(B))+.5)*.1
cross=np.mean(B[:,:,0]*B[:,:,1],axis=1)/np.sqrt(np.prod(np.mean(B**2,axis=1),axis=1))
axes[2].plot(tx,cross,color='#9ce2e5',lw=1.3)
axes[2].set_yticks([0,.5,1])
axes[2].set_ylabel('L/R',color='#acbdd0')
axes[2].set_ylim(-.15,1.04)
axes[2].set_xticks(np.arange(0,49,2))
axes[2].set_xlim(0,48)
axes[2].set_xlabel("Seconds",color='#acbdd0')
plt.savefig('orchestral-score.png')

