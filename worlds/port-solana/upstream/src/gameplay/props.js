import * as T from 'three';
import {form,finishMaterial} from './forms.js';

// Diegetic wrist devices. A set of suspended, lobed focusing rings marks
// each field type. The same radiance colour also identifies its trail.
export const colour={pulse:0x64d9ff,rail:0xa992ff,plasma:0xff8335,lance:0x87ffca};
export function propFactory(game){
  const cache=new Map(),ceramic=finishMaterial(game,{roughness:.36,metalness:.27});
  return function model(id){
    if(!colour[id])return null;
    if(!cache.has(id)){
      const f=form(),bright=form(),wide=id==='plasma',span=id==='rail'?.54:id==='lance'?.432:wide?.304:.177;
      f.oval(0x142c38,0,.03,-.035,.065,.057,.119);
      for(const sign of [-1,1]){
        f.tube(0xd3d4c6,[sign*.038,.041,-.105],[sign*.06,.083,span*.69],.022,.012);
        f.tube(0x344f58,[sign*.029,.049,-.093],[sign*.034,.006,.062],.034,.021);
        bright.tube(0xffffff,[sign*.038,.067,-.084],[sign*.061,.097,span*.68],.004);
      }
      for(let j=0;j<(wide?4:3);j++){
        const z=span*(1-j*.2),r=wide?.081+j*.009:.051+j*.004;
        f.ring(0xb9b9ad,0,.077,z,r,.0085);
        bright.ring(0xffffff,0,.077,z,r-.009,.0039);
      }
      const group=new T.Group(),body=new T.Mesh(f.finish(),ceramic);
      const glow=new T.Mesh(bright.finish(),new T.MeshBasicMaterial({color:new T.Color(colour[id]).multiplyScalar(5)}));
      group.name='Field array / '+id;group.userData.tip=[0,.077,span];group.add(body,glow);cache.set(id,group);
    }
    return cache.get(id).clone();
  };
}
