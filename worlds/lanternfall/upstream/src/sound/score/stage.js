// Synthesised chamber. All envelopes and tails add into circular buses, including
// the decay across the edit. The instruments play at 24 kHz with the last
// partial below 9 kHz. Upsampling happens once, after the room response.
const TAU = 2 * Math.PI;
const W = 2048;
const sin = Float64Array.from({length:W+1}, (_,i)=>Math.sin(TAU*i/W));
const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
function ease(x) { x = clamp(x); return x*x*(3-2*x); }
const hz = pitch => 440 * 2 ** ((pitch-69)/12);
function read(table, p) {
  const i = p|0;
  return table[i] + (table[i+1]-table[i])*(p-i);
}
function prng(seed) {
  return () => {
    seed ^= seed<<13; seed ^= seed>>>17; seed ^= seed<<5;
    return (seed>>>0) * (1/4294967296);
  };
}

// Harmonic colours are a function of absolute frequency as well as harmonic
// number. A long horn opens into its bell, a choir opens from oo to ah.
function spectrum(kind, note, open, variant) {
  const f = hz(note), wave = new Float32Array(W + 1);
  const random = prng((kind.charCodeAt(0) * 797 + variant * 101 + 93481) | 0);
  const color = 0.964 + variant*0.036;
  const power = (x, centre, width) => Math.exp(-0.5*((x-centre*color)/width)**2);
  let energy = 0;
  for(let h=1; h*f < 8800; h++){
    const x = h*f;
    let amplitude;
    if (kind === 'horn') {
      const bell = .61 + .92*power(x, 480, 250) + .48*power(x, 920, 320)
              + .34*power(x, 1380, 320);
      amplitude = bell * (h===1 ? .87 : 1) / h**(open ? .53 : .9)
                  / (1+(x/(open ? 2090 : 990))**3);
    } else if (kind === 'choir') {
      const vowel = open
        ? .47*power(x,390,165) + 2.5*power(x,781,120) + 1.9*power(x,1190,150)
            + .37*power(x, 2670, 200)
        : .7*power(x,320,135) + 1.28*power(x,525,111) + 1.31*power(x,890,146)
            + .29*power(x, 2360, 180);
      amplitude = (.23+vowel) / h**1.12;
    } else if (kind === 'bass') {
      amplitude = (open ? [0,1,.64,.42,.27,.14,.14,.06,.052,.043,.026,.024,.011,.012,.01,.009,.005]
                        : [0,1,.44,.17,.082,.03,.016,.012,.01,.006,.004])[h] || 0;
    } else {
      // Broad main air and wood resonances and a much gentler bridge hill.
      const wood = .49 + .45*power(x, 245, 101) + .61*power(x,448,101)
            + .35*power(x,683,145) + .21*power(x,1260,340)
            + .18*power(x,2150,410) + .15*power(x, 5460,950);
      const bow = .38 + .62 * Math.abs(Math.sin(Math.PI * h * (.168 + .011*variant)));
      amplitude = (h===1 ? .67 : 1) * wood * bow * (.75+.52*random())
              / h**(open ? .65 : 1.03) / (1+(x/(open ? 5000 : 2260))**2);
    }
    const silk = kind==='string' ? 1 + .76*power(x,6420,1330) : 1;
    amplitude *= silk * (1 - .27*power(x,3200,1250)) * ease((8800-x)/1750);
    if (amplitude < .0001) continue;
    const phase = Math.round(random()*(kind==='horn' ? W*.19 : W));
    for(let i=0;i<W;i++) wave[i] += sin[(i*h+phase) & (W-1)] * amplitude;
    energy += .5*amplitude*amplitude;
  }
  for(let i=0;i<W;i++) wave[i] /= Math.sqrt(energy);
  wave[W] = wave[0];
  return wave;
}

const desks = {
  // Number of players, stereo span, intonation spread (cents), vibrato,
  // attack and release, room send, strength of bow/breath, initial pitch bend.
  string: [5,.68,9,15,.13,.21,.42,.085,15],
  choir:  [5,.78,10,12,.31,.38,.61,.064,13],
  horn:   [3,.47,6.5,5,.082,.135,.40,.043,24],
  bow:    [3,.57,8,8,.033,.12,.35,.18,10],
  bass:   [1,0,0,0,.021,.085,.09,0,0]
};

