import * as T from 'three';

// One low relief forging. The annular seat and polished bevel have lathed
// normals, the socket wall keeps the six planes left by a broach.
let geometry, precision, material;
function forging(N){
  const p=[],n=[],c=[],index=[];
  function ring(N,r,y,angular,k,hex=false){
    const offset=p.length/3;
    for(let i=0;i<N;i++){
      const a=2*Math.PI*i/N,t=Math.sin(a),u=Math.cos(a);
      const R=hex?r*Math.cos(Math.PI/6)/Math.cos((a+1e-6)%(Math.PI/3)-Math.PI/6):r;
      p.push(.001*R*t,.001*y,.001*R*u);
      n.push(t*Math.sin(angular),Math.cos(angular),u*Math.sin(angular));
      c.push(k*.84,k*.94,k);
    }
    return {offset,N};
  }
  function band(a,b){
    const N=a.N;
    for(let i=0;i<N;i++){
      const j=(i+1)%N;
      index.push(a.offset+i,a.offset+j,b.offset+i,b.offset+i,a.offset+j,b.offset+j);
    }
  }
  // The deep skirt follows the airfoil even at oblique tile corners.
  const lip=ring(N,13.47,1.13,.14,.38);
  if(N>12){
    const seat=ring(N,14.18,.32,1.04,.062);
    band(ring(N,14.5,-5,1.52,.016),seat);
    band(seat,lip);
    band(lip,ring(N,11.18,1.13,0,.096));
    band(ring(N,11.18,1.13,1.17,.063),ring(N,10.23,3.11,.58,.436));
    band(ring(N,10.23,3.11,.08,.208),ring(N,5.28,3.11,-.07,.233,true));
    band(ring(6,5.28,3.11,-.68,.65,true),ring(6,4.56,2.53,-1.19,.22,true));
  }else{
    band(ring(N,14.5,-5,1.52,.016),lip);
    const shoulder=ring(N,10.23,3.11,.58,.212);
    band(lip,shoulder);
    band(shoulder,ring(N,4.56,2.53,-.29,.265,true));
  }
  const floor=p.length/3;
  p.push(0,.00043,0);n.push(0,1,0);c.push(.013,.012,.01);
  for(let i=0;i<6;i++){
    const b=p.length/3;
    for(const [k,high] of [[i,1],[i+1,1],[i,0],[i+1,0]]){
      const a=Math.PI*k/3,angle=Math.PI*(i+.5)/3;
      p.push(.00456*Math.sin(a),high?.00253:.00043,.00456*Math.cos(a));
      n.push(-Math.sin(angle),.0,-Math.cos(angle));
      const f=high?.12:.011;c.push(f*.84,f*.89,f);
    }
    index.push(b,b+1,b+2,b+2,b+1,b+3,b+2,b+3,floor);
  }
  const out=new T.BufferGeometry();
  for(const [key,values] of [['position',p],['normal',n],['color',c]])out.setAttribute(key,new T.Float32BufferAttribute(values,3));
  out.setIndex(index);
  return out;
}
function oxide(){
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.735,roughness:.39});
  mat.name='Black oxide / broached socket and witness paint';
  mat.onBeforeCompile=s=>{
    const vars='varying vec3 lfStud; varying float lfPhase;\n';
    s.vertexShader=vars+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      lfStud=position*1000.;
      lfPhase=fract(dot(instanceMatrix[3].xyz,vec3(7.127,13.762,31.979)));
    `);
    s.fragmentShader=vars+`
      float stipple(vec2 p) {
        vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
        v+=dot(v,v.yzx+19.19);
        return fract((v.x+v.y)*v.z);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 d=lfStud.xz;
      float r=length(d);
      float detail=1.-smoothstep(.39,1.42,length(vViewPosition));
      float dry=0.; vec2 brush=vec2(0.);
      float paint=0.,flank=0.;
      diffuseColor.rgb*=.76+lfPhase*.31;
      if(detail>.001){
        float a=lfPhase*6.28318;
        vec2 axis=vec2(sin(a),cos(a));
        vec2 p=d+vec2(lfPhase*28.,43.*lfPhase);
        float grit=stipple(floor(p*17.21));
        float grain=stipple(floor(p*52.3));
        float lathe=sin(r*39.4+grit*.86+sin(r*103.76)*.74);
        float turned=smoothstep(.23,.89,stipple(vec2(floor(r*17.8),lfPhase)));
        float washer=smoothstep(11.,11.56,r);
        float cut=1.-smoothstep(.05,.14,abs(r-12.11));
        float score=1.-smoothstep(.03,.091,abs(r-9.44));
        float seat=1.-smoothstep(.17,.39,abs(r-11.27));
        float dent=smoothstep(.938,.99,grit)*step(.68,grain);
        float wipe=smoothstep(.47,.72,sin(p.x*1.71+p.y*.92));
        float witness=1.-smoothstep(.51,.74,abs(dot(d,axis))+.18*(grit-.5));
        paint=witness*smoothstep(7.8,8.3,dot(d,vec2(axis.y,-axis.x))+grit*.37)*
          (1.-smoothstep(12.65,13.32,r))*(1.-dent)*step(.17,grit+.2*grain)*detail;
        flank=smoothstep(.6,2.75,lfStud.y)*(1.-smoothstep(2.76,3.09,lfStud.y));
        vec3 tint=mix(vec3(.81,.87,1.),vec3(1.24,1.,.76),washer);
        tint*=1.+.165*lathe-.23*turned+.25*(grain-.5)+.31*(grit-.5)+.064*wipe;
        tint*=1.-.92*seat-.69*cut-.52*score-.7*dent;
        diffuseColor.rgb*=mix(vec3(1.),tint,detail);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.211,.025)*(.64+.38*grit),paint);
        dry=detail*(.185*(grit-.45)+.064*turned+.14*seat+.23*cut);
        brush=detail*(vec2(grain,grit)-.5)*.14+detail*vec2(.032*lathe,-.011*lathe);
      }
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+dry+.17*paint-.075*flank,.235,.68);
    `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.12,paint);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+vec3(brush,0.));
    `).replace('#include <opaque_fragment>',`
      vec3 rr=reflect(-normalize(vViewPosition),normal);
      float sky=.07+.19*max(0.,rr.y)+.39*exp(-abs(rr.y+.37*rr.x-.08)*22.);
      outgoingLight+=sky*diffuseColor.rgb*metalnessFactor*smoothstep(-.2,1.1,lfStud.y);
      #include <opaque_fragment>`);
  };
  return mat;
}
export function pins(count,inspection){
  // High segment count only on the exposed dorsal caps selected in free orbit.
  const shape=inspection?(precision??=forging(72)):(geometry??=forging(12));
  return new T.InstancedMesh(shape,material??=oxide(),count);
}
