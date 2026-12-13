import * as T from 'three';
import {rng} from './surface.js';
// A repeatable ceramic abrasion map. Scratches run with the direction of flight.
// All colour variation, tile bevels and large recess shading live on the geometry.
export function noiseMap(){
 const N=512,rand=rng(362132),a=new Uint8Array(4*N*N);
 for(let i=0;i<N*N;i++){
   a[4*i]=rand()*256;a[4*i+1]=rand()*256;a[4*i+2]=rand()*256;a[4*i+3]=0;
 }
 for(let j=0;j<805;j++){
   const y=rand()*N,x=rand()*N,f=.17+rand()*.82;
   const l=3+Math.pow(rand(),4)*91,dx=(rand()-.5)*.5;
   for(let i=0;i<l;i++){
     const id=4*((((y+i)|0)&511)*N+(((x+dx*i)|0)&511))+3;
     a[id]=Math.max(a[id],255*f*Math.sin(Math.PI*i/l)**.4*(.38+rand()*.62));
   }
 }
 const tex=new T.DataTexture(a,N,N,T.RGBAFormat);
 tex.generateMipmaps=true;tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
 return tex;
}
export function coating(damage){
 const m=new T.MeshStandardMaterial({metalness:.18,roughness:.385,vertexColors:true});
 m.name='Heat shield / porcelain enamel over sintered nickel';
 const t=noiseMap();
 m.onBeforeCompile=s=>{
  s.uniforms.scuffMap={value:t};s.uniforms.burn=damage;
  s.vertexShader='attribute vec3 patina; varying vec3 lfPos; varying vec3 lfEdge;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   lfPos=position;lfEdge=patina;`);
  s.fragmentShader='uniform sampler2D scuffMap; uniform float burn; varying vec3 lfPos; varying vec3 lfEdge;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 coord = vec2(lfPos.x+.63*lfPos.y,lfPos.z+.31*lfPos.y);
    vec4 broad=texture2D(scuffMap,coord*vec2(.042,.018));
    vec4 cuts=texture2D(scuffMap,coord*.72+vec2(.3,.19));
    vec4 crosscuts=texture2D(scuffMap,mat2(.57,.82,-.82,.57)*coord*.89+vec2(.44,.091));
    cuts.a=mix(cuts.a*.71,crosscuts.a*.95,smoothstep(.26,.62,broad.b));
    vec4 chips=texture2D(scuffMap,coord*.218+vec2(.22,.47));
    float face=min(1.,lfEdge.z);
    vec4 rubbed=texture2D(scuffMap,coord*vec2(.19,.011)+vec2(.46,.78));
    vec4 clouds=texture2D(scuffMap,coord*vec2(.007,.005));
    float groove=1.-smoothstep(.006,.047,lfEdge.x);
    float edge=1.-smoothstep(.0,.014,lfEdge.x);
    float scorch=0.;
    if(lfEdge.z>1.5){
      vec3 ap=vec3(abs(lfPos.x),abs(lfPos.y-.038),lfPos.z);
      vec3 socket=ap.z< -5.93 ? vec3(.81,.487,-7.13) : ap.z< -2.1 ? vec3(1.441,.387,-4.78) : ap.z<2.66 ? vec3(3.684,.433,1.4) : vec3(3.568,.482,3.83);
      vec3 rel=ap-socket;
      float dist=length(vec3(rel.xy,max(abs(rel.z)-.19,0.)));
      float wake=length(vec3(rel.xy,rel.z*(rel.z>0.?.37:.77)));
      float stain=1.-smoothstep(.14,.357,dist+(.46-broad.b)*.135);
      scorch=stain*.92+(1.-smoothstep(.19,.404,wake))*(.23+.51*rubbed.g);
      float hullTop=smoothstep(.16,.84,lfPos.y);
      vec2 d=abs(vec2(ap.x,ap.z-2.9))-vec2(.847,2.01);
      float mask=length(max(vec2(0.),d));
      float collar=length(vec2(ap.x*.916,(lfPos.z+3.893)*.437));
      scorch+=hullTop*(.7*(1.-smoothstep(.006,.404,mask))+.62*(1.-smoothstep(.929,1.153,collar)));
      scorch+=hullTop*max(0.,1.-length(vec2(ap.x-.055,(ap.z-5.655)*.707)))*.64;
    }
    float soot=clamp(lfEdge.y*(.85+.52*broad.r+.3*chips.g)+burn*.21+scorch*(.52+.44*rubbed.r+.27*broad.g),0.,1.);
    float pit=smoothstep(.657,.75, .39*chips.r+.21*broad.b+.2*cuts.g+.22*groove+.15*edge);
    // The orbit lens reaches millimetre scale. Break the enamel down into a
    // vitreous crust, small voids and a fine scuffed metal layer at the rim.
    float macro=1.-smoothstep(.11,1.06,length(vViewPosition));
    float seatContact=0.;
    vec2 grainSlope=vec2(0.);
    float flake=0.;
    if(macro>.001){
      vec2 uv=vec2(lfPos.x-.491*lfPos.y,lfPos.z+.83*lfPos.y);
      vec4 fleck=texture2D(scuffMap,uv*4.675);
      vec4 grit=texture2D(scuffMap,coord*17.34+vec2(.26,.91));
      vec4 glaze=texture2D(scuffMap,mat2(.819,.573,-.573,.819)*coord*42.74);
      float rust=clamp(pit*.81+groove*.238+cuts.a*.67,0.,1.);
      float edgeLoss=rust+.64*(fleck.r-.48)+.48*(grit.b-.51)+.2*(glaze.g-.5);
      float micro=smoothstep(.49,.597,edgeLoss);
      float pinhole=smoothstep(.736,.895,grit.g*.52+fleck.b*.31+glaze.b*.27);
      flake=macro*clamp(.53*pinhole+glaze.a*.68+grit.a*.64+.36*fleck.a,0.,1.);
      diffuseColor.rgb*=1.-flake*.75;
      diffuseColor.rgb*=1.+macro*(.083*(fleck.g-.52)+.113*(grit.r-.48)+.127*(glaze.g-.5));
      diffuseColor.rgb*=1.-macro*.46*smoothstep(.36,.456,edgeLoss)*(1.-micro);
      grainSlope=macro*((glaze.rg-.5)*.18+(grit.gb-.5)*.134+(fleck.gb-.5)*.09)*(1.+.78*micro+flake*2.);
      pit=mix(pit,micro,macro);
      // Only the five pairs of exposed dorsal pin seats per nacelle can
      // fill the frame on the inspection pass. Distances are in millimetres.
      if(lfEdge.z>1.5&&lfPos.y>1.28){
        float z=min(abs(lfPos.z-2.551),min(abs(abs(lfPos.z-2.75)-.041),abs(abs(lfPos.z-3.681)-.041)));
        float radial=1000.*length(vec2(abs(abs(lfPos.x)-2.05)-.039,z));
        seatContact=macro*(.83*(1.-smoothstep(14.2,16.75,radial))+
          .25*(1.-smoothstep(14.,23.,radial+1.4*(grit.r-.5))));
      }
    }
    float scar=clamp(pit*.94+cuts.a*(.32+.82*clouds.g),0.,1.)*face;
    float wear=clamp(soot*.955+groove*(.17+.28*broad.g)+.095*(1.-chips.r)+.14*(1.-rubbed.b)+.175*clouds.g,0.,.995);
    diffuseColor.rgb*= (.745+.195*broad.r+.11*chips.b+.075*(cuts.b-.5)+.168*rubbed.r+.136*(clouds.b-.5)) * mix(vec3(1.),vec3(.145,.092,.066),wear);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.108,.096)+vec3(.16)*cuts.b,scar);
    diffuseColor.rgb*=1.-.55*smoothstep(.83,.97,.5*chips.r+.5*cuts.g);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.19,.21,.238),clamp(scorch*.556,0.,.86));
    diffuseColor.rgb*=1.-.45*smoothstep(.703,.88,.42*rubbed.g+.34*clouds.b+.24*chips.b);
    diffuseColor.rgb*=max(.08,1.-seatContact);
    float trail=1.-smoothstep(.06,.39,abs(lfPos.x-.95+.19*sin(lfPos.z*3.)+chips.g*.09));
    diffuseColor.rgb*=1.-burn*(.55+.25*chips.b)*trail;
  `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+.17*flake+.145*(broad.r-.5)+.17*wear-.15*scar+.065*(cuts.b-.5),.2,.78);`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
   metalnessFactor=mix(metalnessFactor,.75,scar);`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   normal=normalize(normal+vec3(grainSlope,0.));`);
 };
 return m;
}
