import * as THREE from 'three';
import { whipple, girder, radiator } from './wreckage.js';
import { hullMaterial, chipPair } from './materials.js';

const TAU = 2*Math.PI;
const UP = new THREE.Vector3(0,1,0);
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
const chipCapacity = 28672;
const bodyCapacity = 96; // per detailed design
const stride = 13;
const sources = {
  //    chips, bodies, speed in radii/s, reference chip radius, plate length
  reactor:   [7680,135,1.57,.0029,.032],
  explosion: [ 440, 12,3.92,.0058,.087],
  impact:    [  55,  1,8.55,.0097,.098],
  debris:    [ 540, 32,2.90,.0065,.084],
};

function dice(seed) {
  return () => {
    let i=(seed=(seed+0x6d2b79f5)|0);
    i=Math.imul(i^(i>>>15),i|1);
    i^=i+Math.imul(i^(i>>>7),i|61);
    return ((i^(i>>>14))>>>0)/4294967296;
  };
}

function direction(dst,rand,hemisphere) {
  const phi=TAU*rand(), y=hemisphere ? .06+.94*rand() : rand()*2-1;
  const r=Math.sqrt(1-y*y);
  return dst.set(Math.cos(phi)*r,y,Math.sin(phi)*r);
}

// Initial conditions only. The widest shell retains empty channels between
// bunches of spall. A second, slower population carries heavier plates.
function fracture(event, count, large) {
  const rand=dice(event.seed ^ (large?0x7c16b74c:0x41346562));
  const records=new Float32Array(stride*count);
  const hemisphere=event.type==='impact';
  const clusters=[];
  const n=event.type==='reactor'?23 : hemisphere?4:9;
  for(let j=0;j<n;j++) {
    const ray=direction(new THREE.Vector3(),rand,hemisphere);
    clusters.push({ray, angle:.025+.23*rand()**2, speed:.64+.67*rand()});
  }
  const axis=new THREE.Vector3(), dir=new THREE.Vector3();
  for(let i=0;i<records.length;i+=stride) {
    direction(dir,rand,hemisphere);
    let speed=.79+.31*rand();
    if(rand()<(large?.3:.62)) {
      const b=clusters[Math.floor(rand()*n)];
      dir.multiplyScalar(b.angle).add(b.ray).normalize();
      speed=b.speed*(.5+.64*rand());
    } else if(rand()<.21) speed*=.1+1.23*rand();
    const scale=large ? .25+1.83*rand()**2 : .24+1.78*rand()**3;
    direction(axis,rand,false);
    dir.toArray(records,i);
    records[i+3]=scale;
    axis.toArray(records,i+4);
    records[i+7]=TAU*rand();            // initial orientation
    records[i+8]=(1.35+7.3*rand())/Math.sqrt(scale);
    records[i+9]=speed*(large?.68:1.);
    records[i+10]=rand();               // delay
    records[i+11]=.61+.71*rand();       // specific heat
    records[i+12]=rand();               // alloy
  }
  return records;
}

