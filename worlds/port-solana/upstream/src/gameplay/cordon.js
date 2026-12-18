import * as T from 'three';
import {districtField} from './district.js';
import {seamLifts} from './lifts.js';
import {prepare,clamp} from './common.js';

const tau=Math.PI*2,sides=[-1,1];
function panel(game,u,sky=false){
  return prepare(game,new T.ShaderMaterial({
    uniforms:{clock:u,air:{value:sky?1:0}},transparent:true,side:T.DoubleSide,depthWrite:false,
    blending:T.AdditiveBlending,forceSinglePass:true,
    vertexShader:`
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec2 vUv;uniform float clock,air;
      void main(){
        vec2 v=vUv*2.-1.;float a=abs(v.x),b=abs(v.y);
        vec2 edge=1.-abs(v);
        float frame=exp(-min(edge.x,edge.y)*34.);
        float plane=.092+.065*cos(17.*v.x+.8*clock)*cos(12.*v.y-.84*clock);
        float sweep=exp(-14.*abs(fract(vUv.y+.22*clock)-.5));
        float arc=abs(v.x)+.58*v.y+.085*sin(clock*1.4+v.y*4.86);
        float ridges=1.-smoothstep(.005,.021,abs(fract(arc*3.-clock*.16)-.5));
        float trace=1.-smoothstep(.01,.12,abs(fract(v.y*51.7+clock*.43)-.5));
        float shutters=.17*trace+.32*ridges+.22*sweep;
        float seal=1.-smoothstep(.038,.054,abs(a*1.44-b));
        float signal=air*(seal*(1.-smoothstep(.47,.69,a))+.38*step(.68,a)+.12+.09*sin(v.y*236.+clock*6.4));
        float coverage=plane+shutters+frame*.94+signal;
        gl_FragColor=vec4(vec3(4.24,1.26,.092),min(1.,coverage)*mix(.37,.79,air));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
}
export function cordon(game,api){
  const time={value:0},field=panel(game,time),sky=panel(game,time,true);
  const lifts=seamLifts(game,api,field),{walls}=lifts,gates=[];
  const gateGeometry=new T.PlaneGeometry(1,1),edgeGeometry=new T.BoxGeometry(.008,1.04,.32);
  const rim=new T.MeshBasicMaterial({color:new T.Color(9.9,2.89,.18)});
  for(let i=0;i<9;i++){
    const gate=new T.Group();gate.add(new T.Mesh(gateGeometry,sky));
    for(const s of sides){
      const pylon=new T.Mesh(edgeGeometry,rim);pylon.position.x=s*.501;gate.add(pylon);
    }
    gate.name='Amber transit field';gate.visible=false;game.scene.add(gate);gates.push(gate);
  }
  const centre=new T.Vector3(),drone=new T.Object3D(),sensors=api.aviation.batch('watch',256);
  const district=districtField(game,centre,time,walls);
  const glow=new T.Color(7.41,2.23,.19),hull=new T.Color(.32,.33,.35);
  const geometry=new T.SphereGeometry(1,24,10,0,tau,0,Math.PI*.5);
  const lines=new T.WireframeGeometry(geometry);geometry.dispose();
  const shell=new T.LineSegments(lines,new T.LineBasicMaterial({color:new T.Color(2.87,.693,.049),transparent:true,
    opacity:.21,depthWrite:false,blending:T.AdditiveBlending}));
  shell.name='Observer coordination net';shell.visible=false;game.scene.add(shell);
  let blend=0;
  function update(dt,active){
    time.value+=dt;
    const prev=blend;
    blend=clamp(blend+(active?dt*.459:-dt*.87));
    lifts.update(blend);
    if(!active)for(const g of gates)g.visible=false;
    if(!blend){
      if(prev){shell.visible=false;sensors.finish();district.update(0,0,0)}
      return 0;
    }
    const smooth=blend*blend*(3-2*blend);
    const w=117,h=64*smooth+1;
    shell.position.copy(centre);shell.position.y+=89*smooth+.01;shell.scale.set(w,h,w);
    const d2=game.camera.position.distanceToSquared(centre);
    shell.visible=d2<940**2;shell.rotation.y=time.value*.033;
    shell.material.opacity=(.56+.088*Math.cos(time.value*2.86))*smooth;
    let junction=0;
    for(let layer=0;layer<=10;layer++){
      const phi=layer*Math.PI/20,dist=w*Math.sin(phi),y=h*Math.cos(phi);
      const count=layer?24:1;
      for(let j=0;j<count;j++){
        const angle=shell.rotation.y+j*tau/count;
        drone.position.set(shell.position.x-Math.cos(angle)*dist,shell.position.y+y+.19*Math.sin(time.value*3+j),shell.position.z+Math.sin(angle)*dist);
        district.data.setXYZ(junction++,drone.position.x,drone.position.y,drone.position.z);
        // Beyond the district rim use the lit point lattice alone.
        if(d2>420**2)continue;
        drone.rotation.set(.47,angle+Math.PI*.5,.064*Math.sin(angle+time.value),'YXZ');
        drone.scale.setScalar(2.63*smooth);drone.updateMatrix();sensors.add(drone.matrix,hull,glow);
      }
    }
    sensors.finish();district.update(smooth,w,shell.position.y);
    return blend;
  }
  return {walls,gates,centre,update,shell,district};
}
