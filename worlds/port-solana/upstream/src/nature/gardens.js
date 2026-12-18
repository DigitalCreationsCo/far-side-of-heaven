import { Form,V,dir,TAU,C } from './mesh.js';

// Folded paddle leaves. The keel and opposed leaf halves use different
// normals. Orange bracts and blue florets rise above the lanceolate foliage.
export function strelitzia(r) {
  const f=new Form();
  for(let i=0;i<31;i++) {
    const a=i*2.4+r()*.31,lean=.17+.78*r(), h=.53+r()*.74;
    const base=dir(a,.25*r(),-.07),stem=dir(a,lean*.36,h*.41).add(base);
    f.tube(base,stem,.014,.012,0x77933d,5,4);
    const width=.041+r()*.071;
    const color=C([0x638536,0x648c45,0x92a744,0x4c8450][i%4],.78+r()*.54);
    for(let j=0;j<6;j++) {
      const t=j*.2;
      const center=stem.clone().add(dir(a,lean*.6*t,h*(.76*t-.24*lean*t*t)));
      const rib=dir(a+1.57,width*(.03+Math.sqrt(Math.max(0,Math.sin(t*Math.PI)))));
      for(let s=-1;s<=1;s++) {
        const p=center.clone().addScaledVector(rib,s);
        p.y+=Math.abs(s)*.023;
        const v=f.point(p,color.clone().multiplyScalar(s===0?1.32:.91),5,(s+1)*.5,t,.23*t);
        if(j&&s!==-1)f.face(v-4,v-1,v,v-3);
      }
    }
  }
  for(let i=0;i<7;i++) {
    const a=i*2.4,o=dir(a,.26+r()*.25,.94+r()*.47);
    f.tube(V(0,-.06,0),o,.011,.008,0x7d943d,5,4);
    f.tube(o,o.clone().add(dir(a,.21,.024)),.033,.001,0x6a4944,5,5);
    for(let j=0;j<5;j++) {
      const base=o.clone().add(dir(a,j*.025,.01));
      const tip=base.clone().add(dir(a+.16*j,.013+j*.01,.16-.017*j));
      const v=dir(a+.65,.019,.01);
      f.quad(base,base.clone().add(v),tip,base.clone().sub(v).lerp(tip,.5),j===4?0x5934a2:0xff8826,5,.09);
    }
  }
  return f.geometry();
}

export function flowerStand(r,lod) {
  const f=new Form();
  const pale=0xd1bd9c;
  f.box(V(0,.18,0),2.14,.4,.94,pale,5);
  f.box(V(0,.395,0),2.21,.092,.98,0xded4c3,5);
  f.box(V(0,.445,0),1.97,.034,.82,0x5e4431,2);
  for(let i=-2;i<=2;i++)f.box(V(i*.428,1.33,0),.043,2.12,.061,0x8a6244,2);
  for(let i=0;i<8;i++)f.box(V(0,.66+i*.233,0),1.89,.044,.056,0x8e6849,2);
  for(let i=0;i<(lod?13:50);i++) {
    const x=(r()-.5)*1.97,y=.66+r()*1.52,z=(r()-.5)*.36;
    const w=(lod?.6:.33)+.21*r();
    const u=dir((r()-.5)*1.15,w);
    const bottom=V(x,y-w,z),top=V(x,y+w,z+.14);
    f.quad(bottom.clone().sub(u),bottom.add(u),top.clone().add(u),top.sub(u),i%3?0x95b94e:0xf5c1d3,i%3?7:9,.28);
    if(!lod && i%2===0)for(let j=0;j<7;j++){
      const p=V(x+.08*r(),y+.21*r(),Math.sign(z)*.32);
      f.ball(p,.047,.043,.042,j%2?0xdc3063:0xf26298,5,4,2);
    }
  }
  return f.geometry();
}

export function registerBeds(game,g,mat) {
  const build=lod=>flowerStand(game.rng('bougainvillea:terrace'),lod);
  g.species('bougainvillea',[[build(0),mat,38,true,19],[build(1),mat,145,false,52]]);
  const f=new Form();
  f.tube(V(0,-.09,0),V(0,.034,0),1.07,1.02,0x695135,2,16,true);
  for(let i=0;i<16;i++){
    const a=i*TAU/16;
    f.box(dir(a,1.049,.046),.418,.145,.092,0xb89c7a,5,-a+Math.PI/2);
  }
  g.species('mulch',[[f.geometry(),mat,119,false,105]]);
}

export function districtBeds(game,g) {
  const city=game.city;if(!city)return;
  const r=game.rng('solana:plant-beds');
  for(const lot of city.lots){
    if(lot.zoning!=='plaza'&&lot.zoning!=='park')continue;
    const [a,b]=lot.polygon, angle=Math.atan2(a[1]-b[1],b[0]-a[0]);
    const [dx,dz]=lot.front.dir;
    for(const t of [.21,.76]){
      const x=a[0]*(1-t)+b[0]*t-dx*1.15,z=a[1]*(1-t)+b[1]*t-dz*1.15;
      if(lot.zoning==='park'&&r()<.81)continue;
      const y=lot.groundY;
      g.add('bougainvillea',x,y,z,angle);
      game.physics.addBox({center:[x,y+.31,z],half:[1.1,.34,.51],rotY:angle,tag:'planter'});
    }
  }
  if(game.buildings?.gardens)for(const v of game.buildings.gardens) {
    if(v.x>-750||v.y>2.04||v.kind==='hedge')continue;
    for(let i=0;i<5;i++){
      const offset=dir(i*2.4,.14+r()*.56);
      g.add('grass',v.x+offset.x,v.y+.025,v.z+offset.z,r()*TAU,.68,.93,.77);
    }
  }
  for(let z=-1392;z<=1392;z+=12) {
    if(Math.abs(z-48-Math.round((z-48)/128)*128)<5.7)continue;
    const x=city.beachStart(z)+.69+r()*.76;
    for(let i=0;i<4;i++)g.add('grass',x,city.groundHeight(x,z)-.014,z+i*1.48,r()*TAU,.76,.92,.8);
  }
}
