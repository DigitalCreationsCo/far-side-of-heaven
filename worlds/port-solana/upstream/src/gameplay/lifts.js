import * as T from 'three';
import {form,finishMaterial} from './forms.js';
import {drawSigil} from '../ui/meridian.js';
import {clamp} from './common.js';

const ink=0x101b20,gunmetal=0x35434c,silver=0x9cafb5,ceramic=0xd8dacf,copper=0xb76234,amber=0xff922a;
const heights=[19.3,14.3,10.24,8.15,9.75,11.78,15.68,19.3],sides=[-1,1];
const matrix=new T.Matrix4(),world=new T.Vector3();
// One shared casting raised to eight different stops. At road level the
// heated seals, telescoping piston rods and rolling shoes remain visible.
export function seamLifts(game,api,field){
  const body=form(),emission=form(),{box,tube}=body;
  box(gunmetal,0,5.96,0,1.46,11.92,1.42);
  box(ink,0,11.96,0,1.51,.17,1.62);
  box(ceramic,0,11.6,0,1.56,.428,1.61);
  for(const s of sides){
    box(ink,0,5.46,s*.813,1.414,10.79,.33);
    box(silver,0,6.81,s*.992,1.06,7.83,.19);
    box(ceramic,-.148,7.14,s*1.107,.68,7.11,.112);
    box(gunmetal,.395,6.18,s*1.092,.268,7.69,.196);
    box(copper,0,10.944,s*.986,1.37,.5,.367);
    box(ink,0,11.36,s*.921,1.36,.315,.267);
    emission.box(amber,0,11.37,s*1.061,1.267,.147,.106);
    emission.box(amber,.386,6.46,s*1.214,.097,7.2,.071);
    for(let k=0;k<7;k++)box(ink,-.118,9.58+k*.142,s*1.176,.613,.052,.035);
    for(const k of sides){
      tube(ink,[k*.635,.17,s*1.05],[k*.635,11.15,s*1.05],.132,.124,7);
      tube(copper,[k*.635,2.28,s*1.05],[k*.635,3.61,s*1.05],.171,.171,8);
      tube(silver,[k*.635,.07,s*1.05],[k*.635,2.48,s*1.05],.105,.128,7);
      emission.box(amber,k*.692,6.18,s*1.174,.062,8.46,.046);
      for(let i=0;i<5;i++)box(gunmetal,k*.642,4.1+1.248*i,s*1.099,.249,.117,.25);
    }
    box(gunmetal,0,1.54,s*.98,1,2.84,.65);
    box(ink,0,1.58,s*1.331,.833,2.4,.145);
    for(let j=0;j<10;j++)box(j===4?copper:silver,0,.57+j*.208,s*1.406,.72,.081,.116);
    for(let j=0;j<3;j++)emission.box(amber,0,.59+j*.203,s*1.48,.352,.059,.061);
  }
  const base=body.finish(),lit=emission.finish();
  // Keep the actual piston strokes and end stops in all three tiers.
  // Farther out the caps and the two bright guide faces carry the shape.
  const mid=form(),low=form(),midLit=form(),lowLit=form();
  for(const item of [mid,low]){
    item.box(gunmetal,0,6,0,1.5,12,1.96);
    item.box(ceramic,0,11.62,0,1.56,.5,2.04);
  }
  for(const k of sides){
    mid.box(silver,0,6.58,k*1.04,.91,8.3,.14);
    mid.box(ink,0,1.41,k*1.18,1.46,2.76,.58);
    midLit.box(amber,0,11.24,k*1.11,1.37,.23,.16);
    midLit.box(amber,.55,6.18,k*1.23,.124,8.46,.062);
  }
  lowLit.box(amber,0,11.17,0,1.41,.35,2.23);
  const bodies=[base,mid.finish(),low.finish()],lights=[lit,midLit.finish(),lowLit.finish()];
  const metal=finishMaterial(game,{roughness:.36,metalness:.46});
  const lens=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(6.52,5.47,3.44)});
  const display=document.createElement('canvas');display.width=display.height=384;
  drawSigil(display.getContext('2d'),12,12,360,'#ffd99a');
  const tex=new T.CanvasTexture(display);tex.colorSpace=T.SRGBColorSpace;
  const badge=new T.MeshBasicMaterial({map:tex,transparent:true,color:new T.Color(3.83,2.24,.92),
    depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const panel=new T.PlaneGeometry(10.84,16.92),logo=new T.PlaneGeometry(4.91,4.91);
  // Each hydraulic joint has a pair of short guides let into the
  // pavement. Batch them with their common light strip on each side.
  const guides=form();
  guides.box(amber,0,0,0,13.1,.049,.124);
  for(let i=0;i<=8;i++){
    guides.box(amber,(i-4)*1.61,0,.43,.074,.044,.97);
    guides.box(amber,(i-4)*1.61,0,1.14,.074,.044,.22);
  }
  const seamGeometry=guides.finish();
  const banks=[];
  for(let side=0;side<2;side++){
    const wall=new T.Group(),slabs=new T.InstancedMesh(base,metal,8),bars=new T.InstancedMesh(lit,lens,8);
    slabs.castShadow=slabs.receiveShadow=true;
    const curtain=new T.Mesh(panel,field),sigil=new T.Mesh(logo,badge);
    wall.name='Boulevard seam '+(side+1);wall.add(slabs,bars,curtain,sigil);
    const seams=[];
    for(const k of sides){
      const strip=new T.Mesh(seamGeometry,lens);
      strip.position.set(0,.139,k*1.94);strip.rotation.y=k<0?Math.PI:0;wall.add(strip);seams.push(strip);
    }
    for(const m of [slabs,bars]){
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.boundingSphere=new T.Sphere(new T.Vector3(0,0,0),23);
    }
    wall.visible=false;game.scene.add(wall);
    banks.push({wall,slabs,bars,curtain,sigil,seams,side,prev:0});
  }
  function update(t){
    for(const bank of banks){
      const {wall,bars,slabs,curtain,sigil,seams,side}=bank;
      wall.visible=t>0;
      const dist=game.camera.position.distanceToSquared(wall.position);
      const tier=dist>248**2?2:dist>76**2?1:0;
      if(tier!==bank.tier){
        bank.tier=tier;
        slabs.geometry=bodies[tier];bars.geometry=lights[tier];
        slabs.castShadow=tier===0;
        for(const strip of seams)strip.visible=!tier;
      }
      if(t===bank.prev)continue;
      const prev=bank.prev;bank.prev=t;
      let high=0;
      for(let i=0;i<8;i++){
        const lag=(side?7-i:i)*.071+side*.067;
        const start=.036+lag,k=clamp((t-start)/.395);
        const x=(i-3.5)*1.61,z=(i%2?.35:-.35);
        // Small overrun at the end of each stroke, followed by lock-in.
        const h=heights[i],lift=h*k*k*(3.-2.*k)+.18*Math.sin(12.*k)*Math.sin(Math.PI*k);
        high=Math.max(high,lift);
        matrix.makeScale(1,h/12,1);matrix.setPosition(x,lift-h-.023,z);
        slabs.setMatrixAt(i,matrix);bars.setMatrixAt(i,matrix);
        if(prev<start&&t>=start){
          wall.updateMatrix();world.set(x,.097,z).applyMatrix4(wall.matrix);
          const range=game.camera.position.distanceTo(world);
          if(range<144){
            api.vfx?.spawn?.('impact_concrete',world,{scale:1.79,count:3});
            const pool=api.vfx?.pool;
            if(pool)for(const k of sides){
              const a=wall.rotation.y;
              const dx=k*Math.sin(a),dz=k*Math.cos(a);
              // Ground skim, lifting dust, then a small backlit puff. Start
              // outside the shoe so the advancing piston can't occlude it.
              pool.put(0,world,dx*2,.02,dz*2,dx*4.3,.47,dz*4.3,2.41,1.12,6.14,.52,.21,.55,.49,.423,.67,.48*k);
              pool.put(0,world,dx*2.21,.04,dz*2.21,dx*2.1,1.8+.48*(i%3),dz*2.1,2.66,.92,4.97,.91,.39,.81,.72,.61,.68,-1.2*k);
              pool.put(0,world,dx*2.35,.09,dz*2.35,dx*1.6,1.03,dz*1.6,1.38,.71,3.41,.82,.34,1.62,.93,.39,.41,2.3*k);
            }
            if((i===0||i===7)&&range<48)game.events.emit('camera:shake',{intensity:.38*(1-range/48),duration:.32});
          }
        }
      }
      wall.userData.top=high;
      slabs.instanceMatrix.needsUpdate=bars.instanceMatrix.needsUpdate=true;
      const a=clamp(t*1.89);
      curtain.position.set(0,8.55*a,0);curtain.scale.y=a;
      sigil.visible=t>.51;sigil.position.set(0,13.77*clamp(t*1.247),.096);
      const length=clamp(t*5);
      for(const strip of seams)strip.scale.x=length;
    }
  }
  return {walls:banks.map(b=>b.wall),update};
}
