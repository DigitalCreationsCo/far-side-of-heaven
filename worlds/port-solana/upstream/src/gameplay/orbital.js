import * as T from 'three';
import {form} from './forms.js';
import {portFinish} from './portFinish.js';
import {gantry} from './gantry.js';
import {launchLOD} from './launchLOD.js';
import {deluge,exhaust,positionAt,hold} from './wake.js';

const bone=0xe7e9e5,ice=0xa7b9bd,titanium=0x53656b,slate=0x283940,carbon=0x101c24;
const copper=0xb86435,glass=0x122c39,amber=0xff8833,cold=0x8ed8ff,sides=[-1,1];
const axis=new T.Vector3(0,1,0),flow=new T.Vector3(),tip=new T.Vector3();
function bake(game,body,lit,name){
  const g=new T.Group();g.name=name;
  const hull=new T.Mesh(body.finish(),portFinish(game,{metalness:.38,roughness:.38}));
  hull.castShadow=hull.receiveShadow=true;
  const lamps=new T.Mesh(lit.finish(),new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(4.5,4.5,4.5)}));
  g.add(hull,lamps);return g;
}
// Loft the chine at constant longitudinal stations. The underside is a
// continuous thermal shield, the dorsal side carries the dark flight deck.
function loft(b,stations,absolute,skin=bone,n=36){
  const pos=[],idx=[];
  for(const [y,x,z,w,h] of stations){
    for(let k=0;k<n;k++){
      const a=k*Math.PI*2/n,c=Math.cos(a),s=Math.sin(a);
      pos.push(x+w*Math.sign(c)*Math.pow(Math.abs(c),.77),y,z+h*Math.sign(s)*Math.pow(Math.abs(s),.77));
    }
  }
  for(let j=1;j<stations.length;j++)for(let i=0;i<n;i++){
    const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
    idx.push(a,a+n,b,b,a+n,b+n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();b.part(g,skin);
  if(absolute){
    const rgb=g.attributes.color;
    for(let j=0;j<stations.length;j++)for(let i=0;i<n;i++){
      const t=i/n,y=stations[j][0];
      let c=skin;
      if(t>.025&&t<.475)c=carbon;
      else if(t<.03||t>.47&&t<.55||t>.95)c=slate;
      else if(y<5||y>80)c=titanium;
      else if(y>21.25&&y<23.5)c=copper;
      const v=new T.Color(c).multiplyScalar(.96+.04*Math.sin(7.1*j+i*.31));
      rgb.setXYZ(j*n+i,v.r,v.g,v.b);
    }
  }
}
function shipModel(game){
  const body=form(),lit=form(),{tube,box,oval,part,ring}=body;
  const profile=[[.8,4.9,3.7],[2.6,6.1,4.71],[6,6.82,5.27],[14,7.4,5.91],[21,7.26,5.86],[21.4,7.24,5.86],
    [23.32,7.16,5.82],[23.62,7.14,5.81],[34,6.41,5.59],[40,5.91,5.34],[48,5.16,4.96],[55,4.75,4.48],
    [62,4.19,3.97],[69,3.53,3.36],[74,2.77,2.73],[78,1.82,1.89],[80,.97,1.14],[81.04,.44,.58],[81.42,.02,.03]];
  loft(body,profile.map(([y,w,h])=>[y,0,0,w,h]),true);
  // Swept lifting surfaces, ceramic leading edges and split rudder panels.
  for(const s of sides){
    const wing=[[3,13.5,1.79,10,.47],[6.9,14.02,1.3,10.87,1.13],[12.5,12.68,.73,9.68,1.61],
      [23,10,.09,7.93,1.61],[44,6.25,0,3.74,.98],[57,4.4,0,1.15,.19]];
    loft(body,wing.map(([y,x,z,w,h])=>[y,s*x,z,w,h]),false,bone,20);
    for(let j=1;j<wing.length;j++){
      const edge=i=>[s*(wing[i][1]+wing[i][3]),wing[i][0],wing[i][2]];
      tube(slate,edge(j-1),edge(j),j<3?.36:.26,.167);
    }
    for(let i=0;i<8;i++){
      const y=i*1.2+5.58,x=s*(22.65-i*.37);
      box(i===0?copper:titanium,x,y,.65,1.62,.71,.31,0,0,.2*s);
    }
    loft(body,[[5,s*11.62,-10.97,1.29,1.18],[10,s*10.55,-7.2,2.11,4.96],[17,s*8.97,-4.25,2.58,4.34],[32,s*6,-2.18,1.06,.28]],false,slate,18);
    tube(ice,[s*11.6,5.4,-12.05],[s*9.13,17.71,-8.06],.34,.26);
    lit.tube(amber,[s*11.64,6,-12.29],[s*10.81,9.31,-11.23],.125);
    // Inboard drive shoulders.
    loft(body,[[.2,s*7.21,0,2.17,2.49],[3.45,s*7.17,0,3.17,3.31],[9.1,s*7.32,-.63,3.8,3.86],
      [19,s*6.85,-.81,3.32,3.93],[28,s*6.14,-1.3,2.65,3.21],[47,s*4.78,-1.11,.93,.84]],false,ice,24);
    for(let k=0;k<6;k++){
      box(carbon,s*(7.44-.04*k),9+k*.85,-4.49,2.83,.44,.42,0,0,-.17*s);
      lit.box(cold,s*(7.44-.04*k),9+k*.85,-4.72,2.34,.096,.043,0,0,-.17*s);
    }
    tube(copper,[s*9.18,17,-3.64],[s*6.54,36.6,-2.97],.29,.13);
    lit.tube(cold,[s*9.18,17,-3.87],[s*6.54,36.6,-3.13],.069);
    for(let j=0;j<15;j++){
      const y=28+j*1.97,x=s*(4.78-.069*(y-28)),z=-4.56+.031*(y-28);
      box(slate,x,y,z,.72,1.17,.44,0,-.54*s);
      lit.box(cold,x,y,z-.227,.43,.63,.15,0,-.54*s);
    }
    // Folded tip fences with copper dielectric caps.
    tube(carbon,[s*23.44,2.91,1.63],[s*25.36,8.38,-3.67],.42,.28);
    tube(copper,[s*25.36,8.38,-3.67],[s*25.71,10.78,-4.94],.29,.113);
    lit.oval(s<0?amber:cold,s*25.74,10.8,-4.9,.23,.42,.22);
  }
  loft(body,[[56,0,-4.04,1.37,.52],[60,0,-4.14,3.36,.94],[64.5,0,-3.52,3.59,1.28],
    [69,0,-3.18,2.08,.91],[73.5,0,-2.48,.18,.38]],false,glass);
  tube(titanium,[0,55.66,-4.61],[0,61,-5.11],.17,.14);
  tube(titanium,[0,61,-5.11],[0,69,-4.12],.14,.11);
  for(const s of sides){
    tube(ice,[0,62.25,-5.1],[s*3.31,64,-4.07],.109);
    tube(slate,[s*3,60.45,-4.27],[s*1.95,68.7,-3.9],.13,.09);
    tube(copper,[s*1.36,45,-5.14],[s*1.36,54,-4.55],.12);
  }
  for(const [y,w,h] of profile.slice(2,-2)){
    const n=32;
    for(let j=0;j<16;j++){
      const at=k=>{const a=k*Math.PI*2/n;return [(w+.027)*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.77,y,-(h+.027)*Math.sin(a)**.77]};
      tube(y<6?carbon:ice,at(j),at(j+1),.039,.042,4);
    }
  }
  // Heat shield service hatches and ceramic registration marks.
  for(const s of sides){
    for(let j=0;j<10;j++){
      const x=s*(1.47+(j%2)*.72),y=25+Math.floor(j/2)*2.38;
      box(slate,x,y,-5.77+(y-25)*.027,.51,1.56,.12);
      box(titanium,x,y,-5.86+(y-25)*.027,.34,1.22,.12);
    }
    for(let j=0;j<5;j++){
      const x=s*(12+j*1.41),y=16-j*1.93;
      box(j===0?copper:slate,x,y,-.86+j*.17,1.03,6.08,.325,0,0,-s*.27);
    }
    tube(copper,[s*10.1,35,-.52],[s*21.8,10,-.76],.26,.21);
    tube(carbon,[s*12.1,27.2,-.91],[s*19.85,9,-.9],.12);
  }
  for(const x of [-7.2,0,7.2]){
    const r=x?2.17:3.6;
    part(new T.CylinderGeometry(r*.89,r,2.68,36),carbon,x,.75,0);
    for(let i=0;i<5;i++)ring(i===0?copper:titanium,x,-.65+i*.5,0,r*(1-i*.024),.132,Math.PI/2);
    lit.oval(cold,x,-.67,0,r*.94,.146,r*.94);
  }
  return bake(game,body,lit,'Peregrine • transorbital clipper');
}
export function launchComplex(game,api,site){
  const {rail,arms,articulate}=gantry(game,site),ship=shipModel(game),age={value:-5};
  const length={value:0},key=new T.Vector4(0,0,0,0);
  const wake=deluge(game,api,age),jets=exhaust(game,age,api.vfx.pool.volume,length),pad=new T.Vector3().copy(site);
  const flash=new T.Color(.166,.59,1),aft=new T.Vector3(),nozzle=new T.Vector3();
  const ramp=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
  rail.position.copy(pad);wake.position.copy(pad);ship.add(jets);
  game.scene.add(rail,ship);api.vfx.pool.attachWake(wake);
  let last=-1,slot;
  function update(t){
    age.value=t;articulate(t);
    ship.visible=t<30;jets.visible=t>0&&t<30;wake.visible=t>-.2&&t<111;
    positionAt(t,ship.position).add(pad);
    const s=Math.max(0,t-hold),sweep=Math.max(0,s-4.4);
    flow.set(1.005*sweep*sweep,Math.max(.01,4.83*s*(2+.017*s)/((1+.017*s)**2)),.32562*sweep*sweep).normalize();
    ship.quaternion.setFromUnitVectors(axis,flow);
    const power=ramp(0,.19,t);
    length.value=(27+25*ramp(.04,1.35,t)+88*ramp(0,6.8,s))*power;
    // Point lighting follows the edge of the jet, in front of the throat.
    // The pool is shared with other effects. Release it as the vehicle
    // leaves the tower, and on a time cut back into the countdown.
    const pulse=.98+.067*Math.sin(t*53)+.043*Math.cos(t*92);
    aft.copy(flow).negate();
    nozzle.copy(ship.position).addScaledVector(aft,.72);
    tip.copy(nozzle).addScaledVector(aft,.93+8.07*ramp(0,2,s));
    tip.x-=1.9;tip.z-=10.8;
    key.set(tip.x,tip.y,tip.z,(9900+10900*ramp(0,3.3,s))*pulse*power*(1-ramp(4.8,7.65,s)));
    if(key.w>0&&(last<=0||last>=hold+7.65||api.vfx.lights&&!api.vfx.lights.includes(slot)))
      slot=api.vfx.flash(tip,73000,235,hold+7.65,flash,key);
    if(jets.visible){
      game.render.heat?.emit?.({position:nozzle,direction:aft,length:length.value*1.22,radius:12+4.5*ramp(.6,5,s),strength:1.12*power});
    }
    last=t;
  }
  update(-5);
  const selectLOD=launchLOD(game,rail,ship,jets,wake,loft);
  return {rail,arms,ship,jets,wake,age,key,hold,update,selectLOD};
}
