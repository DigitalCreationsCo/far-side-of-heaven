import * as THREE from 'three';
import { canvas2d, randomStream } from '../procedural.js';
import { noise2, smoothstep } from './trail.js';

// A small height field gives the surviving ornament a real grazing-light silhouette.
// Black portions sink back into the parent stone, including the eroded joints.
function carvedVine(width,height,seed) {
  const ctx=canvas2d(width,height),rnd=randomStream(seed);
  const grey=n=>'rgb('+n+','+n+','+n+')';
  ctx.fillStyle='black';ctx.fillRect(0,0,width,height);
  ctx.translate(width*.5,height*.5);ctx.scale(height,height);
  ctx.lineCap=ctx.lineJoin='round';
  const extent=width/height*.5;
  function ridge(path,thickness,amplitude){
    for(let k=0;k<7;k++){
      const f=k/7;
      ctx.strokeStyle=grey(Math.round(amplitude*(.26+.71*Math.sqrt(f))));
      ctx.lineWidth=thickness*(1-f*.91);ctx.stroke(path);
    }
  }
  function petal(x,y,ex,ey,halfWidth,heightValue){
    const dx=ex-x,dy=ey-y,len=Math.hypot(dx,dy),sx=-dy/len,sy=dx/len;
    for(let j=0;j<8;j++){
      const t=j/8,w=halfWidth*(1-t*.81);
      const path=new Path2D();path.moveTo(x,y);
      path.bezierCurveTo(x+dx*.22+sx*w*1.38,y+dy*.22+sy*w*1.38,
        x+dx*.61+sx*w*.85,y+dy*.61+sy*w*.85,ex,ey);
      path.bezierCurveTo(x+dx*.72-sx*w*.79,y+dy*.72-sy*w*.79,
        x+dx*.28-sx*w*1.25,y+dy*.28-sy*w*1.25,x,y);path.closePath();
      ctx.fillStyle=grey(Math.floor(heightValue*(.38+.55*Math.sqrt(t))));ctx.fill(path);
    }
    const mid=new Path2D();mid.moveTo(x+dx*.13,y+dy*.13);
    mid.quadraticCurveTo(x+dx*.50+sx*halfWidth*.12,y+dy*.50+sy*halfWidth*.12,x+dx*.86,y+dy*.86);
    ctx.strokeStyle=grey(Math.round(heightValue*.47));ctx.lineWidth=.010;ctx.stroke(mid);
  }
  for(const side of [-1,1]){
    ctx.save();ctx.scale(side,1);
    const end=extent-.06;
    const vine=new Path2D();vine.moveTo(.08,.17);
    const pieces=Math.max(1,Math.round((end-.19)/.67));
    for(let i=0;i<pieces;i++){
      const a=.16+(end-.16)*i/pieces,b=.16+(end-.16)*(i+1)/pieces,span=b-a;
      vine.bezierCurveTo(a+span*.24,.31,a+span*.64,-.21,b,.025);
      const curl=new Path2D();
      curl.moveTo(a+span*.24,.13);curl.bezierCurveTo(a+span*.48,.08,a+span*.44,-.25,a+span*.24,-.25);
      curl.bezierCurveTo(a+span*.03,-.24,a+span*.09,-.045,a+span*.23,-.09);
      curl.quadraticCurveTo(a+span*.31,-.16,a+span*.22,-.185);
      ridge(curl,.043,158+rnd()*27);
      petal(a+span*.46,.06,a+span*.67,-.31,.068,163);
      petal(a+span*.57,.045,a+span*.82,.22,.056,143);
      petal(a+span*.73,-.02,a+span*.94,-.225,.055,136);
    }
    ridge(vine,.056,184);
    ctx.restore();
  }
  const endY=.25;
  for(const spread of [-1,-.65,.65,1,-.30,.30,0]){
    const span=.37+.04*(1-Math.abs(spread));
    petal(spread*.036,endY-Math.abs(spread)*.009,spread*.262,endY-span*(1-.24*Math.abs(spread)),.09,199+(1-Math.abs(spread))*32);
  }
  const base=new Path2D();base.moveTo(-.25,.17);base.bezierCurveTo(-.12,.30,.11,.30,.25,.17);ridge(base,.046,174);
  for(const sign of [-1,1]){
    const trim=new Path2D();trim.moveTo(-extent+.06,.394*sign);
    trim.bezierCurveTo(-extent*.53,.382*sign,extent*.33,.397*sign,extent-.07,.391*sign);
    ridge(trim,.037,111);
  }
  return ctx.getImageData(0,0,width,height).data;
}

export function buildReliefs(scene,sites,material) {
  if(!sites?.length)return;
  const pos=[],ids=[],uv=[],fields=[],colors=[];
  for(const [index,p] of sites.entries()){
    const w=p.width*.945,h=p.height*.88,upright=h>w*1.16;
    const long=upright?h:w,short=upright?w:h;
    const bw=Math.min(920,Math.max(256,Math.round(220*long/short))),bh=220;
    const art=carvedVine(bw,bh,2103+index*31);
    const nx=Math.min(224,Math.max(30,Math.ceil(w/.024))),ny=Math.min(166,Math.max(24,Math.ceil(h/.019)));
    const first=pos.length/3,angle=p.yaw||0,cos=Math.cos(angle),sin=Math.sin(angle);
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const u=i/nx,v=j/ny,lx=(u-.5)*w,ly=(v-.5)*h;
      const x1=THREE.MathUtils.clamp(Math.floor((upright?v:u)*bw),0,bw-1);
      const y1=THREE.MathUtils.clamp(Math.floor((upright?u:1-v)*bh),0,bh-1);
      const carving=art[(y1*bw+x1)*4]/255;
      const erosion=noise2(lx*1.63+index*3.7+4,ly*2.91+15);
      const pitting=noise2(lx*18.3+13,ly*19.9+index*11);
      const boundary=Math.min(u*w,(1-u)*w,v*h,(1-v)*h);
      const age=smoothstep(.215,.51,erosion+.10*(pitting-.5));
      const rim=smoothstep(.006,.055,boundary+(erosion-.5)*.065);
      const seam=Math.abs(lx-.22*w+ly*.47+.027*Math.sin(ly*20+index));
      const relief=(.026+.034*Math.min(1,h))*(carving**.91)*age*rim*smoothstep(.006,.025,seam);
      const depth=relief-.010+(pitting-.5)*.003;
      pos.push(p.x+lx*cos+depth*sin,p.y+ly,p.z-lx*sin+depth*cos);
      fields.push(.49,.31+.13*(1-v),.23+.07*erosion,v);
      colors.push(1,1,1);uv.push(lx,ly);
      if(i&&j){const a=first+(j-1)*(nx+1)+i-1;ids.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1);}
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('stoneData',new THREE.Float32BufferAttribute(fields,4));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(ids);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.castShadow=mesh.receiveShadow=true;mesh.name='Surviving lotus scroll relief';
  scene.add(mesh);
}
