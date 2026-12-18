import {residents} from './residents.js'
import {nursery} from './planting.js'
import {flight} from './flight.js'
import * as THREE from 'three'
import {generateLayout} from './layout.js'
import {batches} from './mesh.js'
import {palette} from './pavement.js'
import {terrain} from './terrain.js'
import {streets} from './streets.js'
import {furnish} from './install.js'
import {structures} from './viaduct.js'

export default {
 name:'city',
 async init(game) {
  const start=performance.now(),city=game.city=generateLayout(game.params.seed)
  city.stats={layoutMs:performance.now()-start,baseTriangles:0}
  city.group=new THREE.Group();city.group.name='Port Solana · public works';game.scene.add(city.group)
  const step=async (fraction,label)=>{game.loading.progress('city',fraction,label);await game.yieldFrame()}
  await step(.08,'Lumen Bay')
  const base=batches(game,city,palette(game))
  terrain(game,city,base.add)
  await step(.29,'Seabreeze Avenue')
  streets(game,city,base.add)
  await step(.57,'Maglev Spine')
  structures(game,city,base.add)
  await step(.68,'Street lighting')
  city.refresh=furnish(game,city,base.add)
  nursery(city)
  residents(game,city)
  await step(.8,'Street furniture')
  base.flush()
  flight(game,city)
  game.debug.addShot('terraces_garden150',{pos:[-379,150,-163],target:[-312,3,-364],time:17.63})
  game.debug.addShot('terraces_gate',{pos:[-399.6,3.54,-491.58],target:[-384,3.41,-498.07],time:15.91})
  game.debug.addShot('terraces_gardenwalk',{pos:[-308,150,-637],target:[-341,11,-517],time:17.41})
  game.debug.addShot('terraces_parasol',{pos:[-319.5,3.54,-116.37],target:[-335.55,3.28,-123.91],time:17.23})
  game.debug.addShot('terraces_counter',{pos:[-483.62,3.54,-491.36],target:[-490.64,3.18,-496.03],time:16.45})
  game.debug.addShot('terraces_market',{pos:[-319.66,3.54,-116.5],target:[-334.61,3.28,-123.15],time:17.26})
  game.debug.addShot('terraces_gold',{pos:[-758,300,274],target:[-415,103,-14],time:17.93})
  game.debug.addShot('terraces_night',{pos:[-758,300,274],target:[-415,103,-14],time:21.89})
  game.debug.addShot('terraces_bridge',{pos:[-407,15.5,-134.2],target:[-393,10.31,-124],time:17.89})
  game.debug.addShot('terraces_spring',{pos:[-414.6,3.58,-290.2],target:[-412,3.45,-301],time:16.53})
  game.debug.addShot('terraces_pilot',{pos:[-418,80,-121.21],target:[-321,78,-121.21],time:21.95})
  game.debug.addShot('terraces_overlook',{pos:[-346,33,-265],target:[-304,20.62,-246],time:17.66})
  game.debug.addShot('terraces_sky',{pos:[-562,300,72],target:[-292,13,-197],time:17.54})
  game.debug.addShot('terraces_sky_night',{pos:[-562,300,72],target:[-292,13,-197],time:21.88})
  game.debug.addShot('terraces_street',{pos:[-414,3.5,-117.9],target:[-338,6.85,-127.7],time:16.5})
  game.debug.addShot('terraces_late',{pos:[-414,3.5,-117.9],target:[-338,6.85,-127.7],time:21.92})
  game.debug.addShot('city_air',{pos:[-758,300,274],target:[-415,103,-14],time:16.85})
  game.debug.addShot('city_core',{pos:[3.32,3.52,582.5],target:[51,10,583.5],time:16.2})
  game.debug.addShot('city_boulevard',{pos:[-414,3.5,-117.9],target:[-338,6.85,-127.7],time:16.5})
  game.debug.addShot('city_edge',{pos:[806.5,5.41,-507.5],target:[855,7.38,-498],time:16.6})
  game.debug.addShot('city_ribbon',{pos:[618,23.28,736],target:[680,10.4,685],time:16.75})
  game.onBeforeRender(city.refresh)
  game.debug.addShot('city_procession',{pos:[115,3.65,687.8],target:[103,16,631],time:17.35})
  game.debug.addShot('city_dusk',{pos:[-421,3.5,-118.1],target:[-348,6,-130],time:18.88})
  game.debug.addShot('city_wave',{pos:[660,17.14,-490.16],target:[792,15,-503],time:18.53})
  game.debug.addShot('city_key',{pos:[1094,3.5,-27],target:[1099,4.6,28]})
  game.debug.addShot('city_road',{pos:[1090,3.65,37],target:[1102,3.6,69]})
  game.debug.addShot('city_fly',{pos:[956,165,208],target:[645,13,-206]})
  game.debug.addShot('city_deck',{pos:[-697,12.94,92],target:[-697,12,-110]})
  game.debug.addShot('palmas_air',{pos:[-524,152,54],target:[-276,0,-255],time:16.5})
  game.debug.addShot('palmas_side',{pos:[-433.25,3.5,-194],target:[-436.3,3.88,-118],time:16.5})
  game.debug.addShot('viaduct_below',{pos:[-739,3.5,-126.7],target:[-697,6,-125],time:16.5})
  game.debug.addShot('palmas_yard',{pos:[-328,3.6,-446],target:[-312,3,-454],time:15.8})
  game.debug.addShot('coral_air',{pos:[-853,402,264],target:[-775,0,-153],time:16.5})
  game.debug.addShot('coral_local',{pos:[-1206.3,3.5,328.9],target:[-1145,4.8,349.3],time:16.55})
  game.debug.addShot('marisol_night',{pos:[-418,3.5,-120.9],target:[-331,4.5,-125],time:21.7})
  game.debug.addShot('west_levee',{pos:[-1215,118,1221],target:[-1519,2,878],time:16.5})
  game.debug.addShot('bay_fringe',{pos:[748,86,378],target:[507,3,212],time:16.2})
  city.stats.geometryMs=performance.now()-start-city.stats.layoutMs
  game.loading.progress('city',1,'Port Solana')
 },
 update(dt,game){
  game.city.advanceWalkers?.()
  if(game.state==='playing'||game.state==='title')game.city.roads.clock+=dt
 }
}
