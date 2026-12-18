import {buffer, clamp, gain, hz, pan, rng, source, tau} from './dsp.js';

const {sin, exp, tanh, abs} = Math;
const sine = phases => sin(tau * phases);
const saw = p => 2 * (p - Math.floor(.5 + p));
const triangle = p => 1 - 2 * abs(saw(p));
const env = (t, attack, decay) => Math.min(1, t / attack) * exp(-decay*t);

// Strike, membrane, wire and room are modelled separately. Every hit is printed
// once, then repitched and humanised by the sequencer.
function drum(ctx, name) {
  const random = rng(73676);
  let a = 0, b = 0, last = 0, last2 = 0;
  const len = ({kick:.6, deep:.8, snare:.48, clap:.39, shaker:.13, hat:.08, open:.37,
    crash:1.8, rim:.13, conga:.36, clave:.17, lift:2.2})[name];
  return buffer(ctx, len, (t,i) => {
    const n = random()*2-1;
    a += .58*(n-a); b += .22*(a-b);
    const high = (n - 2*last + last2)*.35;
    last2 = last; last = n;
    switch (name) {
      case 'kick': case 'deep': {
        const sub = name === 'deep';
        const thump = sine((sub?47:54)*t + 1.04*(1-exp(-93*t)) + 1.38*(1-exp(-21*t)));
        return tanh(1.8*thump*exp(-(sub?6.8:10)*t) + (n*.57+1.2*sine(1280*t))*exp(-470*t)) * env(t,.0005,1.9);
      }
      case 'snare':
        return tanh((sine(183*t+.87*(1-exp(-80*t))) + .44*sine(329*t))*exp(-25*t)
          + (a-b+high*.36)*2.4*exp(-11*t) + (n*.5+sine(950*t))*exp(-130*t))*env(t,.0005,2.8);
      case 'clap': {
        const flutter = t < .035 ? exp(-205*(t%.009)) : .44*exp(-15*(t-.035));
        return tanh(4*(a-b)*flutter + high*exp(-29*t))*env(t,.001,2.1);
      }
      case 'hat': case 'open': case 'crash': case 'shaker': case 'lift': {
        const s = name === 'shaker', l = name === 'lift';
        const metal = saw(5231*t)*saw(3338*t) + saw(4277*t)*saw(6791*t);
        const e = l ? (t/len)**2 : env(t,s?.021:.0006, name==='hat'?75:s?39:name==='open'?14:3.3);
        return ((s||l ? a-b : metal)*.36 + high*.94 + (name==='crash'?a-b:0)) * e * clamp((len-t)*70);
      }
      default: {
        const f = name==='conga'?189:name==='rim'?465:943;
        const p = f*t + .21*(1-exp(-200*t));
        return (sine(p) + .53*sine(1.47*p) + .28*sine(2.61*p) + n*exp(-155*t)) * env(t,.00065,6/len)*.61;
      }
    }
  });
}

