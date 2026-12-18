import * as T from 'three';
import {V,dir,C,Form,TAU,stroke,atlas} from './mesh.js';
import {surface} from './grove.js';

// Argent canopy, strangler, lantern tree, rewilded cypress and mangrove.
const profiles=[
  [6.36,5.9,.4,12,0x89887b,0xaec3a7,17],
  [6.1,6.2,.45,12,0x9a9587,0x79904f,16],
  [4.12,7.86,.297,11,0x888b81,0x698f68,15],
  [2.65,10.6,.24,17,0x807b71,0x7d9147,14],
  [2.87,2.91,.21,8,0x81786b,0x7b893d,9]
];

function twigPaint(ctx,k,r){
  const cypress=k===3,lantern=k===2;
  function leaf(x,y,angle,width,length,light) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(0,0);
    ctx.bezierCurveTo(-width,-length*.19,-width*.78,-length*.75,0,-length);
    ctx.bezierCurveTo(width*.58,-length*.75,width,-length*.33,0,0);
    ctx.fillStyle=`rgb(${light},${light+6},${light*.91})`;ctx.fill();
    if(width>5){
      // Lit and occluded halves of the folded blade. The secondary
      // veins meet the midrib obliquely and disappear in the mips.
      ctx.beginPath();ctx.moveTo(0,0);
      ctx.bezierCurveTo(-width,-length*.19,-width*.78,-length*.75,0,-length);
      ctx.quadraticCurveTo(-width*.18,-length*.43,0,0);
      ctx.fillStyle=angle>1?'#36411461':'#eee79450';ctx.fill();
      stroke(ctx,'#838747bd',1.31,0,-1,-.09*width,-length*.43,0,-length*.94);
      for(let i=1;i<=3;i++){
        const h=-length*(.12+i*.14),w=width*(.46+.09*i);
        stroke(ctx,'#edfdd455',.83,-w,h-length*.17,0,h,w*.74,h-length*.15);
      }
    }
    ctx.restore();
  }
  const main=30*r()-15;
  stroke(ctx,'#877651',6,256,510,236,278,256+main*2,94);
  for(let j=0;j<12;j++){
    const a=j/12,side=j%2?1:-1,x=249+main*a*1.7,y=457-327*a;
    const dx=side*(115+74*r())*(1-.55*a),dy=-65-r()*64;
    stroke(ctx,'#8d7e51',3.3,x,y,x+dx*.42,y+dy*.27,x+dx,y+dy);
    for(let i=0;i<(cypress?50:lantern?29:20);i++){
      const t=r()*.83+.17;
      const X=x+t*dx,Y=y+dy*(.48*t+.52*t*t);
      const branch=i%2?1:-1;
      const x2=X+side*(18+r()*24),y2=Y+branch*(18+r()*30);
      if(!cypress)stroke(ctx,'#96894c',1.3,X,Y,x2,y2);
      const l=cypress?26+r()*26:26+r()*34;
      const angle=side*(1.15+branch*.86+.93*(r()-.5));
      leaf(cypress?X:x2,cypress?Y:y2,angle,l*(cypress?.073:lantern?.163:k===1?.37:.27),l,111+133*r());
    }
  }
}
function treeAtlas(r) {
  return atlas(4,(ctx,k)=>{
    if(k>=1&&k<=5){twigPaint(ctx,k-1,r);return;}
    if(k===0||(k>=7&&k<=10)){
      const peeling=k===8;
      ctx.fillStyle=peeling?'#bcbeaf':'#c5c6ba';ctx.fillRect(0,0,512,512);
      for(let i=0;i<2900;i++) {
        const x=r()*512,y=r()*640-120,s=4+(peeling?36:64)*r();
        const c=i%2?'#29272755':'#fffce441';
        stroke(ctx,c,.9+5*r(),x,y,x+11*r()-5,y+.51*s,x+r()*18-9,y+s);
      }
      // Peeling margins on lantern trees, pale epiphytes and broken grey
      // crust on rougher bark. Every trunk section samples a different scale.
      for(let i=0;i<(peeling?175:74);i++){
        const x=r()*512,y=r()*512,w=3+r()**2*(peeling?33:14);
        const h=w*(peeling?1.41:1.12);
        const pigment=peeling?['#879689eb','#beccbaf0','#a8b5a0ea','#929989db']:
          ['#c1c6a8c0','#9da784a8','#b3bdabaf','#d9decaad'];
        ctx.beginPath();
        for(let j=0;j<33;j++){
          const a=TAU*j/33,l=(.62+.41*r())*(1+.21*Math.sin(a*3.));
          ctx.lineTo(x+w*l*Math.cos(a),y+h*l*Math.sin(a));
        }
        ctx.closePath();
        ctx.fillStyle=pigment[i%4];ctx.fill();
        ctx.strokeStyle=peeling?'#747d666b':'#41452b3d';ctx.lineWidth=1.7;ctx.stroke();
        for(let j=0;j<18;j++){
          const a=r()*TAU,d=.79+.48*r();
          ctx.fillRect(x+w*Math.cos(a)*d,y+h*Math.sin(a)*d,r()*4,1+r()*5);
        }
        if(peeling&&i%4===0){
          stroke(ctx,'#7146338a',4,x-w,y-h,x-w*.45,y,x-w*.93,y+h);
          stroke(ctx,'#eed3a87e',2,x-w+2,y-h,x-w*.45+2,y,x-w*.93+2,y+h);
        }
      }
    }else if(k===12){
      // Entire blade for the terminal leaves sticking out of the crown.
      const grad=ctx.createLinearGradient(12,0,500,0);
      for(const [stop,color] of [[0,'#8b9758'],[.45,'#e2edbf'],[.51,'#fbf0ba'],[.53,'#889667'],[1,'#d2d799']])grad.addColorStop(stop,color);
      ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
      for(let j=0;j<14;j++)stroke(ctx,'#fbffda58',4,12,312+j*26-348,256,98+j*26,502,312+j*26-348);
    }else if(k===11){
      // A seed chamber seen through a translucent veined capsule.
      const grad=ctx.createLinearGradient(0,0,0,512);
      for(const [stop,color] of [[0,'#745137'],[.19,'#d6944c'],[.5,'#ffeaaa'],[.78,'#d6a465'],[1,'#684e2c']])
        grad.addColorStop(stop,color);
      ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
      for(let i=0;i<198;i++){
        const x=512*r(),y=512*r();
        stroke(ctx,i%3?'#773e194f':'#ead5a17a',1+r()*3,x,y,x-37+r()*74,y+87,x-21+r()*42,y+169);
      }
      for(let i=0;i<26;i++){
        ctx.fillStyle='#7954283d';ctx.beginPath();
        ctx.ellipse(64+r()*395,70+r()*411,6+r()*13,10+r()*21,1.5*r()-.75,0,TAU);
        ctx.fill();
      }
    }else if(k===6){
      // Woven strands of Spanish moss, sparse at the tapered ends.
      for(let i=0;i<102;i++) {
        const u=r()*2-1,l=105+r()*(342-213*Math.abs(u));
        let x=u*183+262;
        for(let j=0;j<l;j+=11) {
          const dx=(r()-.5)*16+3*Math.sin(j*.058);
          const v=133+86*r();
          stroke(ctx,`rgb(${v*.94},${v},${v*.87})`,1.4+2.4*r(),x,j,x+dx*.6+4,j+5,x+dx,j+13);
          x+=dx;
        }
      }
    }
  },384);
}