export function orchestra(duration, sampleRate) {
  const sr = sampleRate === 48000 ? 24000 : sampleRate;
  const length = Math.round(duration * sr);
  const tape = () => new Float32Array(length);
  const left=tape(), right=tape(), wetL=tape(), wetR=tape();
  const waves = new Map();
  const random = prng(0x1b033ef);
  const rand = () => 2*random()-1;
  function getWaves(kind, note, variant) {
    const type = kind==='bow' ? 'string' : kind;
    const id = [type,note,variant].join('-');
    if (!waves.has(id)) waves.set(id,[spectrum(type,note,false,variant),spectrum(type,note,true,variant)]);
    return waves.get(id);
  }
  function play(kind, time, note, seconds, gain, pan=0, bright=.6, swell=0) {
    if(gain <= 0 || seconds <= 0) return;
    const [players,span,spread,vib,attack,release,send,noise,bend]=desks[kind];
    const bowed=kind==='bow', bass=kind==='bass', breath=kind==='choir';
    const f=hz(note), lag=breath ? .032 : (bowed ? .009 : .017);
    const q = gain / Math.sqrt(players);
    const LP=1-Math.exp(-TAU*(breath ? 1580 : 3180)/sr);
    const HP=1-Math.exp(-TAU*(breath ? 640 : 1140)/sr);
    const short = bass || bowed;
    for(let j=0; j<players; j++) {
      const [a,b]=getWaves(kind,note,j%3);
      const side = players===1 ? 0 : 2*j/(players-1)-1;
      const pitch = spread * (.73*side+.42*rand());
      const freq = f*W/sr*2**(pitch/1200);
      const g=q*(bass ? 1 : 1+.125*rand());
      const p=clamp(.5+.5*(pan*1.38+span*side)), l=Math.sqrt(2*(1-p)), r=Math.sqrt(2*p);
      const delay=bass ? 0 : lag*rand();
      const offset=Math.round((time+delay)*sr);
      // The conductor releases the choir together to picture.
      const sustain = breath ? Math.round((time+seconds)*sr)-offset : (seconds-delay*.44)*sr;
      const rel=release*(.87+.24*random())*sr;
      const att = Math.min(sustain*.46, attack*(.78+.48*random())*sr);
      const count=Math.ceil(sustain+rel);
      const w=(4.6+1.3*random())*W/sr;
      const v=(.54+.76*random())*W/sr;
      const depth=vib*(.83+.32*random());
      const drop=bend*(.64+.68*random());
      const noiseSeed = prng((random()*0xffffffff)|0 || 51);
      const express=bright+(bass ? 0 : rand()*.088);
      let phase=bass ? 0 : random()*W, vibPhase=random()*W, arp=random()*W;
      let air=0, rumble=0, jitter=0;
      let i=((offset%length)+length)%length;
      // Independent players share phrasing but drift within the phrase.
      for(let s=0;s<count;s++){
        const x = Math.min(1,s/sustain);
        const rising=ease(s/att), falling=1-ease((s-sustain)/rel);
        const t=read(sin,vibPhase), u=read(sin,arp);
        const arc=swell*(x*x*(3-2*x)-.5);
        const push=bowed ? 1-.74*x : bass ? 1-.44*x : .93+.07*(4*x*(1-x));
        const shimmer=short ? 1 : 1+.047*u+.035*t;
        const bow = short ? 1-x : 1-rising;
        const airlift = (1-rising)**2;
        const ooToAh = breath ? .81*ease(x/.48)*ease((1.06-x)/.41)-.48 : 0;
        const mix=clamp(express + .11*u + .09*t + .42*arc - .28*airlift - (short ? .49*x : .12)*x + ooToAh);
        const a0=read(a,phase);
        const raw=a0+(read(b,phase)-a0)*mix;
        const n=noiseSeed()*2-1;
        air += LP*(n-air);
        rumble += HP*(air-rumble);
        jitter+=.007*(n-jitter);
        const body = raw + (air-rumble)*noise*(.82+1.6*bow);
        const sig = g*rising*falling*push*(1+arc)*shimmer*body;
        left[i]+=l*sig; right[i]+=r*sig;
        wetL[i]+=l*sig*send; wetR[i]+=r*sig*send;
        const error = depth*(t*ease(s/(sr*.19))+.28*u+.51*jitter)-drop*airlift;
        phase += freq*(1+.000577623*error);
        if(phase>=W) phase-=W;
        vibPhase+=w*(1+.027*u); if(vibPhase>=W) vibPhase-=W;
        arp+=v; if(arp>=W) arp-=W;
        if(++i===length)i=0;
      }
    }
  }
  // Circular destination for one-shots, with stereo seating and post-fader send.
  function put(start, signal, gain, pan, send) {
    const l=gain*Math.sqrt(1-pan), r=gain*Math.sqrt(1+pan);
    let i=((Math.round(start*sr)%length)+length)%length;
    for(let j=0;j<signal.length;j++) {
      const s=signal[j];
      left[i]+=l*s; right[i]+=r*s;
      wetL[i]+=l*s*send; wetR[i]+=r*s*send;
      if(++i===length)i=0;
    }
  }
  // Coupled, slightly detuned modes. Slowly relaxing head tension and
  // a short noise component give a soft mallet transient above the sub.
  function drum(time, f, gain, pan=0) {
    if(gain<=0)return;
    const deep=f<70, mid=f<108;
    const ring=deep ? 1.68 : mid ? 1.08 : .72;
    const signal=new Float32Array(Math.ceil(sr*ring));
    const modeRatios=[1,1.51,1.685,2.09,2.34,2.89,3.05,4.39,5.22,6.36,7.08,9.21,12.47];
    const amplitudes=[1,.19,.2,.42,.155,.12,.17,.125,.086,.071,.064,.055,.026];
    const k=1/(sr*.044), tension=.34+.11*random();
    for(let h=0;h<modeRatios.length;h++){
      let phase=random()*W;
      const am=amplitudes[h]*(.87+.26*random());
      const inc=f*modeRatios[h]*W/sr*(1+.013*rand());
      const damp=Math.exp(-(5.3+h*1.16)/signal.length);
      let amp=am, pitch=tension;
      const strikeDecay=1-k;
      for(let s=0;s<signal.length && amp>.00018;s++) {
        signal[s]+=read(sin,phase)*amp;
        phase += inc*(1+pitch);
        if(phase>=W) phase-=W;
        pitch *= strikeDecay;
        amp *= damp;
      }
    }
    let x=0,y=0,z=0;
    const lo=1-Math.exp(-TAU*(deep ? 640 : 1390)/sr);
    const hi=1-Math.exp(-TAU*140/sr);
    const fade=Math.exp(-41/sr);
    let body=1;
    for(let i=0;i<signal.length;i++){
      x+=lo*(rand()-x); y+=lo*(x-y); z+=hi*(y-z);
      const raw = signal[i]+(y-z)*body*(mid ? 3.35 : 4.48);
      signal[i] = Math.tanh(raw*.89)*ease(i/(sr*(deep ? .012 : .006))) * ease((signal.length-i)/(sr*.086));
      body*=fade;
    }
    put(time,signal,gain,pan,deep ? .25 : .42);
  }
  // Inharmonic struck bronze and harp arpeggios.
  function glint(time,note,gain,pan,tail=1.55) {
    const f=hz(note);
    const sig=new Float32Array(Math.ceil(sr*tail));
    for(const [ratio,amp,loss] of [[1,1,6],[1.004,.49,5],[2.002,.43,7],[3.005,.26,10],
                [4.009,.069,18],[5.44,.083,15],[6.498,.037,18],[8.37,.052,25]]) {
      const step=ratio*f*W/sr;
      if(step>W*.36) continue;
      let phase=random()*W, a=amp;
      const fade=Math.exp(-loss/sig.length);
      for(let i=0;i<sig.length;i++){
        sig[i]+=read(sin,phase)*a;
        phase+=step; if(phase>=W)phase-=W;
        a*=fade;
      }
    }
    for(let i=0;i<sig.length;i++)sig[i]*=ease(i/(sr*.008))*ease((sig.length-i)/(sr*.085));
    put(time,sig,gain,pan,.62);
  }
  // A bowed cymbal and a brushed snare-bed texture. Keep out of the
  // speech band, with a silk-like air component above the melody.
  function wash(time, rise, decay, gain, low=false) {
    for(const side of [-1,1]) {
      const sig=new Float32Array(Math.ceil(sr*(rise+decay)));
      const a=1-Math.exp(-TAU*(low ? 210 : 730)/sr);
      const b=1-Math.exp(-TAU*(low ? 1060 : 2300)/sr);
      const c=1-Math.exp(-TAU*6200/sr);
      let u=0,v=0,w=0,air=0,prev=0;
      for(let i=0;i<sig.length;i++){
        const n=rand();
        u+=a*(n-u);v+=b*(n-v);w+=b*(v-w);air+=c*(n-air);
        const silk=low ? 0 : .56*(n-air);
        const t=i/sr, x=Math.max(0,(t-rise)/decay);
        const swell=ease(t/rise);
        sig[i]=(w-u+.56*(v-w)+silk+prev)*swell*Math.exp(-5*x)*(1-x)*(low ? 1 : .57);
        prev=silk*.58;
      }
      // Split modes in the hammered plate beat against one another.
      // Excite the edge above 5 kHz and leave space for the strings.
      if(!low) {
        const metal=prng((Math.round(1000*time)+53*side+4713)|0);
        const strong=gain>=.1;
        for(let m=0;m<(strong ? 57 : 22);m++){
          const f=m<8 ? 705+890*metal() : m<12 ? 1700+780*metal() : 4870+3900*metal();
          const strength=(m<8 ? .036 : m<12 ? .017 : .024)*(strong ? 1 : 1.26);
          const span=(.28+.74*metal())*decay;
          let phase=W*metal(), speed=W*(f/sr), beat=W*metal(), drift=W*(2+9*metal())/sr;
          for(let j=0;j<sig.length;j++){
            const t=j/sr-rise;
            if(t>=span)break;
            const env=t<0 ? ease(1+t/rise)**2 : (1-t/span)**3;
            sig[j]+=strength*read(sin,phase)*env*(.78+.22*read(sin,beat));
            phase+=speed; if(phase>=W) phase-=W;
            beat+=drift; if(beat>=W) beat-=W;
          }
        }
      }
      put(time-rise,sig,gain,side*.63,.52);
    }
  }

  function finish(gain) {
    hall(wetL,wetR,left,right,sr);
    // Gently widen upper reflections while leaving the bass centered.
    let low=0;
    const split = 1-Math.exp(-TAU*186/sr);
    for(let j=-Math.min(length,Math.ceil(sr*.03));j<length;j++){
      const i=j<0 ? j+length : j;
      const side=.5*(left[i]-right[i]);
      low+=split*(side-low);
      if(j>=0){
        const spread=.33*(side-low)-.14*low;
        left[i]+=spread; right[i]-=spread;
      }
    }
    return {left:output(left,sr,sampleRate,gain),right:output(right,sr,sampleRate,gain)};
  }
  return {play,drum,wash,glint,finish};
}

