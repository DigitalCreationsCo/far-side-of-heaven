import {clamp,filter,gain,pan,ramp,rng,source} from './dsp.js';
import {flyer} from './field.js';
import {motors} from './motor.js';
import {texture} from './textures.js';
export {space} from './rooms.js';
export {surroundings} from './places.js';

export function ambience(ctx,bus,noise,cue,local=bus) {
  const random=rng(93145);
  function layer(buf,pitch,type,cutoff,Q,out=bus) {
    const v=gain(ctx,out,0),f=filter(ctx,v,type,cutoff,Q);
    const s=source(ctx,f,buf,pitch,true);s.start(0,random()*buf.duration);
    return v.gain;
  }
  function hum(frequencies){
    const v=gain(ctx,bus,0);
    frequencies.forEach(([hz,level])=>{
      const o=ctx.createOscillator();o.frequency.value=hz;o.connect(gain(ctx,v,level));o.start();
    });
    return v.gain;
  }
  const wind=layer(noise.pink,.91,'bandpass',383,.61);
  const leaves=layer(noise.pink,.84,'bandpass',2470,.69);
  const fronds=layer(texture(ctx,'leaves'),.66,'highpass',1620,.66);
  const surf=layer(noise.pink,.72,'lowpass',1150,.63);
  const foam=layer(noise.white,.82,'bandpass',3670,.61,pan(ctx,bus,-.29));
  const wash=layer(noise.pink,1.33,'bandpass',787,.71,pan(ctx,bus,.24));
  const street=layer(noise.pink,1.07,'lowpass',225,.39);
  const traffic=layer(noise.pink,.64,'bandpass',685,1.6);
  const speech=gain(ctx,bus,1);
  const chatter=layer(texture(ctx,'walla'),1,'lowpass',2470,.67,speech);
  const murmur=layer(texture(ctx,'walla'),.86,'bandpass',569,1.23,speech);
  const fan=hum([[59.7,.6],[119.7,.54],[179.5,.21],[120.31,.26],[311.1,.08]]);
  const machine=hum([[48,.55],[72,.25],[96.51,.41],[193,.14]]);
  const mower=hum([[92,.33],[93.4,.34],[186.6,.44],[276.3,.41],[369.3,.25],[463.7,.22],[557,.17]]);
  const bugs=layer(noise.white,.94,'bandpass',4950,17);
  const road=layer(texture(ctx,'road'),1,'highpass',570,.56);
  const canopy=layer(texture(ctx,'leaves'),.95,'bandpass',2100,.47);
  const panel=layer(texture(ctx,'steel'),1,'lowpass',5800,.56);
  const roof=layer(texture(ctx,'roof'),1,'lowpass',4280,.74,local);
  const glass=layer(noise.white,1.14,'bandpass',1760,.52,local);
  const gutter=layer(texture(ctx,'gutter'),1,'bandpass',1480,.67);
  const patter=layer(noise.white,1,'highpass',1800,.61);
  const runoff=layer(noise.pink,1.3,'lowpass',1380,.57);
  const next={},vehicle=motors(ctx,noise,cue);
  const ac=hum([[60,.67],[118.4,.48],[239,.39],[301.7,.21],[428.5,.14]]);
  // Close encounters are independent of the diffuse, steady street bed.
  // Leave clear gaps between events and vary the order on each circuit.
  const streets=[
    ['bus_stop',.77,1.9],['voices',.41,6.1],['shop',.79,8.2],['exchange',.76,11.4],
    ['bottle',.86,14.2],['motorbike',.79,16.5],['door_close',.64,21.3],['reverse_alert',.48,24.8]
  ];
  const concourse=[
    ['air_bus',.85],['voices',.57],['shop',.58],['servo',.46],['bottle',.81],['bike',.91],['door_close',.56],['ceramic',.48]
  ];
  let arrival,block=0,slot=0,nightCar,portCall,backing;
  function close(id,weight,t){
    const side=random()<.5?-1:1,point=pan(ctx,bus,side*.63);
    const v=gain(ctx,point,weight);
    if(id==='exchange'){
      cue(v,'horn',t,.92);
      cue(gain(ctx,pan(ctx,bus,-side*.83),weight*.84),'horn',t+.77,1.26);
    }else if(id==='voices'){
      for(let i=0;i<2;i++){
        const p=pan(ctx,speech,0),fader=gain(ctx,p,0);
        const who=source(ctx,fader,texture(ctx,'walla'),.84+i*.31);
        const start=t+.43*i;
        p.pan.setValueAtTime(side*(i?-1:1)*.91,start);
        p.pan.linearRampToValueAtTime(side*(i?1:-1)*.91,start+1.86);
        fader.gain.setValueAtTime(0,start);
        fader.gain.linearRampToValueAtTime(weight,start+.73);
        fader.gain.linearRampToValueAtTime(0,start+2.14);
        who.start(start,random()*4,2.14);
      }
    }else if(['bike','air_bus','hover_pod','heavy_lift'].includes(id)){
      const airPath=filter(ctx,v,'lowpass',2600);
      const motor=flyer(ctx,airPath,noise,id,false,t);
      const speed=({bike:27,air_bus:16,hover_pod:13,heavy_lift:18})[id];
      for(let j=0;j<=36;j++){
        const a=j/9,x=(a-1.9)*speed,d=Math.hypot(x,6);
        point.pan.setValueAtTime(side*x/d,t+a);
        airPath.frequency.linearRampToValueAtTime(13800/(1+.00187*d*d),t+a);
        motor.update({speed,flight:{thrust:.69}},t+a,343/(343+speed*x/d),Math.min(1,6/d)*Math.min(1,a,4-a));
      }
      motor.stop(t+4);
      if(id==='air_bus')cue(gain(ctx,bus,weight*.4),'bus_stop',t+1.94,.84);
      if(id==='heavy_lift')cue(gain(ctx,bus,weight*.83),'servo',t+2.13,.72);
    }else if(id==='motorbike'||id==='sedan'){
      const bike=id==='motorbike',speed=bike?21:13;
      const motor=vehicle(v,id,true,t);
      for(let j=0;j<47;j++){
        const a=j/12,x=(a-1.87)*speed,d=Math.hypot(x,5.2);
        point.pan.setValueAtTime(side*x/d,t+a);
        motor.update({speed,rpm:bike?5660+405*a:1850+112*a,gear:3,controls:{throttle:bike?.64:.4}},
          t+a,343/(343+speed*x/d),Math.min(1,6/d)*Math.min(1,a,3.91-a));
      }
      motor.stop(t+3.92);
    }else cue(v,id,t,.9+.19*random());
  }
  function incidents(s,t,day,dry){
    const downtown=(s.urban||0)**3*day*dry;
    if(downtown>.34){
      arrival??=t;
      const [id,level]=(s.future?concourse:streets)[(slot+block*3)%streets.length];
      if(t-arrival>=streets[slot][2]){
        close(id,level*downtown,t+.025);
        if(++slot===streets.length){slot=0;arrival=t+7+random()*12;block++}
      }
    }else{arrival=null;slot=0}
    if(s.port>.6){
      portCall??=t+1.09;backing??=t+15.1;
      if(t>=portCall){close(s.future?'heavy_lift':'door_close',(s.future?.62:.46)*s.port,t+.02);portCall=t+30+random()*13}
      if(t>=backing){close(s.future?'servo':'reverse_alert',(s.future?.445:.246)*s.port,t+.02);backing=t+28+random()*18}
    }else{portCall=backing=null}
    const houses=(s.suburb||0)*(1-day);
    if(houses>.52){
      nightCar??=t+12.9;
      if(t>=nightCar){close(s.future?'hover_pod':'sedan',(s.future?.82:.47)*houses,t+.02);nightCar=t+38+26*random()}
    }else nightCar=null;
    ramp(ac,.044*houses*clamp((Math.sin(t*.285-.8)+.23)*3),t,.55);
  }
  // Different stems have independent recurrence, stereo bearing and depth.
  function call(id,at,weight,min,range,level,lowpass,rate=1){
    if(weight<.11){next[id]=null;return}
    // Stagger arrivals when crossing a district edge partway into a session.
    next[id]??=at+.7+min*.17;
    if(at<next[id])return;
    const point=pan(ctx,bus,random()*1.74-.87);
    const pipe=filter(ctx,gain(ctx,point,level*weight),'lowpass',lowpass);
    cue(pipe,id,at+.024,rate*(.84+random()*.31));
    next[id]=at+min+range*random();
  }
  function update(scene,t){
    const {coast=0,water=0,city=1,crowd=0,rain=0,night=0,windSpeed=1,inside=false,
      urban=0,suburb=0,port=0,glades=0,keyBeach=coast,shelter=0,foliage=0,wall=0,beachDistance=0}=scene;
    const day=1-night,dry=1-rain*.85;
    const exposed=['interior','garage','overpass'].includes(scene.space)?.18:1;
    const rainOut=rain*exposed;
    const set=(p,v,lag=.37)=>ramp(p,v,t,lag);
    // Break, spread along the waterline, recede as the next swell gathers.
    const when=t-beachDistance/343;
    const sea=coast/(1+beachDistance*.011);
    const waves=(offset,power)=>Math.max(0,Math.sin(.821*(when-offset)+.55*Math.sin(.41*when)))**power;
    const pulse=waves(0,2.7),foamTail=waves(.98,1.7),rush=waves(.51,1.4);
    const breeze=1+.25*Math.sin(.76*t)+.23*Math.cos(2.13*t);
    const palms=clamp(foliage+.55*keyBeach+.21*suburb);
    set(wind,(.061+.01*windSpeed)*breeze);
    set(leaves,(.089+windSpeed*.006)*breeze*palms);
    set(fronds,.061*palms*breeze**2);
    set(surf,sea*(.22+.47*pulse)+water*.065);
    set(wash,sea*(.06+.29*rush));
    set(foam,sea*(.018+.089*foamTail));
    incidents(scene,t,day,dry);
    const density=scene.future?1-.24*urban+.08*port:1;
    set(street,density*.269*city*(1-.27*night));
    set(traffic,density*.153*city*(.8+.22*Math.cos(t*.43)+.15*Math.sin(t*1.31)));
    const people=(scene.heritage?.48:1)*dry*clamp(.59*crowd+.61*keyBeach*day+.18*urban);
    set(chatter,.178*people*(1+.21*Math.sin(t*1.64)));
    set(murmur,.148*people);
    set(fan,density*.021*urban*(.78+.22*wall+.15*Math.sin(t*2.91)),.63);
    set(machine,(scene.future?.048:.038)*port*(.88+.15*Math.cos(.79*t)));
    set(mower,scene.future?0:.027*suburb*day*dry*(.48+.47*Math.sin(.32*t)),.83);
    const marsh=night*clamp(.45*suburb+.9*glades+.28*water+.05);
    set(bugs,(scene.future?.17:.098)*marsh*dry*(.81+.19*Math.cos(3.13*t)));
    set(patter,.072*rainOut*(1-shelter*.73));
    set(road,.36*rainOut*(1-.72*foliage)*(1-.78*shelter));
    set(canopy,.55*rainOut*foliage);
    set(panel,.545*rainOut*shelter*(inside?.11:1));
    set(roof,inside?.422*rainOut:0,.18);
    set(glass,inside?.079*rainOut:0,.18);
    set(gutter,rainOut*(.084+.57*wall+.23*shelter));
    set(runoff,rain*(.163+.17*wall)*(.27+.73*exposed));
    call('gull',t,clamp(water+coast)*day*dry,5,9,.29,6100);
    if(!scene.future)call('boat',t,water*keyBeach,19,24,.13,1250);
    if(!scene.future)call('siren',t,urban**3,16,28,.089,1440,.97);
    if(!scene.future)call('horn',t,urban,6,13,.22,1750);
    if(!scene.future)call('worksite',t,urban**3*day*dry,8,12,.263,2060);
    if(!scene.future)call('ship_horn',t,port,28,29,.154,1100);
    call('container',t,port,5,9,.32,3200);
    if(!scene.future)call('reverse_alert',t,port,12,14,.198,2420);
    call('dog',t,suburb*(1-.42*night),13,25,.21,2010);
    if(!scene.future)call('sprinkler',t,suburb*day*dry,6,7,.34,6500);
    call('cricket',t,marsh*dry,.18+1.4*(1-marsh),.61,.34,7800);
    call('frog',t,marsh*dry*(.28+.72*glades),.66,1.96,.51,2770);
  }
  return {update,speech};
}