// A narrow, high-speed fan from the ruptured magnetic nozzle overtakes the
// chase lane. Local coordinates are relative to the reactor at rupture. The
// three faster groups crest at the score's hull ticks (37.96, 38.19, 38.42).
// These are constant launch velocities, independent of the viewer's camera.
function shearFan(data,large,seed) {
  const rand=dice(seed^(large?4813:92));
  const amount=large?31:1040;
  // Five broad plates cross the tracked flight corridor, in local metres.
  // A single displacement over time fixes their launch vector for all shots.
  const passes=[
    [.850000,2453.76,479.36,3471.73,.54],
    [1.083333,2648.61,503.06,3717.65,.68],
    [1.316667,2894.69,569.28,3973.25,.53],
    [.966667,2583.21,510.83,3612.12,.39],
    [1.433333,3000.24,569.42,4119.43,.32],
  ];
  for(let j=0;j<amount;j++){
    const i=j*stride,jet=j%3;
    const mid=.86+.23*jet;
    const pass=mid+(rand()-.5)*.39;
    const a=pass-1.13;
    const off=large?14+rand()*43:5+rand()**1.7*226;
    const az=rand()*TAU;
    const delay=.025+.12*rand();
    const dt=pass-delay;
    const path=large?passes[j]:null;
    const x=path?path[1]/(path[0]-delay):(2761.85+917*a-13*a*a+Math.cos(az)*off)/dt;
    const y=path?path[2]/(path[0]-delay):(543.30+156*a-13*a*a+Math.sin(az)*off)/dt;
    const z=path?path[3]/(path[0]-delay):(3860.77+1021*a-68*a*a-.62*Math.cos(az)*off)/dt;
    const speed=Math.hypot(x,y,z);
    data[i]=x/speed;data[i+1]=y/speed;data[i+2]=z/speed;
    data[i+3]=large?.14+.39*rand()**2:.012+.136*rand()**2.7;
    if(path)data[i+3]=path[4];
    data[i+9]=speed;
    data[i+10]=delay;
    data[i+11]=.31+rand()*.54;
  }
}

function upload(attribute, count) {
  if(!count) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,count*attribute.itemSize);
  attribute.needsUpdate=true;
}

