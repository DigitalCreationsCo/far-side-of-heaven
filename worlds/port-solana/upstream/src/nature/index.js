import * as T from 'three';
import { ruins } from './ruins.js';
import { installBasins } from './basins.js';
import { sweepers,marineGardens } from './littoral.js';
import { attachGardens } from './ecology.js';
import { water,shore } from './water.js';
import { coastPrint,starlingBeach } from './beach.js';
import { rookeries } from './birds.js';
import { moorings } from './marine.js';
import { districtBeds } from './gardens.js';
import { Grove } from './grove.js';
import { nursery, plantCity } from './flora.js';

export default {
  name:'nature',
  async init(game) {
    const progress=(n,label)=>game.loading.progress('nature',n,label);
    progress(.01,'Mapping tides');
    const group=new T.Group();group.name='Shore and vegetation';
    const sea=water(game,group);
    await game.yieldFrame();
    progress(.32,'Growing palms');
    const grove=new Grove(game,group);
    const foliage=nursery(game,grove);
    const ecology={skyClusters:0,ruinVines:0,kelp:0};
    await game.yieldFrame();
    let rand=game.rng('plantings');
    const city=game.city;
    function palm({x,y,z,kind},species) {
      const s=.78+rand()*.43;
      const k=species??(kind==='median_palm'?1:Math.floor(rand()*5));
      const yaw=rand()*Math.PI*2,height=s*(.77+.47*rand());
      // Keep the two specimen plantings stable as neighboring slots change.
      const washingtonia=kind==='street_palm'&&Math.hypot(x-1109.028,z-8.836)<.55;
      if(washingtonia)grove.add('palm3',x,y,z,2.954,.799,.835);
      else if(kind==='street_palm'&&Math.hypot(x-1126.183,z-19.588)<2.35)return;
      else grove.add('palm'+k,x,y,z,yaw,s,height);
      game.physics.addCylinder({center:[x,y+1.9,z],halfHeight:2,radius:.225*(washingtonia?.799:s),tag:'tree'});
    }
    progress(.53,'Planting avenues');
    plantCity(game,grove,palm);
    if(city){
      grove.add('palm2',1126.183,1.762,19.588,2.512,1.198,1.161);
      game.physics.addCylinder({center:[1126.183,3.662,19.588],halfHeight:2,radius:.27,tag:'tree'});
    }
    districtBeds(game,grove);
    await game.yieldFrame();
    progress(.68,'Opening Starling Beach');
    rand=game.rng('palms:strand');
    const paint=coastPrint(game);
    const dune=starlingBeach(game,grove,palm,paint,sea);
    await game.yieldFrame();
    progress(.84,'Fitting out the marina');
    moorings(game,grove,paint,sea);
    rookeries(game,grove,paint);
    const x=(city?.beachStart(0)??1130)+14;
    // Keep the specimen and camera alignment stable as city planting slots change.
    const y=dune?.(x,0)??1.8;
    grove.add('palm0',x,y,0,.86,1.05,1.07);
    game.physics.addCylinder({center:[x,y+1.9,0],halfHeight:2,radius:.232,tag:'tree'});
    await game.yieldFrame();
    game.debug.addShot('palm_closeup',{pos:[x+8.1,3,-4.9],target:[x,8.95,0]});
    game.debug.addShot('palm_backlit',{pos:[1153.6,7.4,1.12],target:[1145.3,11.35,-1.5],time:17.45});
    game.debug.addShot('fan_closeup',{pos:[1131.3,7.15,21.03],target:[1126.18,10.1,19.58],time:16.65});
    game.debug.addShot('washingtonia',{pos:[1114.4,10.32,13.24],target:[1108.5,14.22,8.8],time:16.7});
    game.debug.addShot('park_tree',{pos:[503.8,3.68,-424.7],target:[494,5.88,-431.46],time:14.8});
    game.debug.addShot('banyan',{pos:[506.52,3.54,-417.35],target:[517.1,6.24,-421.43],time:15.8});
    game.debug.addShot('footprints',{pos:[1234.05,1.49,10.14],target:[1234.51,.68,8.93],time:16.6});
    game.debug.addShot('wrack',{pos:[1243.15,1.48,1.5],target:[1242.5,.3,-2.4],time:16.2});
    game.debug.addShot('bioluminescent_beach',{pos:[1245.94,1.15,2.14],target:[1247.02,.42,-1.61],time:22.35});
    game.debug.addShot('plankton_close',{pos:[1249.85,1.02,.55],target:[1251.86,.12,-1.68],time:22.28});
    game.debug.addShot('palm_boulevard_night',{pos:[1102.95,4.14,-15.8],target:[1101,8.2,12],time:19.93});
    game.debug.addShot('lantern_park',{pos:[497.3,3.61,-414.8],target:[494.28,6.4,-423.3],time:19.11});
    game.debug.addShot('wild_ruins',{pos:[-1582,3.62,1037],target:[-1603,3.4,1015],time:16.85});
    game.debug.addShot('surf_line',{pos:[shore(city,0)-4,1.78,0],target:[1250,.5,-14]});
    game.debug.addShot('ocean_noon_300',{pos:[1590,300,251],target:[1630,66,-402],time:12.5});
    game.debug.addShot('ocean_golden_300',{pos:[2880,300,549],target:[1820,29,180],time:17.82});
    game.debug.addShot('glades',{pos:[-1587,2.64,998],target:[-1625,2.34,1060]});
    city?.plantGrove?.(grove);
    ecology.publicPlantings=city?.publicPlantings?.length||0;
    attachGardens(game,grove,ecology);
    marineGardens(game,grove,foliage,ecology);
    const arcade=ruins(game,group,grove,sea,ecology);
    const streams=installBasins(game,group,sea,ecology);
    const bots=sweepers(game,group);
    game.scene.add(group);
    game.nature={group,ecology,cleaners:bots.agents,waterMaterial:sea.waterMaterial,heightAt:sea.heightAt,stats:grove.stats,
      refresh(force=false){sea.update();grove.update(force);bots.update();streams?.();arcade?.();}};
    game.nature.refresh();
    progress(1,'Coastline ready');
  },
  lateUpdate(dt,game){game.nature?.refresh();}
};
