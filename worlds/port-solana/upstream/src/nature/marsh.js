import {Form, V, dir, TAU, C} from './mesh.js';

// Each tuft covers several square metres. Its darker bases carry most of the
// occlusion at the waterline, where a shadow map would alias on single blades.
function reeds(r,lod) {
  const f=new Form(), count=[23,15,6][lod];
  for(let j=0;j<count;j++) {
    const a=j*2.4+r()*.42, size=.8+.5*r();
    const p=dir(a,Math.sqrt(r())*2.64,-.159);
    const top=p.clone().add(dir(a+.57,r()*.41,.77+size*.51-.08*lod));
    const right=dir(a+1.57,size*(1.13+.42*lod));
    const hue=[0xa6b161,0x859445,0x798932,0xd2bc73,0x77834a][j%5];
    const dark=C(hue,.35),light=C(hue,1.16+r()*.61);
    const tile=j%7?11:12;
    const start=f.point(p.clone().sub(right),dark,tile,0,0);
    f.point(p.clone().add(right),dark,tile,1,0);
    f.point(top.clone().add(right),light,tile,1,1,.54);
    f.point(top.clone().sub(right),light,tile,0,1,.54);
    f.face(start,start+1,start+2,start+3);
    if(lod!==0)continue;
    // Cattail spikes and pointed blades grow in coherent fans.
    if(j%7===0){
      const t=top.clone().add(dir(a,.04,-.069));
      const head=t.clone().add(dir(a,.017,.144));
      f.tube(p,t,.006,.004,0x777435,5,4);
      f.tube(t,head,.016,.014,0x693e29,2,6);
      f.tube(head,head.clone().add(dir(a,.002,.018)),.014,.003,0x956840,2,6,true);
    }
    for(let i=0;i<15;i++){
      const b=i*2.4+j,base=p.clone().add(dir(b,r()*.56)),h=.5+r()*.62;
      const end=base.clone().add(dir(b,.096+r()*.47,h));
      const mid=base.clone().lerp(end,.48);mid.y+=.22;
      const d=dir(b+1.57,.013+.004*r());
      const k=f.point(base.clone().sub(d),dark,5,0,0);
      f.point(base.clone().add(d),dark,5,1,0);
      f.point(mid.clone().add(d),C(hue,.86),5,1,.55,.11);
      f.point(mid.clone().sub(d),C(hue,.86),5,0,.55,.11);
      f.point(end,light,5,.5,1,.41);
      f.face(k,k+1,k+2,k+3);f.face(k+3,k+2,k+4);
    }
  }
  // Oblique sprays hide the edges of upright cards when looking down
  // from the lower flight lanes. Fade back into individual blades on foot.
  if(lod)for(let i=0;i<(lod===1?10:6);i++){
    const a=2.4*i,u=dir(a,1.51,.13),v=dir(a+1.57,1.56,.29);
    const p=dir(a,.61+r()*1.79,.26+.16*r());
    const pt=(s,t)=>p.clone().addScaledVector(u,s).addScaledVector(v,t);
    f.quad(pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),C(0x97a64e,.7+r()*.58),8,.11);
  }
  return f.geometry();
}

// The road shoulders and the corners of bends extend beyond the old
// wetland rectangle. Check every offset tuft as well as its parent.
export function openWetland(city,x,z,pad=4){
  if(city.onLevee?.(x,z,pad))return false;
  const surface=city.surfaceAt?.(x,z);
  return surface!=='road'&&surface!=='bridge'&&surface!=='sidewalk';
}

// Broad reed cards span several metres from their centres. Leave the
// flooded foundation clear, then seed its broken banks at finer spacing.
export function inArcadePool(game,x,z,pad){
  const site=game.buildings?.ruins?.[0];
  if(!site||Math.abs(x-site.x)>18||Math.abs(z-site.z)>18)return false;
  const a=site.heading??.26,s=Math.sin(a),c=Math.cos(a);
  const dx=x-site.x,dz=z-site.z;
  return ((dx*c-dz*s+1)/(9.44+pad))**2+((dx*s+dz*c-4.2)/(5.47+pad))**2<1;
}

export function marsh(game,g,mat) {
  if(!game.city)return;
  const model=lod=>reeds(game.rng('glades:reed-shape'),lod);
  g.species('reeds',[[model(0),mat,20,false,92],[model(1),mat,72,false,1170],[model(2),mat,194,false,4400]]);
  const ground=game.city.groundHeight,r=game.rng('glades:winding-water');
  function bed(left,right,south,north) {
    for(let x=left;x<right;x+=4.1)for(let z=south;z<north;z+=4.1) {
      const X=x+4*r(),Z=z+4*r(),y=ground(X,Z);
      if(y<-.094||y>1.4||!openWetland(game.city,X,Z,6.5))continue;
      const wet=Math.max(0,1-Math.abs(y-.16)/.84);
      const cover=.67+.24*Math.cos(Z*.14+X*.11)+.09*Math.sin(Z*.53);
      if(r()>.48+wet*.16+cover*.28)continue;
      const scale=.96+r()*.57;
      const angle=TAU*r(),height=(.44+.39*wet+cover*.39)*(.73+r()*.58);
      if(!inArcadePool(game,X,Z,2.85*scale))g.add('reeds',X,y-.018,Z,angle,scale,height,scale,ground);
    }
  }
  bed(-1730,-1544,-1554,1380);bed(-1730,-780,1380,1615);
  const knees=new Form();
  for(let i=0;i<13;i++){
    const p=dir(i*2.4,r()*2.9,-.31);
    const m=p.clone().add(V(.078,.4+.27*r(),.025));
    knees.tube(p,m,.15,.047,0x63472d,2,5);
    knees.tube(m,m.clone().add(V(-.023,.116,0)),.048,.007,0x87613c,2,5);
  }
  g.species('knees',[[knees.geometry(),mat,74,true,76]]);
  game.debug.addShot('reed_beds',{pos:[-1598,1.98,1035],target:[-1617,1.28,1059]});
}
