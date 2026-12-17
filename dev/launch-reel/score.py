"""Original 24-second electronic score and environmental-inspired sound design.
No third-party samples, stems, or existing compositions are used.
Usage: python3 dev/launch-reel/score.py /path/to/score.wav
"""
import argparse
import wave
import numpy as np

parser = argparse.ArgumentParser()
parser.add_argument("output")
args = parser.parse_args()
RATE, DURATION = 48000, 24
n = RATE * DURATION
out = np.zeros((n, 2), dtype=np.float64)
rng = np.random.default_rng(271828)
timeline = np.arange(n) / RATE

def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)

def add(start, duration, gen, pan=0, gain=1):
    a, b = max(0, round(start * RATE)), min(n, round((start + duration) * RATE))
    if a >= b:
        return
    t = np.arange(b - a) / RATE + a / RATE - start
    signal = gen(t) * gain
    out[a:b, 0] += signal * np.sqrt((1 - pan) / 2)
    out[a:b, 1] += signal * np.sqrt((1 + pan) / 2)

def pad(midi, duration, phase):
    f = hz(midi)
    def synth(t):
        env = np.minimum(1, t / 1.1) * np.minimum(1, (duration - t) / 1.45)
        drift = .12 * np.sin(2*np.pi*.23*t + phase)
        return np.maximum(env, 0)**.8 * (
            .55*np.sin(2*np.pi*f*t + drift + phase)
            + .22*np.sin(2*np.pi*f*1.002*t + phase)
            + .13*np.sin(2*np.pi*2*f*t + phase*.31)
            + .05*np.sin(2*np.pi*3*f*t))
    return synth

# Four airy harmonic colours, the fullest chord arrives at the sky reveal.
chords = [
    (0, 5.5, [38, 50, 57, 60, 64]),
    (4.0, 10.0, [34, 46, 53, 57, 65]),
    (8.6, 15.8, [41, 53, 57, 60, 67, 69]),
    (14.0, 20.25, [36, 48, 55, 62, 64]),
    (18.7, 24.0, [38, 50, 57, 64, 69, 76]),
]
for start, end, notes in chords:
    for i, midi in enumerate(notes):
        gain = .045 if i == 0 else .032
        if 8 < start < 10 and i > 3:
            gain *= 1.35
        add(start, end-start, pad(midi, end-start, rng.uniform(0, 2*np.pi)),
            pan=(-1)**i * min(.7, .12+i*.12), gain=gain)

def pluck(midi):
    f=hz(midi)
    def synth(t):
        env=(1-np.exp(-t*40))*np.exp(-t*1.9)
        return env*(.77*np.sin(2*np.pi*f*t)+.18*np.exp(-t*3)*np.sin(2*np.pi*2.004*f*t)+.05*np.exp(-t*5)*np.sin(2*np.pi*3.011*f*t))
    return synth

melody=[(.53,69),(1.28,76),(2.84,72),(4.75,74),(5.49,77),(6.24,72),
        (7.74,79),(9.0,76),(10.5,81),(11.25,84),(12.0,88),(12.75,86),
        (13.5,81),(14.5,79),(16.0,76),(17.5,81),(19.0,74),(20.5,81),
        (21.25,86),(22.0,88)]
for i,(at,midi) in enumerate(melody):
    pan=.42*np.sin(i*1.8)
    gain=.064 if 10.5 <= at <= 13.5 else .041
    add(at, 2.5, pluck(midi), pan, gain)
    add(at+.25, 2.4, pluck(midi), -pan, gain*.27)
    add(at+.5, 2.0, pluck(midi), pan, gain*.11)

# A gentle 80 BPM sub pulse. It becomes perceptible after the first cut.
for at in np.arange(3.0, 23.0, .75):
    strength = .024 + .035*np.exp(-((at-12.0)/4.1)**2)
    def pulse(t):
        return (1-np.exp(-t*35))*np.exp(-t*5.7)*np.sin(2*np.pi*(48*t + 2.2*(1-np.exp(-t*12))/12))
    add(at, .75, pulse, 0, strength)

# Wind and leaf textures, synthesized (not presented as location recordings).
def shaped_noise(low, high):
    noise=rng.standard_normal(n)
    f=np.fft.rfftfreq(n,1/RATE)
    weights=np.exp(-(f/high)**2) * f/(f+low)
    x=np.fft.irfft(np.fft.rfft(noise)*weights,n)
    return x/(np.std(x)+1e-8)

for c in range(2):
    wind = shaped_noise(50, 380)
    leaves = shaped_noise(140, 2100)
    jungle = np.exp(-((timeline-6.75)/1.55)**4)
    sky = np.exp(-((timeline-12.1)/2.1)**2)
    out[:,c] += wind*(.0016+.0022*sky) + leaves*jungle*.0018
# Small synthetic footsteps during the ground-level walking shots.
for a,b in [(0,4.5),(4.5,9),(14.5,19),(19,24)]:
    for k,at in enumerate(np.arange(a+.36,b,.66)):
        noise=rng.standard_normal(round(.14*RATE))
        def step(t, noise=noise):
            idx=np.minimum(len(noise)-1,(np.maximum(t,0)*RATE).astype(int))
            return (1-np.exp(-t*90))*np.exp(-t*35)*(.25*noise[idx]+.75*np.sin(2*np.pi*72*t))
        add(at,.14,step,(-1)**k*.15,.009)
fade=np.minimum(1,timeline/.16)*np.minimum(1,(DURATION-timeline)/.7)
out*=fade[:,None]
out*=.87/max(np.max(np.abs(out)),.18)
with wave.open(args.output,"wb") as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(RATE)
    f.writeframes((np.clip(out,-1,1)*32767).astype("<i2").tobytes())
