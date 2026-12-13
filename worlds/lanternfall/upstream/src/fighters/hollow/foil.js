import * as T from 'three';
// Periodic creased foil. Several distorted ridges share one height field,
// so tiny deep folds continue around the curved propellant bladders.
let wrinkle;
function wrap(){
 const n=512,p=new Uint8Array(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const u=Math.PI*2*i/n,v=Math.PI*2*j/n;
   const a=u+.036*Math.sin(12*u+11*v)+.091*Math.sin(5*u-4*v)+.01*Math.sin(28*u-21*v);
   const b=v+.054*Math.sin(6*u-4*v)+.088*Math.sin(2*v+3*u)+.019*Math.sin(31*u+8*v);
   const m=Math.abs(Math.sin(9*a+7*b))*.34+Math.abs(Math.sin(23*b-8*a))*.24
     +.23*Math.abs(Math.sin(12*b+19*a))+.134*Math.abs(Math.sin(55*a-6*b))+.058*Math.sin(58*b+13*a);
   const k=4*(j*n+i);
   p[k]=p[k+1]=p[k+2]=Math.round(255*Math.max(0,Math.min(m,1)));p[k+3]=255;
 }
 const tex=new T.DataTexture(p,n,n,T.RGBAFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipMapLinearFilter;
 tex.needsUpdate=true;return tex;
}
export function gilt(){
 const texture=wrinkle??=wrap();
 const m=new T.MeshStandardMaterial({vertexColors:true,bumpMap:texture,bumpScale:.0038,metalness:.78,roughness:.248});
 m.onBeforeCompile=s=>{
   s.uniforms.laminate={value:texture};
   s.vertexShader='varying vec2 foilUv;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    foilUv=uv;`);
   s.fragmentShader='uniform sampler2D laminate; varying vec2 foilUv;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec2 coarseUv=foilUv*vec2(.5,.335);
     float valley=texture2D(laminate,coarseUv).g;
     float ridges=texture2D(laminate,foilUv*1.14+.5).r;
     diffuseColor.rgb*=.08+.79*valley+.28*ridges;`).replace('#include <opaque_fragment>',`
      vec2 slope=vec2(texture2D(laminate,coarseUv+vec2(.003,0.)).r,texture2D(laminate,coarseUv+vec2(0.,.003)).r)-valley;
      vec3 rr=normalize(normal+vec3(slope,0.)*.86);
      vec3 r=reflect(-normalize(vViewPosition),rr);
      float lobe=pow(max(0.,1.-abs(r.y*.94+r.x*.28-.28)),5.);
      float sun=pow(max(0.,dot(r,normalize(vec3(.27,.5,.75)))),16.);
      outgoingLight+=vec3(1.,.697,.24)*(.019+1.84*lobe*lobe+3.1*sun)*valley*(.25+.98*ridges);
      #include <opaque_fragment>`);
 };
 return m;
}