// The same branch skeleton drives the solid geometry, intermediate cards
// and the eight orthographic elevations painted for the distance atlas.
function skeleton(k,r) {
  const [radius,h,trunk,count,wood,leaf]=profiles[k];
  const oak=k===0,banyan=k===1,cypress=k===3,stilt=k===4;
  const branches=[],sprays=[],fruit=[];
  const line=(a,b,w,v,lod=0,scale=1)=>branches.push({a,b,w,v,lod,color:C(wood,scale)});
  const start=V(0,stilt?.91:-.18,0),fork=V(.18,h*(cypress?.9:stilt?.5:.417),-.17);
  const curve=t=>start.clone().lerp(fork,t).add(V(-.16*Math.sin(5.4*t),0,.19*Math.sin(t*3)));
  for(let i=0;i<7;i++) {
    const taper=t=>trunk*((cypress?1.4:1.14)-t*(cypress?1.13:.38)+.49*Math.exp(-t*20));
    line(curve(i/7),curve((i+1)/7),taper(i/7),taper((i+1)/7));
  }
  if(k===2){
    // Carry the central leader through the crown. Branch crotches expose
    // the upper end of a trunk if it stops abruptly at the final fork.
    const neck=curve(1).add(V(.14,h*.135,-.18));
    const top=neck.clone().add(V(-.27,h*.186,.14));
    line(curve(1),neck,trunk*.76,trunk*.47);
    line(neck,top,trunk*.47,trunk*.22);
    line(top,V(.52,h*1.02,-.26),trunk*.22,.012);
  }
  for(let j=0;j<10;j++){
    const a=j*2.4;
    const p=dir(a,(.61+r()*.78)*(stilt?1.37:1),-.19);
    const m=dir(a,stilt?.77:.39,stilt?.89:.19);
    line(p,m,trunk*.17,trunk*.47,1,.7);
    line(m,curve(stilt?.68:.5),trunk*.47,trunk*.47,1,.84);
  }
  function drop(base,a,size,amount){
    const u=dir(a,size*.23);
    sprays.push({base,u,v:V(.1,-size,.05),tile:6,shade:C(0xaaa992,amount)});
  }
  for(let i=0;i<count;i++){
    const t=i/count,a=i*2.399+r()*.38;
    const base=curve(cypress?.22+t*.78:.68+t*.32);
    const span=radius*(.77+.26*r())*(cypress?1-.83*t:1-.64*t*t);
    const elbow=dir(a+.19,span*.43,h*(.47+t*.31)+r()*.45);
    if(cypress)elbow.y=base.y+.24;
    if(oak&&t<.6)elbow.y-=.43;
    if(oak||banyan)elbow.y+=.37*Math.sin(i*3.97);
    const endY=cypress?base.y+.61+r()*.77:h*(.63+.53*t)+r()*.53;
    const end=dir(a,span*.83,endY);
    const bend=elbow.clone().lerp(end,.59).add(dir(a-1.57,.35*r(),-.37*r()));
    const w=trunk*(cypress?.34:.51)*(1-t*.4);
    if(k===2){
      const knee=base.clone().lerp(elbow,.52).add(dir(a-1.1,.18*Math.cos(i*2.42),.33*Math.sin(i*2.8)));
      line(base,knee,w*1.19,w*1.11);line(knee,elbow,w*1.12,w*.85);
    } else if(oak||banyan) {
      const knee=base.clone().lerp(elbow,.45).add(dir(a+1.57,.36*Math.sin(2.61*i),.26*Math.sin(i*4.37)));
      line(base,knee,w*1.18,w*1.07);line(knee,elbow,w*1.07,w*.86);
    } else line(base,elbow,w*1.18,w*.86);
    line(elbow,bend,w*.87,w*.63);line(bend,end,w*.62,w*.27);
    if(oak&&i<8){
      for(let j=0;j<4;j++)drop(elbow.clone().lerp(bend,r()),a+1.5*j,.83+r()*1.44,.79+.3*r());
    }
    if(banyan&&i<9){
      // Aerial roots grow in a curtain. A few turn into load-bearing
      // columns as others wind around them or dry up short of the ground.
      const anchor=elbow.clone().lerp(bend,.09+r()*.82);
      const rooted=i===1||i===3||i===6||i===8;
      const foot=anchor.clone().add(dir(a+1.35,r()*.7-.35));
      foot.y=-.14;
      const R=rooted?.118+r()*.085:0;
      for(let j=0;j<7;j++){
        const prop=rooted&&!j;
        const span=prop?1:r()**.68*(rooted?.76:.68)+.18;
        const angle=r()*TAU, radius=prop?0:R*(.66+r()*.71)+r()*.165;
        const w=prop?R:.006+.025*r()**2;
        const roll=(r()-.5)*5.8;
        const from=anchor.clone().lerp(r()<.5?elbow:bend,prop?0:r()*.53);
        let prev=from,prevR=w*1.5;
        for(let q=1;q<=5;q++){
          const f=q*.2;
          const next=anchor.clone().lerp(foot,f*span).add(dir(angle+roll*f,
            radius*(.92+.21*Math.cos(q)),0));
          next.lerp(from,Math.max(0,1-f*3)*.57);
          next.add(dir(a+3,.077*Math.sin(f*7)*span));
          const width=w*(prop?.89+.97*f**7:1-.79*f);
          line(prev,next,prevR,width,1,.76);prev=next;prevR=width;
        }
        if(prop)for(let k=0;k<5;k++){
          const toe=foot.clone().add(dir(a+1.26*k,.4+r()*.41,.035));
          line(foot.clone().add(V(0,.47,0)),toe,w*.83,.034,1,.66);
        }
      }
    }
    // Forks split outwards rather than converging into a spherical crown.
    const forks=cypress?3:5;
    for(let j=0;j<forks;j++){
      const s=j%2?1:-1;
      const stem=j<2?elbow.clone().lerp(bend,.6):j<4?bend:end;
      const yaw=a+s*(.42+r()*.86)*(j===4?.34:1);
      const reach=span*(.22+r()*.19);
      const b=stem.clone().add(dir(yaw,reach*.41,.22+r()*.54));
      const p=b.clone().add(dir(yaw+.48*r()-.24,reach*.59,(r()-.2)*.73));
      line(stem,b,w*.43,w*.22,1);line(b,p,w*.24,w*.077,1);
      // Protected seed chambers hang below the feathery sprays. Their
      // thin light-emitting membranes are exposed only between the ribs.
      if(k===2&&j<2&&t<.85)fruit.push({at:p,len:.85+r()*1.31,radius:.096+.059*r(),roll:r()*TAU});
      // Dense overlapping sprays form broad crowns around the scaffold.
      // Leaves at the skirt hang below the twig tips while upper shoots
      // fill the space above the main forks.
      const n=cypress?6:oak?13:banyan?12:10;
      for(let m=0;m<n;m++){
        const az=m*2.4+yaw;
        const size=(cypress?1.57:stilt?1.28:oak?1.66:1.47)*(.71+.43*r());
        const angle=cypress?-.27+1.54*r():
          Math.asin(-.74+1.69*(m+.82*r())/n)+.2*t;
        const v=dir(az,size*Math.cos(angle),size*Math.sin(angle));
        const u=dir(az+Math.PI*.5,size*(.48+.16*r()),size*(r()-.5)*.67);
        const shade=C(leaf,(.49+t*.65)*(.73+.57*r()));
        const base=m%4===0?b:(m%4===1?b.clone().lerp(p,.5):p);
        sprays.push({base,u,v,tile:1+k,shade});
      }
    }
  }
  return {branches,sprays,fruit,bark:k?6+k:0};
}

