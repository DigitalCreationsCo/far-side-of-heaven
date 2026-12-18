import * as T from 'three';
import { footfalls } from './footfalls.js';
import { flash,planktonMap } from './plankton.js';

// Footprints encode the asymmetric heel, ball, arch and five toe depressions
// in metres. Store height and gradient together for filtering at grazing angles.
function imprint(r) {
  const w=192,h=8*172;
  const texels=new Uint8Array(w*h*4), heights=new Float32Array(w*h);
  const stride=.59;
  const walkers=Array.from({length:6},()=>[r()*.024-.012,r()*.051-.025,r()*.14+.02]);
  const mark=(x,z)=>{
    const i=Math.floor(z/stride),s=i%2===0?1:-1;
    const shoe=i>=6;
    const [dx,dz,turn]=shoe?[0,0,0]:walkers[i];
    z=z-stride*(i+.5)+dz;x=x*s-(shoe?0:.097)+dx-turn*z;
    x+=.0018*Math.sin(z*293+Math.sin(x*102))+.0015*(r()-.5);
    z+=.0015*Math.sin(x*227+Math.cos(z*53));
    const ellipse=(cx,cz,a,b)=>Math.hypot((x-cx)/a,(z-cz)/b)-1;
    function merge(a,b,k) {
      const t=Math.max(0,1-Math.abs(a-b)/k);
      return Math.min(a,b)-t*t*k*.25;
    }
    if(shoe){
      const heel=ellipse(.004,-.088,.049,.064);
      const ball=ellipse(.002,.044,.058,.101);
      const waist=ellipse(.016,-.033,.035,.069);
      const d=merge(merge(heel,waist,.45),ball,.57);
      const edge=.0042*Math.exp(-(((d-.1)*4.2)**2));
      const tread=.0043*Math.tanh(3.5*Math.cos(287*(z-.49*Math.abs(x))));
      return edge-(.5-.5*Math.tanh(5*(d+.06)))*(.015+tread+.0024*(r()-.5));
    }
    const heel=ellipse(.005,-.087,.036,.044);
    const outer=ellipse(.024,-.026,.022,.075);
    const ball=ellipse(-.003,.045+x*.13,.054,.043);
    const arch=merge(merge(heel,outer,.64),ball,.63);
    let toes=2;
    for(let j=0;j<5;j++)toes=Math.min(toes,ellipse(-.041+.024*j,.116-j*j*.00245,.014-.00148*j,.019-j*.00265));
    const d=Math.min(arch,toes),rim=arch<toes?1:.5;
    const cut=.5-.5*Math.tanh(4.4*(d+.14));
    const lip=.006*rim*Math.exp(-(((d-.16)*3.3)**2));
    const depth=(.012+.009*Math.max(0,-heel)+.007*Math.max(0,-ball))*rim;
    return lip-cut*depth+.0027*(r()-.5)*Math.exp(-d*d*2.4);
  };
  for(let j=0,n=0;j<h;j++)for(let i=0;i<w;i++,n++)
    heights[n]=mark(((i+.5)/w-.5)*.68,(j+.5)/h*4.72);
  for(let i=w;i<heights.length-w;i++){
    const dx=(heights[i+1]-heights[i-1])*w/1.36,dz=(heights[i+w]-heights[i-w])*h/9.44;
    const bound=v=>Math.round(Math.min(255,Math.max(0,v)));
    const n=i*4;
    texels[n]=bound(128+dx*68);texels[n+1]=bound(128+dz*68);
    texels[n+2]=bound(128+heights[i]*5400);
    texels[n+3]=bound(-heights[i]*12600);
  }
  for(let i=0;i<w;i++)for(const k of [i,w*h-1-i])texels.fill(128,k*4,k*4+3);
  const tex=new T.DataTexture(texels,w,h);
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;tex.anisotropy=4;
  return tex;
}