const lengths = {choir:4.5, ether:4.5, tide:2.7, grain:2.85, string:2.2, hollow:1.7, sawglass:3.2, pad:4, keys:3.1, lead:2.3, pluck:1.5, bass:2.4, sub:3.2, guitar:1.85, mallet:1.8, bell:2.3, brass:1.2};
function voice(ctx, type, note) {
  const f = hz(note), len = lengths[type], random = rng(429+note);
  let lp = 0, lp2 = 0;
  return buffer(ctx, len, (t,i,ch) => {
    if (i===0) lp=lp2=0;
    const side = ch?1:-1;
    const p = t*f;
    const flutter = p+.006*sine(4.6*t)+.013*sine(.68*t);
    let x;
    switch(type) {
      case 'choir': {
        // First and second vocal formants open from "o" to "ah". Three
        // independently detuned carriers, vibrato and an aspirated onset.
        const u=flutter+.022*sine(4.8*t)*clamp(t*3)+side*.07;
        const h=.51+.4*sine(.36*t);
        x=.5*sine(u)+.23*sine(u*2.006)+.22*sine(u*3.009)+.16*sine(u*4.008)*h;
        x+=.21*sine(.994*u)+.125*sine(5.017*u)*h+.071*sine(8.012*u)+.13*(random()-.5)*exp(-8*t);
        return x*env(t,.22,.43)*clamp(2*(len-t));
      }
      case 'ether': {
        const u=p+side*.0036*p+.018*sine(.88*t);
        return (.59*sine(u+.09*sine(u*2.01)*exp(-1.2*t))+.26*sine(.499*u+.11)+
          .12*sine(3.012*u)*(.56+.44*sine(.72*t))+.12*triangle(p*.998))*
          env(t,.17,.39)*clamp((len-t)*1.6);
      }
      case 'tide': {
        const u=p+.065*sine(t*1.7)+.29*sine(2.002*p)*exp(-2.7*t);
        return (.58*sine(u)+.36*sine(.499*u)+.23*sine(u*3.011)*exp(-3*t))*
          env(t,.023,1.73)*(.82+.18*sine(t*6.7));
      }
      case 'grain': {
        // Seventeen-millisecond pairs of glassy FM partials in a slow swell.
        const u=flutter+side*.00165*p;
        return (.68*sine(u+.087*sine(p*3.077)*exp(-3*t))+.12*sine(4.013*u)+
          .21*sine(u*1.497)*exp(-5*t))*(.72+.22*sine(6*t)+.06*sine(58*t))*env(t,.024,1.4);
      }
      case 'string': {
        const u=p+.04*(1-exp(-58*t))+.0017*sine(5*t);
        const pick=random()-.5;
        return (.64*sine(u)+.31*sine(2.004*u)+.35*triangle(2.99*u)*exp(-3.5*t)+
          .23*sine(4.014*u)*exp(-8*t)+.28*sine(7.02*u)*exp(-8*t)+pick*exp(-111*t))*
          env(t,.002,2.4);
      }
      case 'hollow': {
        const u=p+.18*(1-exp(-30*t));
        return (.73*sine(u)+.25*sine(2.68*u)*exp(-2.8*t)+.3*sine(4.03*u)*exp(-7*t)+
          (random()-.5)*.32*exp(-58*t))*env(t,.003,4.9);
      }
      case 'sawglass': {
        const u=p*(1+.002*side)+.011*sine(5*t);
        return (.47*sine(u)+.27*triangle(2.005*u)+.26*sine(3.019*u)*exp(-.83*t)+
          .12*saw(1.018*u)*exp(-2*t))*env(t,.074,.7);
      }
      case 'pad': {
        const u = flutter + side*(.0043*p + .05*sine(.21*t));
        x = .43*saw(u) + .36*saw(flutter*.993 + side*.21) + .34*triangle(p*.501+side*.15) + .28*saw(p*2.002);
        const a = .091 + .086*(.5+.5*sine(.39*t));
        lp += a*(x-lp); lp2 += a*(lp-lp2);
        return (lp2+.25*sine(flutter)) * env(t,.115,.29) * clamp((len-t)*2);
      }
      case 'keys':
        return (sine(flutter+.19*exp(-5*t)*sine(2.001*p)) + .23*sine(2.006*p)*exp(-2*t)
          + .24*sine(p*7.02)*exp(-24*t)) * env(t,.004,1.88) * (.86+.1*sine(t*4.4));
      case 'bell':
        return (sine(p+.095*sine(3.001*p)*exp(-6*t)) + .38*sine(3.996*p)*exp(-8*t)
          + .32*sine(1.5*p)*exp(-5*t))*env(t,.002,3.1);
      case 'mallet': {
        const u = p + .02*sine(t*5.4);
        return (.73*sine(u) + .44*sine(u*1.992)*exp(-6*t) + .29*sine(4.11*u)*exp(-16*t)
          + .26*sine(7.37*u)*exp(-51*t) + .22*(random()-.5)*exp(-120*t))*env(t,.002,3.7);
      }
      case 'guitar': {
        const u = p + .026*(1-exp(-73*t));
        const pick = random()*2-1;
        return (.67*sine(u) + .22*sine(2.005*u) + .37*sine(3*u)*exp(-4*t) + (.35*triangle(5.01*u)
          + .21*sine(9*u))*exp(-17*t) + .44*pick*exp(-94*t))*env(t,.0016,3.15);
      }
      case 'sub':
        return .86*tanh(1.6*sine(p+.23*(1-exp(-60*t)))+.24*sine(2*p)*exp(-1.5*t))*env(t,.007,1.22);
      case 'bass':
        x = saw(p)*.84 + saw(p*2+.23)*.38 + .48*triangle(p*1.002+.31);
        break;
      case 'brass':
        x = saw(flutter*1.012)+saw(flutter*.994+.24)+.61*saw(flutter*2.01+.7);
        break;
      default: {
        const u = flutter + .019*sine(5.46*t)*clamp(6*t);
        x = .46*saw(u*1.005) + .55*saw(u*.994+.2) + .38*triangle(u*2.006) + .34*sine(u);
      }
    }
    const isBass = type==='bass', pluck = type==='pluck', brass = type==='brass';
    const a = (isBass?.046:pluck?.052:.19) + (isBass?.24:.52)*exp(-(brass?11:pluck?18:8)*t);
    lp += a*(x-lp); lp2 += a*(lp-lp2);
    return tanh(1.6*lp2+(isBass?.88*sine(p):.18*sine(p))) *
      env(t,brass?.038:isBass?.004:pluck?.002:.014,pluck?4.6:brass?3.4:.68);
  },['pad','ether','choir','grain','sawglass'].includes(type)?2:1);
}

const bank = new Map();
function sample(ctx,name) {
  const base=name==='bass'||name==='sub'?33:['pad','choir','ether','sawglass'].includes(name)?57:67;
  if(!bank.has(name))bank.set(name,{base,buf:lengths[name]?voice(ctx,name,base):drum(ctx,name)});
  return bank.get(name);
}
export function* warmInstruments(ctx) {
  for(const name of [...Object.keys(lengths),'kick','deep','snare','clap','shaker','hat','open','crash','rim','conga','clave','lift']){
    sample(ctx,name);
    yield;
  }
}

export function sampler(ctx) {
  return function play(bus, t, name, volume, note=0, duration=0, panning=0, slide=0) {
    const pitched = !!lengths[name];
    const {base,buf} = sample(ctx,name);
    const vol = gain(ctx,panning ? pan(ctx,bus,panning) : bus,volume);
    const rate = pitched ? 2**((note-base)/12) : note || 1;
    const s = source(ctx,vol,buf,rate);
    if (slide) {
      s.playbackRate.setValueAtTime(rate,t);
      s.playbackRate.exponentialRampToValueAtTime(rate*2**(slide/12),t+.12);
    }
    s.start(t);
    if (pitched) {
      const end = t + Math.min(buf.duration/rate-.005, duration || .8);
      const fade = Math.min((end-t)*.5,name==='pad'?.44:name==='bass'||name==='sub'?.043:.12);
      vol.gain.setValueAtTime(volume,end-fade);
      vol.gain.linearRampToValueAtTime(0,end);
      s.stop(end+.004);
    }
  };
}
