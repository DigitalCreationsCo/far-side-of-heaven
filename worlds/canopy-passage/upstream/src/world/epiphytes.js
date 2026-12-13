import * as THREE from 'three';
import { canvas2d, canvasTexture, noiseField, randomStream } from '../procedural.js';
import { pathX } from './trail.js';

const tau=Math.PI*2;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
function leafSkin() {
  const w=128,h=224,ctx=canvas2d(w*4,h*2),normal=canvas2d(w*4,h*2),rnd=randomStream(6371);
  const colors=[[77,98,51],[67,89,55],[91,105,58],[59,82,47],[82,99,61],[94,92,56],[96,72,45],[129,108,63]];
  const noise=noiseField(6688);
  const pixels=ctx.createImageData(w*4,h*2),bumps=normal.createImageData(w*4,h*2);
  for(let y=0;y<h*2;y++)for(let x=0;x<w*4;x++){
    const tile=Math.floor(x/w)+Math.floor(y/h)*4,u=x%w/w,v=y%h/h,i=(y*w*4+x)*4;
    const mott=noise(u,v,8)*.4+noise(u,v,20)*.4+noise(u,v,52)*.2;
    const rib=(Math.abs(u-.5)<.012*(1-.70*v))?1:0;
    const vertical=Math.sin(u*132+2*Math.sin(v*18+tile))*.55+Math.sin(u*272+v*29)*.45;
    const vein=(1-Math.min(1,Math.abs(Math.sin(v*112-Math.abs(u-.5)*7)) *3))*(1-Math.abs(u-.5));
    const l=(mott-.5)*27+(rnd()-.5)*6+vertical*3+vein*5+rib*21-Math.pow(Math.abs(2*u-1),3)*7;
    const c=colors[tile];pixels.data[i]=c[0]+l;pixels.data[i+1]=c[1]+l;pixels.data[i+2]=c[2]+l*.65;
    const b=105+vertical*12+vein*19+rib*54+mott*15;
    bumps.data[i]=bumps.data[i+1]=bumps.data[i+2]=b;
    pixels.data[i+3]=bumps.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);normal.putImageData(bumps,0,0);
  for(let tile=0;tile<8;tile++){
    ctx.save();ctx.translate(tile%4*w,Math.floor(tile/4)*h);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    for(let i=0;i<8;i++){
      const u=rnd()<.5?rnd()*21:w-rnd()*21,v=rnd()*h,rx=1+rnd()*7,ry=.9+rnd()*4;
      ctx.fillStyle='rgba(89,62,36,.58)';ctx.beginPath();ctx.ellipse(u,v,rx*1.5,ry*1.6,.2,0,tau);ctx.fill();
      if(i%3!==0){ctx.globalCompositeOperation='destination-out';ctx.beginPath();ctx.ellipse(u,v,rx,ry,.2,0,tau);ctx.fill();ctx.globalCompositeOperation='source-over';}
    }
    ctx.restore();
  }
  return {map:canvasTexture(ctx.canvas),bumpMap:canvasTexture(normal.canvas,false)};
}

function batch(){return {pos:[],color:[],uv:[],ids:[]};}
function emit(b,p,c,u=0,v=0){
  b.pos.push(p.x,p.y,p.z);b.color.push(...c);b.uv.push(u,v);
}
function finalize(b,m,scene,name){
  if(!b.pos.length)return;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(b.color,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));g.setIndex(b.ids);
  g.computeVertexNormals();g.computeBoundingSphere();
  const obj=new THREE.Mesh(g,m);obj.name=name;obj.receiveShadow=obj.castShadow=true;scene.add(obj);
}
function stem(batch,points,r,c) {
  const first=batch.pos.length/3,n=6;
  for(let j=0;j<points.length;j++){
    const d=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
    const side=V(0,0,1).cross(d).normalize(),up=d.clone().cross(side);
    for(let i=0;i<n;i++){
      const a=tau*i/n,p=points[j].clone().addScaledVector(side,r[j]*Math.cos(a)).addScaledVector(up,r[j]*Math.sin(a));
      emit(batch,p,c,i/n,j*.4);
      if(j){const b=first+(j-1)*n+i,e=first+(j-1)*n+(i+1)%n;batch.ids.push(b,e,b+n,e,e+n,b+n);}
    }
  }
}
function blade(b,base,angle,length,width,lift,drop,style,tile,rnd) {
  const first=b.pos.length/3,steps=14, seed=rnd()*tau;
  const outward=V(Math.cos(angle),0,Math.sin(angle)),across=V(-outward.z,0,outward.x);
  const curl=(rnd()-.5)*.28,surface=.70+rnd()*.33;
  for(let j=0;j<=steps;j++){
    const t=j/steps,reach=style==='heart'?.93*t:t**1.12;
    const center=base.clone().addScaledVector(outward,reach*length).addScaledVector(across,Math.sin(Math.PI*t)*curl*length);
    center.y+=length*(lift*Math.sin(t*Math.PI*.72)-drop*t*t);
    const broad=style==='heart'?Math.sin(Math.PI*(t*.97+.02))**.77*(1.75-1.4*t):
      Math.sin(Math.PI*t)**.52*(.71+.36*Math.sin(t*2.6));
    const w=width*(.009+broad);
    for(let k=-2;k<=2;k++){
      const f=k*.5,edge=Math.abs(f),ruffle=(.045+.14*t)*Math.sin(t*(style==='heart'?17:39)+seed+f*2);
      const p=center.clone().addScaledVector(across,w*f*(1+edge*ruffle));
      p.y+=w*(.12*(1-edge)-.25*edge*edge+edge*Math.sin(t*31+f*3+seed)*.10+f*Math.sin(t*4+seed)*.22);
      if(style==='heart' && j<=2)p.addScaledVector(outward,-length*.20*edge*Math.max(0,1-t*7));
      const val=surface*(.76+.23*t+.06*Math.sin(t*4+seed))*(1-.10*edge);
      emit(b,p,[val,val*(.99+.015*t),val*.97],(tile%4+.014+(.972*(f+1)*.5))/4,
        1-(Math.floor(tile/4)+.012+(1-t)*.976)/2);
      if(j&&k>-2){const a=first+(j-1)*5+k+1;b.ids.push(a,a+1,a+5,a+1,a+6,a+5);}
    }
  }
}
function trunkAt(tree,h) {
  const pts=tree.spine;
  let k=1;while(k<pts.length-1 && pts[k].y<tree.y+h)k++;
  const a=pts[k-1],b=pts[k],f=THREE.MathUtils.clamp((tree.y+h-a.y)/Math.max(.01,b.y-a.y),0,1);
  return {p:V(a.x,a.y,a.z).lerp(V(b.x,b.y,b.z),f),r:THREE.MathUtils.lerp(a.r,b.r,f)};
}