export function beachPaths(game,g,sand,sea) {
  const ink=imprint(game.rng('wrack:wet-prints'));
  const r=game.rng('solana:morning-walk');
  function register(kind,w,d) {
    const plane=new T.PlaneGeometry(w,d,1,5).rotateX(-Math.PI/2);
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.ZeroFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,toneMapped:false,
      uniforms:{colonies:{value:planktonMap(game)},stamp:{value:ink},sun:game.uniforms.uSunDir,night:game.uniforms.uNight,clock:game.uniforms.uTime},
      vertexShader:`
        uniform vec3 sun;
        attribute float fade;
        varying vec4 q;
        varying vec2 local,ray,worldXZ;
        varying float altitude;
        void main(){
          vec4 world=instanceMatrix*vec4(position,1.);
          worldXZ=world.xz;
          gl_Position=projectionMatrix*viewMatrix*world;
          q=vec4(uv,fade,length(world.xyz-cameraPosition));
          vec3 right=normalize(instanceMatrix[0].xyz),along=normalize(instanceMatrix[2].xyz);
          local=vec2(dot(sun,right),dot(sun,along));altitude=max(.025,sun.y);
          vec3 eye=cameraPosition-world.xyz;
          ray=vec2(dot(eye,right),dot(eye,along))/max(abs(eye.y),.36);
        }`,
      fragmentShader:`
        ${kind==='afterglow'?flash:''}
        uniform sampler2D stamp;
        uniform float night,clock;
        varying vec4 q;
        varying vec2 local,ray,worldXZ;
        varying float altitude;
        void main(){
          bool fresh=abs(q.z)>1.5;
          float weight=(fresh?abs(q.z)-2.:q.z)*(1.-smoothstep(16.,40.,q.w));
          ${kind!=='raking'?`
            // Intersect the view ray with the signed sand relief, then
            // compare samples towards the sun for self-shadowing by the lip.
            const vec2 metres=vec2(1./.68,1./4.72);
            const float zero=128./255.;
            float along=1.-q.y;
            along=fresh?((q.z>0.?6.:7.)+along)*.125:along*.75;
            vec2 origin=vec2(q.x,along),uv=origin;
            for(int j=0;j<4;j++){
              float h=(texture2D(stamp,uv).b-zero)*.04722;
              uv=mix(uv,origin+ray*metres*h,.64);
            }
            vec4 p=texture2D(stamp,uv);
            vec2 slope=(p.rg-zero)*3.75;
            float shade=0.;
            for(int j=1;j<=4;j++){
              float run=.009*float(j);
              float wall=texture2D(stamp,uv+local*run*metres).b;
              shade=max(shade,smoothstep(.03,.27,wall-p.b-run*altitude*21.17));
            }
            float diff=dot(normalize(vec3(-slope,1.)),vec3(local,altitude));
            float value=(max(0.,diff)-altitude)*.66-.24*p.a-.27*shade+max(0.,p.b-zero)*.86;
            value*=.34+.66*smoothstep(.01,.18,altitude);
          `:`
            float u=q.x+.008*sin(q.y*8.+q.x*28.)+.003*sin(q.y*16.+q.x*14.);
            float ridge=cos(138.23*u);
            float breakup=smoothstep(.07,.27,min(q.x,1.-q.x))*smoothstep(.04,.17,min(q.y,1.-q.y));
            float value=breakup*(.053*ridge-.014)*(.75+.25*sin(u*14.+q.y*11.));
          `}
          ${kind==='afterglow'?`
            float pressure=pow(p.a,1.53)*(.92+.08*sin(clock*1.93+uv.y*17.));
            vec3 glow=plankton(worldXZ,pressure,night,clock*.29);
            gl_FragColor=vec4(glow*weight,1.);
          `:`gl_FragColor=vec4(vec3(clamp(1.+weight*value,.39,1.42)),1.);`}
        }`,
    });
    if(kind==='afterglow'){
      mat.blendSrc=T.OneFactor;mat.blendDst=T.OneFactor;
    }
    game.render.prepareMaterial(mat,{wetness:false,key:'nature-'+kind});
    g.species(kind,[[plane,mat,40,false,180]]);
    if(kind==='afterglow')g.types.get(kind)[0].mesh.renderOrder=9;
  }
  register('tracks',.68,3.54);
  register('raking',2.54,5.3);
  register('afterglow',.68,3.54);
  const material=name=>g.types.get(name)[0].mesh.material;
  if(sea)game.onBeforeRender(footfalls(game,g.root,sand,sea.waterMaterial('ocean').uniforms,
    material('tracks'),material('afterglow')));
  // Continual paths along the foreshore wander into the reach of the surf.
  for(let z=-1443;z<=1443;z+=3.54){
    const d=4.69+.82*Math.sin(z*.125)+.41*Math.sin(z*.28);
    const x=game.city.shoreX(z)-d;
    const yaw=Math.atan2(game.city.shoreX(z+1)-game.city.shoreX(z-1)-
      .205*Math.cos(z*.125)-.23*Math.cos(z*.28),2);
    for(const kind of ['tracks','afterglow'])g.add(kind,x,sand(x,z)+.009,z,yaw,1,1,1/Math.cos(yaw),sand);
  }
  const shore=game.city.shoreX;
  for(let start=-1470;start<1470;start+=12){
    const z=start+3.8*r(),x=shore(z)-9-r()*17;
    const angle=-.78+r()*1.56+(r()<.5?Math.PI:0),scale=.86+r()*.17;
    for(let j=0;j<6;j++){
      const X=x+Math.sin(angle)*j*3.54*scale,Z=z+Math.cos(angle)*j*3.54*scale;
      if(X>shore(Z)-6.6)break;
      g.add('tracks',X,sand(X,Z)+.012,Z,angle,scale,1,scale,sand);
    }
    // Raked laneways between umbrella rows. Small offsets break up the teeth.
    for(let j=0;j<2;j++){
      const Z=z+j*5.31,X=shore(Z)-32.5-3.26*Math.sin(Z*.041);
      g.add('raking',X,sand(X,Z)+.017,Z,(r()-.5)*.12,1,1,1,sand);
    }
    if(r()<.28)continue;
    // A second, lighter stream of tracks from the chairs towards the water.
    const theta=1.49+(r()-.5)*1.17;
    for(let j=0;j<6;j++){
      const X=shore(z)-30+j*3.54*Math.sin(theta),Z=z+j*3.54*Math.cos(theta);
      g.add('tracks',X,sand(X,Z)+.011,Z,theta,1,1,1,sand);
    }
  }
}