export function createLayer(ctx={}) {
  const object=new THREE.Group();
  object.name='Ballistic hull fragments';
  const material=hullMaterial();
  const makeBody=(name,geo)=>{
    const mesh=new THREE.InstancedMesh(geo, material, bodyCapacity);
    mesh.name='Shrapnel • '+name;
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('thermal', new THREE.InstancedBufferAttribute(new Float32Array(bodyCapacity*4),4)
      .setUsage(THREE.DynamicDrawUsage));
    object.add(mesh);
    return mesh;
  };
  const bodies=[makeBody('Whipple',whipple()),makeBody('Truss',girder()),makeBody('Vanes',radiator())];
  const {chip,glow,placement,axle,temper,drift,shutter}=chipPair(chipCapacity);
  object.add(chip,glow);
  const position=new THREE.Vector3(), axis=new THREE.Vector3(), scale=new THREE.Vector3();
  const offset=new THREE.Vector3(), base=new THREE.Quaternion(), spin=new THREE.Quaternion();
  const rot=new THREE.Quaternion(), mat=new THREE.Matrix4();
  const seedCache=new Map();
  const preview=ctx.quality==='preview';
  let used=0;

  function emit(e,large) {
    const [nChip,nBody,rate,small,big]=sources[e.type];
    const inAir=e.air>.5;
    const reactor=e.type==='reactor';
    const burst=inAir && e.type==='explosion';
    const airRatio=inAir ? (burst?(large?1.75:.87):(large?.53:.28)) : 1;
    const amount=Math.ceil((large?nBody:nChip)*airRatio*(!large&&preview?.62:1));
    const key=e.type+'.'+e.seed+'.'+amount+'.'+(large?1:0);
    let data=seedCache.get(key);
    if(!data) {
      data=fracture(e,amount,large);
      if(reactor)shearFan(data,large,e.seed);
      // This cache only holds immutable seeds; rebuilding gives identical bits.
      if(seedCache.size>=192) seedCache.delete(seedCache.keys().next().value);
      seedCache.set(key,data);
    }
    if(e.type==='impact') base.setFromUnitVectors(UP,e.dir);
    else base.copy(e.quat);

    const speed=e.size*rate*(burst?(large?3.1:2.64):1), refSize=e.size*(large?big:small)*(burst?.74:1);
    const t=e.age, size=e.size, fade=smooth((1-e.u)*10);
    const birthSpread=Math.min(e.duration*.18,reactor?.43:.091);
    const spinRate=(large?.86:2.3)/(reactor?2.51:1);
    const lightScale=e.strength*(e.type==='debris'?.59:1.);
    const coolDuration=Math.min(e.duration,reactor?4.34:e.type==='impact'?.84:2.35);
    const inheritedX=e.pos.x+e.vel.x*t, inheritedY=e.pos.y+e.vel.y*t, inheritedZ=e.pos.z+e.vel.z*t;

    for(let i=0;i<data.length;i+=stride) {
      if(!large && used>=chipCapacity) break;
      const fast=reactor && data[i+9]>100;
      const delay=data[i+10],local=t-(fast?delay:delay*delay*birthSpread);
      if(local<=0) continue;
      const show=smooth(local/(reactor?.107:.052))*fade;
      const alloy=data[i+12], ratio=data[i+3], radius=refSize*ratio;
      // Integrate linear drag and gravity analytically in air. No drag, no
      // deceleration or changing angular momentum on a vacuum trajectory.
      const drag=inAir?(large?.36:1.42)/Math.sqrt(ratio):0;
      const travel=inAir ? -Math.expm1(-drag*local)/drag : local;
      const drop=inAir ? 9.81*(local-travel)/drag : 0;
      const reach=fast ? local*data[i+9]*size/260 :
        travel*speed*data[i+9]+size*(reactor?.26:.024)*(.5+.82*alloy);
      offset.fromArray(data,i).applyQuaternion(base);
      if(burst) {
        offset.addScaledVector(e.dir,.63);
        offset.y+=.13;
        offset.normalize();
      }
      offset.multiplyScalar(reach);
      position.set(inheritedX+offset.x,inheritedY+offset.y-drop,inheritedZ+offset.z);
      const angle=data[i+7]+data[i+8]*spinRate*travel;
      const cooling=local/(coolDuration*data[i+11]*(large?1.45:1));
      const hot=(1-smooth(Math.sqrt(cooling)*.94))*(burst&&large?.26+.44*alloy:1);
      const strength=lightScale*(.68+.69*alloy)*(fast?.56:1);
      if(large) {
        const mesh=bodies[(i/stride)%3];
        if(mesh.count>=bodyCapacity) continue;
        const slot=mesh.count++;
        axis.fromArray(data,i+4);
        rot.setFromUnitVectors(UP,axis);
        spin.setFromAxisAngle(axis.fromArray(data,i),angle);
        rot.premultiply(spin).premultiply(base);
        scale.set(radius,radius*(.7+.5*alloy),radius*(.67+.62*delay));
        mat.compose(position,rot,scale);
        mesh.setMatrixAt(slot,mat);
        mesh.geometry.attributes.thermal.setXYZW(slot,hot,strength,57*alloy,show);
      } else {
        if(inAir){
          const gain=speed*data[i+9]*(1-drag*travel)/reach;
          drift.setXYZ(used,e.vel.x+offset.x*gain,e.vel.y+offset.y*gain-9.81*travel,e.vel.z+offset.z*gain);
        }else drift.setXYZ(used,0,0,0);
        placement.setXYZW(used,position.x,position.y,position.z,radius*show);
        axle.setXYZW(used,data[i+4],data[i+5],data[i+6],angle);
        temper.setXYZW(used,hot,strength,alloy,show);
        used++;
      }
    }
  }

  function update(active,t,camera) {
    const atmospheric=active.some(e=>e.air>.5);
    shutter.set(t,camera,atmospheric?1/360:0);
    used=0;
    for(const mesh of bodies) mesh.count=0;
    // Preserve the flagship even if an unusually dense volley hits the cap.
    for(const e of active) if(e.type==='reactor') { emit(e,true); emit(e,false); }
    for(const e of active) if(e.type!=='reactor' && sources[e.type]) { emit(e,true); emit(e,false); }
    for(const mesh of bodies) {
      mesh.visible=mesh.count>0;
      upload(mesh.instanceMatrix,mesh.count);
      upload(mesh.geometry.attributes.thermal,mesh.count);
    }
    chip.geometry.instanceCount=glow.geometry.instanceCount=used;
    chip.visible=glow.visible=used>0;
    upload(placement,used);
    upload(axle,used);
    upload(temper,used);
    if(atmospheric)upload(drift,used);
  }

  return {object,update};
}