// Early reflections from opposite walls, then an eight-path feedback delay
// network with frequency-dependent decay. Start 4 s back into the previous
// lap, so the room at frame zero includes the pickup at the end of the cue.
function hall(inL,inR,outL,outR,sr) {
  const length = inL.length;
  const scale = x => Math.round(x * sr / 24000);
  const delay = Int32Array.from([953,1103,1289,1447,1609,1877,2017,2183],scale);
  const ring = Array.from(delay,n=>new Float32Array(n));
  const gains = Float64Array.from(delay,n=>Math.exp(-6.90776*n/(sr*2.26)));
  const cursors = new Int32Array(8);
  const y = new Float64Array(8), z=new Float64Array(8);
  const early = [421,587,733,907].map(scale);
  const alpha = 1-Math.exp(-TAU*3950/sr);
  const fold = n => n<0 ? n+length : n;
  for(let n=-Math.min(length,4*sr);n<length;n++){
    const i=fold(n);
    for(let p=0;p<8;p++) {
      const value=ring[p][cursors[p]];
      z[p]+=alpha*(value-z[p]);
      y[p]=z[p]*gains[p];
    }
    if(n>=0) {
      outL[i]+=.25*inR[fold(i-early[0])]+.19*inL[fold(i-early[2])]-.13*inR[fold(i-early[3])]
        +.43*(y[0]+y[1]-y[3]+y[6]);
      outR[i]+=.24*inL[fold(i-early[1])]+.17*inR[fold(i-early[3])]-.14*inL[fold(i-early[2])]
        +.43*(y[2]-y[4]+y[5]+y[7]);
    }
    for(let stride=1;stride<=4;stride*=2) {
      for(let base=0;base<8;base+=2*stride) for(let p=base;p<base+stride;p++) {
        const a=y[p],b=y[p+stride];
        y[p]=a+b; y[p+stride]=a-b;
      }
    }
    const l=inL[i]*.5,r=inR[i]*.5;
    for(let p=0;p<8;p++) {
      const feed=(p&1) ? r : l;
      ring[p][cursors[p]]=y[p]*Math.SQRT1_2*.5+((p===2 || p===7) ? -feed : feed);
      if(++cursors[p]===delay[p])cursors[p]=0;
    }
  }
}

function output(signal,sr,target,gain) {
  const n=signal.length;
  if(target===sr) {
    for(let i=0;i<n;i++)signal[i]*=gain;
    return signal;
  }
  // Half-band interpolation with a 32-point Blackman-windowed sinc.
  const result=new Float32Array(n*2);
  const kernel=Float64Array.from({length:16},(_,k)=>{
    const t=Math.PI*(k+.5);
    return Math.sin(t)/t*(.42+.5*Math.cos(t/16)+.08*Math.cos(t/8));
  });
  const norm=1/(2*kernel.reduce((a,b)=>a+b,0));
  for(let i=0;i<n;i++) {
    result[2*i]=gain*signal[i];
    let dot=0;
    for(let j=0;j<16;j++){
      const a=i-j,b=i+j+1;
      dot+=(signal[a<0 ? a+n : a]+signal[b>=n ? b-n : b])*kernel[j];
    }
    result[2*i+1]=gain*norm*dot;
  }
  return result;
}