// Transport one ring frame along each fork. Shared rings hide the open
// cylinder ends that can otherwise show through the crotch of a branch.
function woodyPath(f,path,bark) {
  const pts=[path[0].a,...path.map(p=>p.b)];
  const {color,w}=path[0];
  const radii=[w,...path.map(({v})=>v)];
  const n=w>.26?13:w>.073?8:5;
  const curve=new T.CatmullRomCurve3(pts);
  const steps=path.length*(w>.065?3:1);
  const up=V(0,1,0);
  let x;
  for(let j=0;j<=steps;j++){
    const t=j/steps, u=t*path.length, k=Math.min(path.length-1,Math.floor(u));
    const p=curve.getPoint(t), tangent=curve.getTangent(t);
    let R=radii[k]+(radii[k+1]-radii[k])*(u-k);
    if(!j)p.addScaledVector(tangent,-w*.46);
    if(!x)x=V().crossVectors(tangent,Math.abs(tangent.y)>.91?V(0,0,1):up);
    x.addScaledVector(tangent,-x.dot(tangent)).normalize();
    const y=V().crossVectors(x,tangent);
    for(let i=0;i<=n;i++){
      const phi=i*TAU/n;
      const ridge=.081*Math.sin(5*phi+u*.39)+.063*Math.cos(phi*3-u*.9);
      const d=R*(1+ridge);
      const vertex=p.clone().addScaledVector(x,d*Math.cos(phi)).addScaledVector(y,d*Math.sin(phi));
      const shade=color.clone().multiplyScalar((.66+.34*Math.min(1,p.y))*(.84+ridge*1.37+.12*t));
      // Mirror the bark along long limbs instead of stretching the entire
      // atlas tile across an eight-metre fork.
      const m=f.point(vertex,shade,bark,i/n,w>.073?1-Math.abs(j*.5%2-1):t);
      if(j&&i)f.face(m-n-2,m-1,m,m-n-1);
    }
  }
}
function seedLantern(f,{at,len,radius,roll},lod) {
  const x=at.clone().add(dir(roll,.17,-len));
  const tip=x.clone().add(dir(roll+.77,radius*.23,-radius*(3.51+.54*Math.sin(roll*4))));
  if(lod){
    const n=f.flex.length;
    f.ball(x.clone().lerp(tip,.49),radius,radius*1.9,radius,0xeab272,11,4,2);
    f.glow(n,.67,1);
    return;
  }
  const mid=at.clone().lerp(x,.46).add(dir(roll,.046,-.037));
  f.tube(at,mid,.022,.014,0x7f8650,0,4);f.tube(mid,x,.015,.012,0x9ba263,0,4);
  const center=t=>x.clone().lerp(tip,t);
  const rib=(a,t,s)=>center(t).add(dir(a+.42*t,radius*s*Math.sin(Math.PI*t)**.68*(.71+.53*t)));
  const ripeness=.72+.29*Math.cos(roll*7);
  for(let i=0;i<5;i++){
    const a=i*TAU/5+roll,b=a+TAU/5;
    for(let j=0;j<=8;j++){
      const t=j/8;
      for(let k=0;k<3;k++){
        const s=k===1?1.035:.972;
        const v=f.point(rib(a+(b-a)*k*.5,t,s),0xffd288,11,k*.5,1-t);
        f.glow(v,.2+ripeness*(.37+.41*(k%2))*Math.sin(Math.PI*t)**1.3,1);
        if(j&&k)f.face(v-4,v-3,v,v-1);
      }
    }
    for(let j=0;j<8;j++){
      const u=j/8,v=(j+1)/8;
      f.quad(rib(a-.051,u,1.015),rib(a+.051,u,1.015),rib(a+.051,v,1.015),rib(a-.051,v,1.015),0x886138,0);
    }
    const base=rib(a,.15,1.09);
    const petal=x.clone().add(dir(a,radius*1.6,-radius*.39));
    const edge=dir(a+1.57,.039);
    f.quad(x,base.clone().sub(edge),petal,base.add(edge),0x839458,0);
  }
  for(let j=0;j<3;j++){
    const p=tip.clone().add(dir(roll+j*2.4,.011+j*.013,-.04-.036*j));
    f.tube(tip,p,.007,.002,0x73533c,0,3);
  }
}

