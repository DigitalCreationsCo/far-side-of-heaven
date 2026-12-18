import * as T from 'three';
import {Form,V,C,dir,TAU} from './mesh.js';
import {sandHeight} from './strand.js';

// Washed-up sargassum. Branching ribbons, bladders and small ochre blades
// replace the low-tide decal within walking distance.
export function weedCluster(r) {
  const f=new Form();
  for(let j=0;j<12;j++){
    let p=V((r()-.5)*.87,.002,(r()-.5)*.51);
    let a=r()*TAU;
    const color=[0x745024,0x694125,0x766125,0x9e6831,0x694c2c][j%5];
    for(let i=0;i<9;i++){
      a+=(r()-.5)*1.58;
      const q=p.clone().add(dir(a,.031+r()*.064));
      q.y=.008+r()*.026;
      const n=dir(a+1.57,.005);
      f.quad(p.clone().sub(n),p.clone().add(n),q.clone().add(n),q.clone().sub(n),C(color,.5),0);
      for(const s of [-1,1]){
        const o=q.clone().add(dir(a+s*.95,.012,.004));
        const w=dir(a+s*.95+1.57,.006+r()*.008);
        const tip=q.clone().add(dir(a+s*(.57+r()*.74),.026+.051*r(),r()*.03-.012));
        const base=f.point(q,C(color,.61),0,.5,0);
        f.point(o.clone().add(w),color,0,1,.5);
        f.point(tip,C(color,1.19),0,.5,1);
        f.point(o.clone().sub(w),color,0,0,.5);f.face(base,base+1,base+2,base+3);
      }
      if(r()<.31)f.ball(q,.012,.011,.013,0xb18139,0,4,2);
      p=q;
    }
  }
  return f.geometry();
}

function beachcombing(r) {
  const f=new Form();
  for(let j=0;j<19;j++){
    const a=r()*TAU,s=.009+r()**2*.038;
    const p=dir(a,1.38*r(),.002);
    const col=[0xe9dfc0,0xc78c5e,0xffedcc,0xbba681,0xdfab94][j%5];
    const base=f.point(p,col,0,0,0);
    const width=.6+r()*1.77;
    for(let i=0;i<=8;i++){
      const phi=a+width*(i/8-.5),h=i%2?.17:.43;
      const ridge=p.clone().add(dir(phi,s*.61,s*h));
      const edge=p.clone().add(dir(phi,s*(.85+.16*r()),s*.05));
      const k=f.point(ridge,C(col,i%2?.77:1.26),0,.58,i/8);
      f.point(edge,col,0,1,i/8);
      if(i){f.face(base,k-2,k);f.face(k-2,k-1,k+1,k);}
    }
  }
  return f.geometry();
}
function driftwood(r) {
  const f=new Form();
  for(let j=0;j<3;j++){
    const a=TAU*r(),rad=.008+r()*.014;
    const p=dir(a,r()*.48,rad*.48);
    const q=p.clone().add(dir(a+.28*r(),.09+r()*.26,rad*.6));
    const end=q.clone().add(dir(a-.36,.1+r()*.17,-.008));
    const col=j%2?0xac8c66:0x89623f;
    f.tube(p,q,rad*1.23,rad,col,1,6,true);
    f.tube(q,end,rad,.006,col,1,6,true);
    f.tube(q,q.clone().add(dir(a+1.18,.07,r()*.055)),rad*.64,.004,col,1,5,true);
  }
  return f.geometry();
}
export function flotsam(game,g,mat) {
  const r=game.rng('strand:shells');
  const city=game.city;
  const sand=(x,z)=>sandHeight(city,x,z);
  g.species('shells',[[beachcombing(r),mat,13,true,120]]);
  g.species('flotsam',[[driftwood(r),mat,30,true,60]]);
  for(let z=-1480;z<1480;z+=2.7){
    const shore=city.shoreX(z);
    for(let j=0;j<7;j++){
      const Z=z+r()*2.36,x=shore-5-r()**1.74*29;
      const s=.55+r()*.69;
      g.add('shells',x,sand(x,Z)+.003,Z,r()*TAU,s,1,s,sand);
    }
    if(r()<.41) {
      const x=shore-6-r()*2.87;
      g.add('flotsam',x,sand(x,z)+.004,z,r()*TAU,.53+r()*.83,1,.89,sand);
    }
  }
}

export function windRipples(game,root,ripple) {
  const city=game.city;
  if(!city)return;
  const pos=[],idx=[],dune=[];
  const steps=[-58,-50,-42,-34,-26,-19,-13,-9,-6,-4];
  for(let z=-1480;z<=1480;z+=8){
    for(const d of steps) {
      const x=city.shoreX(z)+d,n=pos.length/3;
      pos.push(x,city.groundHeight(x,z)-.002,z);dune.push(d);
      if(d!==-58&&z!==-1480)idx.push(n-11,n-1,n,n-11,n,n-10);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('crossShore',new T.Float32BufferAttribute(dune,1));
  geometry.setIndex(idx);
  const mat=new T.ShaderMaterial({
    uniforms:{ripple,sun:game.uniforms.uSunDir,rain:game.uniforms.uRain},
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.ZeroFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,toneMapped:false,
    vertexShader:`
      attribute float crossShore;
      varying vec3 p;
      void main(){
        p=vec3(position.xz,crossShore);
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D ripple;
      uniform vec3 sun;
      uniform float rain;
      varying vec3 p;
      void main(){
        float d=length(cameraPosition.xz-p.xy);
        vec2 uv=mat2(.89,.45,-.45,.89)*p.xy;
        vec4 drift=texture2D(ripple,p.xy*.074);
        float bed=texture2D(ripple,uv*vec2(.34,.12)).a;
        float grain=texture2D(ripple,p.xy*2.476).a;
        float wave=uv.x*41.+4.51*drift.a+2.54*bed+1.91*sin(uv.y*1.85+uv.x*.86);
        float relief=sin(wave)+.4*sin(wave*2.+.39)+.15*sin(3.*wave+.21);
        float mask=smoothstep(.24,.67,drift.a+.26*(bed-.5))*(1.-smoothstep(6.,22.,d));
        mask*=smoothstep(-58.,-42.,p.z)*(1.-smoothstep(-8.,-4.,p.z));
        float shading=.054*relief*(.59-.63*sun.x)+.069*(grain-.5);
        gl_FragColor=vec4(vec3(1.+mask*shading*(1.-.49*rain)),1.);
      }`
  });
  game.render.prepareMaterial(mat,{wetness:false,key:'wind-ripples'});
  const mesh=new T.Mesh(geometry,mat);mesh.name='Dry sand ripples';mesh.userData.shadow='none';
  root.add(mesh);
  game.onBeforeRender(()=>{
    const p=game.camera.position;
    mesh.visible=p.x>1140&&p.x<1320&&p.y<29;
    if(mesh.visible)geometry.setDrawRange(Math.max(0,Math.floor((p.z+1480)/8)-4)*54,9*54);
  });
}
