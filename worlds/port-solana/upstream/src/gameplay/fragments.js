import * as T from 'three';
import {form,finishMaterial} from './forms.js';

function tornRotor(){
  const {ring,tube,box,finish}=form();
  ring(0x768997,0,0,0,.417,.047);
  for(const sign of [-1,1]){
    ring(0x1a2f3a,0,0,sign*.059,.425,.032);
    ring(0xb1c6cb,0,0,sign*.067,.392,.013);
  }
  tube(0x77614d,[0,0,-.091],[0,0,.081],.076,.064,15);
  for(let i=0;i<11;i++){
    if(i===5||i===6)continue;
    const a=i*Math.PI*2/11,x=Math.cos(a),y=Math.sin(a),bent=i===7;
    box(0x293841,x*.221,y*.221,0,.324,.059,.019,.32,bent?.45:.04,a);
  }
  return finish();
}
function panel(){
  const {box,part,tube,finish}=form();
  const g=new T.BoxGeometry(.78,.046,.47,7,1,4),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    p.setXYZ(i,x*(1-.38*z),p.getY(i)+1.49*x*x+.32*x*z+.022*Math.sin(x*21),z+.045*Math.sin(9*x));
  }
  g.computeVertexNormals();part(g,0x79594b);
  box(0x423d38,0,.057,0,.44,.042,.44);
  for(const sign of [-1,1]){
    tube(0xbab3a5,[sign*.22,.091,-.22],[sign*.36,.22,-.14],.022);
    tube(0x9d9687,[sign*.36,.22,-.14],[sign*.33,.18,.234],.016);
  }
  return finish();
}
function scraps(){
  const {box,tube,finish}=form();
  box(0x4f4945,0,0,0,.31,.058,.124,.02,.24);
  tube(0x90857a,[.11,0,.014],[.16,.146,-.09],.036,.021);
  box(0x85796c,-.136,.051,.034,.054,.112,.113,0,.23,.05);
  box(0x302923,.069,-.025,0,.094,.113,.153);
  return finish();
}

export function fragmentBatches(game){
  const batches=[],pose=new T.Object3D(),highlight=new T.Color();
  const shard=form();
  shard.part(new T.TetrahedronGeometry(.087).scale(1,.126,.72),0xb9e3e0);
  for(const [geo,metalness,roughness,label] of [
    [tornRotor(),.52,.51,'Torn lift duct'],[panel(),.55,.43,'Folded coachwork'],
    [scraps(),.43,.58,'Trim fragments'],[shard.finish(),.39,.08,'Safety glass']
  ]){
    const b=new T.InstancedMesh(geo,finishMaterial(game,{metalness,roughness}),64);
    b.name=label;b.visible=false;b.frustumCulled=false;b.castShadow=batches.length<3;
    b.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if(batches.length===3)b.setColorAt(0,highlight);
    b.count=0;batches.push(b);game.scene.add(b);
  }
  return {
    begin(){for(const b of batches)b.count=0},
    draw(a,dt){
      const b=batches[a.kind],i=b.count++;
      pose.position.copy(a.position);
      a.rot+=dt*a.spin;
      pose.rotation.set(a.rot,a.rot*.67,a.rot*.31);
      if(a.kind===0)pose.rotation.x=a.rest?Math.PI*.5:.28*Math.sin(a.rot);
      else if(a.rest)pose.rotation.set(0,a.rot,0);
      pose.scale.setScalar(a.s);pose.updateMatrix();b.setMatrixAt(i,pose.matrix);
      if(a.kind===3){
        const k=.56+16*Math.pow(Math.abs(Math.cos(a.rot*1.8)),34);
        b.setColorAt(i,highlight.setRGB(k,k,k));
      }
    },
    end(){
      let live=false;
      for(const b of batches){
        b.visible=b.count>0;
        if(!b.visible)continue;
        live=true;b.instanceMatrix.needsUpdate=true;
        if(b.instanceColor)b.instanceColor.needsUpdate=true;
      }
      return live;
    }
  };
}