function model(plant,lod) {
  const f=new Form();
  const list=plant.branches;
  for(let j=0;j<list.length;j++){
    const {a,b,w,v,lod:detail,color}=list[j];
    if(lod&&detail)continue;
    if(lod||w<.035){f.tube(a,b,w,v,color,plant.bark,4);continue;}
    const path=[list[j]];
    while(j+1<list.length&&list[j].b.distanceToSquared(list[j+1].a)<1e-7)path.push(list[++j]);
    woodyPath(f,path,plant.bark);
  }
  for(let i=0;i<plant.fruit.length;i++)if(!lod||i%2===0)seedLantern(f,plant.fruit[i],lod);
  for(let i=0;i<plant.sprays.length;i++){
    const {base,u,v,tile,shade}=plant.sprays[i];
    if(lod&&i%5)continue;
    const m=lod?1.52:1;
    const side=u.clone().multiplyScalar(m);
    const p=base.clone().addScaledVector(v,1-m),q=base.clone().addScaledVector(v,1.07);
    const l=p.clone().sub(side),r=p.clone().add(side);
    if(tile===6)f.quad(q.clone().sub(side),q.clone().add(side),r,l,shade,tile,.13);
    else if(lod)f.quad(l,r,q.clone().add(side),q.clone().sub(side),shade,tile,.34);
    else {
      // Turn the tip away from the base so sprays do not disappear edge-on.
      const m=p.clone().lerp(q,.56);
      const bend=(i%2?1:-1)*(.11+.057*Math.sin(i*3.7));
      m.addScaledVector(V().crossVectors(side,v).normalize(),bend);
      const j=f.point(l,shade,tile,0,0);
      f.point(r,shade,tile,1,0);
      f.point(m.clone().add(side),shade,tile,1,.56,.16);
      f.point(m.clone().sub(side),shade,tile,0,.56,.16);
      f.point(q.clone().sub(side),shade,tile,0,1,.34);
      f.point(q.clone().add(side),shade,tile,1,1,.34);
      f.face(j,j+1,j+2,j+3);f.face(j+3,j+2,j+5,j+4);
        if(tile<=3&&i%5===0){
          const start=m.clone().lerp(q,.718);
          for(const s of [-1,1]){
            const end=start.clone().addScaledVector(v,.093).addScaledVector(side,s*.219);
            end.y+=.074*Math.sin(i*3.64);
            const mid=start.clone().lerp(end,.49);
            const edge=V().crossVectors(end.clone().sub(start),V(.29,1,.13)).normalize().multiplyScalar(tile===2?.049:.034);
            const ridge=mid.clone();ridge.y+=.014;
            const a=f.point(start,shade,12,.5,0,.25);
            f.point(mid.clone().add(edge),shade,12,1,.5,.28);
            f.point(ridge,shade,12,.5,.5,.29);
            f.point(mid.clone().sub(edge),shade,12,0,.5,.28);
            f.point(end,shade,12,.5,1,.344);
            f.face(a,a+1,a+2);f.face(a,a+2,a+3);f.face(a+2,a+1,a+4);f.face(a+3,a+2,a+4);
          }
        }
    }
  }
  return f.geometry();
}