export function buildEpiphytes(scene,forest) {
  const rnd=randomStream(57493),skins=leafSkin();
  const leafMat=new THREE.MeshStandardMaterial({...skins,side:THREE.DoubleSide,alphaTest:.46,vertexColors:true,roughness:.53,bumpScale:.0045});
  const fibreMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83});
  const bins=Array.from({length:7},()=>({blades:batch(),sticks:batch()}));
  for(const tree of forest.trees) {
    const {x,z,radius,height}=tree,s=-z,near=Math.abs(x-pathX(s))<11;
    if(!tree.spine||radius<.18||!near||rnd()<.24)continue;
    const section=bins[THREE.MathUtils.clamp(Math.floor((s+26)/23),0,6)];
    const {blades,sticks}=section;
    if(radius>.29&&rnd()<.69){
      const levels=rnd()<.21?2:1;
      for(let n=0;n<levels;n++){
        const h=Math.min(height*.52,1.35+rnd()**1.6*4.7+n*1.3),angle=Math.atan2(-.9+(rnd()-.5)*1.5,pathX(s)-x)+(rnd()-.5)*1.75;
        const at=trunkAt(tree,h),outward=V(Math.cos(angle),0,Math.sin(angle)),origin=at.p.addScaledVector(outward,at.r*.96);
        const span=.32+rnd()*.45,nt=11+Math.floor(rnd()*11),hue=Math.floor(rnd()*4);
        for(let j=0;j<nt;j++){
          const turn=angle+(j*.618034%1-.5)*Math.PI*1.57+(rnd()-.5)*.18;
          const l=span*(.49+.73*rnd()),base=origin.clone().add(V((rnd()-.5)*.07,-.08+rnd()*.12,(rnd()-.5)*.07));
          const dry=j<3;
          blade(blades,base,turn,l,l*(.055+rnd()*.047),dry?.17:.66+rnd()*.50,dry?.95:.30+rnd()*.49,
            'strap',dry?6+Math.floor(rnd()*2):(rnd()<.36?(hue+1)%5:hue),rnd);
        }
        for(let j=0;j<11;j++){
          const p=origin.clone().add(V((rnd()-.5)*.16,(rnd()-.5)*.08,(rnd()-.5)*.16));
          const q=p.clone().addScaledVector(outward,.02+.04*rnd());q.y-=.05+rnd()*.08;
          const end=q.clone().addScaledVector(outward,-.035);end.y-=.07+rnd()*.08;
          stem(sticks,[p,q,end],[.008,.0064,.0015],[.091,.063,.036]);
        }
      }
    }
    if(rnd()>.68)continue;
    const maxH=Math.min(height*.51,2.1+rnd()*4.8),phase=Math.atan2(-.6,pathX(s)-x)+(rnd()-.5)*1.6;
    const nodes=[],total=Math.floor(maxH/.23),hue=Math.floor(rnd()*4);
    for(let j=0;j<=total;j++){
      const h=j/total*maxH,at=trunkAt(tree,h),a=phase+.37*Math.sin(h*1.6+phase)+h*.21;
      const normal=V(Math.cos(a),0,Math.sin(a));
      const p=at.p.clone().addScaledVector(normal,at.r*1.02+.025);
      nodes.push(p);
      if(j>1&&j<total && rnd()>.19){
        const turn=a+(j%2?1:-1)*(.57+rnd()*.70),l=.15+rnd()*.16+h*.012;
        const tip=p.clone().add(V(Math.cos(turn)*l*.39,.09+l*.12,Math.sin(turn)*l*.39));
        stem(sticks,[p,p.clone().lerp(tip,.47).add(V(0,.018,0)),tip],[.005,.004,.003],[.075,.109,.040]);
        blade(blades,tip,turn,l,l*(.26+rnd()*.12),.18+rnd()*.18,.58+rnd()*.38,'heart',rnd()<.84?hue:5,rnd);
        if(j%4===1){
          const tip=p.clone().addScaledVector(normal,.035);tip.y-=.32+rnd()*.36;
          stem(sticks,[p,p.clone().lerp(tip,.45).addScaledVector(normal,.03),tip],[.0026,.0017,.0008],[.108,.077,.044]);
        }
      }
    }
    stem(sticks,nodes,nodes.map((_,j)=>.014*(1-.60*j/total)),[.105,.124,.067]);
  }
  for(const bin of bins){
    finalize(bin.blades,leafMat,scene,'Bird’s-nest ferns and climbing aroids');
    finalize(bin.sticks,fibreMat,scene,'Clasping roots and petioles');
  }
}
