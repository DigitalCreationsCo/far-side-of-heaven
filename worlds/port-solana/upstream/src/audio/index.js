import {warmDistricts} from './district.js';
import {warmField} from './field.js';
import {warmMotors} from './motor.js';
import {warmSteps} from './steps.js';
import {warmRooms} from './rooms.js';
import {warmTextures} from './textures.js';
import {preparePlaces} from './places.js';
import {warmSpeech} from './vocal.js';
import {warmInstruments} from './instruments.js';
import {soundscape} from './world.js';
import {defaults, mixer, ramp, gain} from './dsp.js';
import {stations, tuner} from './radio.js';

function install(game) {
  const levels = {...defaults},pending=new Set();
  let ctx, buses, radio, world, paused = false, preset = 0, driving = false;
  function unlock() {
    if (!ctx && window.AudioContext) {
      ctx = new AudioContext({latencyHint:'interactive'});
      buses = mixer(ctx,levels);
      buses.radioBed=gain(ctx,buses.music);
      world = soundscape(game,ctx,buses);
      radio = tuner(ctx,buses.radioBed,station=>game.events.emit('radio:changed',station));
      for (const start of pending)start();
      pending.clear();
      radio.tune(preset);
      radio.listen(driving);
    }
    if (ctx?.state==='suspended') ctx.resume().catch(()=>{});
  }
  const api = {
    levels, unlock,
    get stats(){return world?.stats},
    get context(){return ctx}, get buses(){return buses},
    setVolume(k,v) {
      if (!(k in defaults)) return;
      levels[k]=Math.max(0,Math.min(v,1));
      if (ctx) ramp(buses[k].gain,levels[k]*(paused&&['music','sfx','ambience'].includes(k)?.27:1),ctx.currentTime);
    },
    play(name,options){return world?.play(name,options) || {stop(){}}},
    attachLoop(name,object,params){
      if(world)return world.attachLoop(name,object,params);
      let handle;
      const start=()=>handle=world.attachLoop(name,object,params);
      pending.add(start);
      return {stop(){pending.delete(start);handle?.stop()}};
    },
    radio:{
      stations, get station(){return stations[preset]||null}, get index(){return preset},
      tune(i){preset=stations[i]?i:-1;radio?.tune(preset)},
      next(){this.tune(preset===stations.length-1?-1:preset+1)},
      off(){this.tune(-1)}
    },
    tick(dt) {
      const v = !!game.player?.vehicle;
      if (v!==driving) {driving=v;radio?.listen(v)}
      if (driving && game.state==='playing' && game.input.pressed('Tab')) api.radio.next();
      if (!ctx) return;
      radio.tick();
      const mute = game.state==='paused'||game.state==='map';
      if (mute!==paused) {
        paused=mute;
        for (const k of ['music','sfx','ambience']) ramp(buses[k].gain,levels[k]*(mute?.27:1),ctx.currentTime,.085);
      }
      if (!paused) world?.tick(dt);
    }
  };
  for (const k of ['pointerdown','keydown']) window.addEventListener(k,unlock,{once:true,capture:true});
  return api;
}

export default {
  name:'audio',
  async init(game) {
    game.loading.progress('audio',.1,'Checking reception');
    // AudioBuffers are context-independent. Print them during load so the
    // first car and first station switch don't stall the animation frame.
    if(window.OfflineAudioContext) {
      const printer=new OfflineAudioContext(1,1,48000);
      let batch=performance.now(),n=0;
      for(const work of [warmField(printer),warmSpeech(printer),warmInstruments(printer),warmMotors(printer),warmTextures(printer),warmDistricts(printer),warmSteps(printer),warmRooms(printer)]){
        for(const _ of work){
          n++;
          if(performance.now()-batch<9)continue;
          game.loading.progress('audio',Math.min(.94,.1+n/143),'Synchronizing channels');
          await game.yieldFrame();batch=performance.now();
        }
      }
    }
    preparePlaces(game);
    game.audio=install(game);
    game.loading.progress('audio',1,'On air');
  },
  update(dt,game){game.audio.tick(dt)}
};