function impostors(game,plants,source){
  // Prepare small colour-correct premultiplied sprites for the card painter.
  const tips=new Map();
  function leaf(tile,color) {
    const gain=Math.round(color.g*13);
    const key=tile*100+gain;
    if(tips.has(key))return tips.get(key);
    const c=document.createElement('canvas');c.width=c.height=112;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(source,(tile%4)*384,Math.floor(tile/4)*384,384,384,0,0,112,112);
    const pixels=ctx.getImageData(0,0,112,112),data=pixels.data;
    const tint=color.clone().convertLinearToSRGB();
    for(let i=0;i<data.length;i+=4){data[i]*=tint.r;data[i+1]*=tint.g;data[i+2]*=tint.b;}
    ctx.putImageData(pixels,0,0);
    tips.set(key,c);return c;
  }
  const tex=atlas(8,(ctx,id)=>{
    const top=id>=40,kind=top?id-40:Math.floor(id/8),plant=plants[kind];if(!plant)return;
    const a=top?0:id*TAU/8,c=Math.cos(a),s=Math.sin(a),m=480/profiles[kind][6];
    const right=v=>m*(c*v.x-s*v.z);
    const down=v=>top?m*v.z:-m*v.y;
    const y=v=>(top?256:496)+down(v);
    const depth=v=>top?v.y:s*v.x+c*v.z;
    const list=[];
    for(const b of plant.branches)if(b.w>.039)list.push({b,z:depth(b.b)});
    for(const p of plant.sprays)list.push({p,z:depth(p.base)+.46*depth(p.v)});
    list.sort((a,b)=>a.z-b.z);
    ctx.lineCap='round';
    for(const {b,p} of list) {
      if(b){
        stroke(ctx,'#'+b.color.getHexString(),m*(b.w+b.v),
          256+right(b.a),y(b.a),256+right(b.b),y(b.b));
      }else{
        const {base,u,v,tile,shade}=p;
        const left=256+right(base)-right(u),bottom=y(base)-down(u);
        ctx.save();
        ctx.transform(2*right(u),2*down(u),-right(v),-down(v),left+right(v),bottom+down(v));
        ctx.drawImage(leaf(tile,shade),0,0,1,1);ctx.restore();
      }
    }
  },256);
  const u=game.uniforms;
  const mat=new T.ShaderMaterial({name:'Estuary tree elevations',alphaToCoverage:true,uniforms:{map:{value:tex},
    sun:u.uSunColor,sky:u.uSkyAmbient,haze:u.uFogColor,density:u.uFogDensity,light:u.uSunDir},
    vertexShader:`
      attribute float fade,canopyY;
      varying vec2 vUv;
      varying vec3 atmosphere;
      uniform vec3 light;
      void main(){
        vec3 eye=cameraPosition-instanceMatrix[3].xyz;
        vec2 into=vec2(dot(instanceMatrix[0].xz,eye.xz),dot(instanceMatrix[2].xz,eye.xz));
        into=length(into)>.001?normalize(into):vec2(0.,1.);
        float slice=mod(floor(atan(into.x,into.y)*1.27323954+.5),8.);
        vec2 right=vec2(into.y,-into.x);
        vec3 world=(instanceMatrix*vec4(position.x*right.x,position.y,position.x*right.y,1.)).xyz;
        vUv=uv+vec2(slice*.125,0.);
        // Use a plan projection for steep flight views. A vertical card
        // projects to a line when looking straight down on a tree.
        if(eye.y>.72*length(eye)){
          float kind=floor((1.-uv.y)*8.);
          float center=abs(position.x)*.9375;
          world=(instanceMatrix*vec4(position.x,canopyY,center-position.y,1.)).xyz;
          vUv=uv+vec2(kind,kind-5.)*.125;
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        atmosphere=vec3(length(eye),fade,dot(normalize(eye),light));
      }`,
    fragmentShader:`
      uniform sampler2D map;
      uniform vec3 sun,sky,haze,light;
      uniform float density;
      varying vec2 vUv;
      varying vec3 atmosphere;
      void main(){
        vec4 c=texture2D(map,vUv);
        float coverage=smoothstep(.246,.25+fwidth(c.a),c.a);
        if(coverage==0.)discard;
        c.rgb/=max(.52,c.a);
        float f=atmosphere.y;
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(f>=0.?noise>f:noise< -f)discard;
        vec3 tint=c.rgb*(sky*.62+sun*(.065+.12*max(0.,light.y)+.066*atmosphere.z));
        float h=1.-exp(-density*atmosphere.x);
        gl_FragColor=vec4(mix(tint,haze,h),coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  game.render.prepareMaterial(mat,{wetness:false,key:'nature-elevations'});
  return mat;
}
function billboard(k){
  const width=profiles[k][6]*512/480;
  const quad=new T.PlaneGeometry(width,width).translate(0,width*(.5-16/512),0);
  const uv=quad.attributes.uv;
  quad.setAttribute('canopyY',new T.Float32BufferAttribute(new Float32Array(4).fill(profiles[k][1]*.84),1));
  for(let i=0;i<uv.count;i++)uv.setXY(i,(.009+uv.getX(i)*.982)/8,1-(k+.991-uv.getY(i)*.982)/8);
  quad.computeBoundingSphere();
  return quad;
}

export function treeLibrary(game,g) {
  const tex=treeAtlas(game.rng('canopy:leaves'));
  const mat=surface(game,tex,'branch',.29);
  const plants=profiles.map((_,k)=>skeleton(k,game.rng('canopy:shape:'+k)));
  const far=impostors(game,plants,tex.image);
  for(let k=0;k<plants.length;k++)g.species('tree'+k,[
    [model(plants[k],0),mat,39,true,46],
    [model(plants[k],1),mat,137,false,224],
    [billboard(k),far,1150,false,4700]]);
}
