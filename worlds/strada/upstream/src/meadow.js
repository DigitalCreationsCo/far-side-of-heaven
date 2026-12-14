import * as T from 'three'
import {common} from './light.js'
import {random,TAU} from './route.js'

// Fine geometry for the last few metres at the edge of the road. Blade
// joints and seed heads share a root, so a gust can't separate the plant.
export function meadowGeometry(){
  const pos=[],model=[],idx=[]
  const rnd=random(0xd0a6be23)
  function vertex(x,y,z,kind,flex,shade){
    pos.push(x,y,z);model.push(kind,flex,shade)
    return pos.length/3-1
  }
  for(let i=0;i<24;i++){
    const a=TAU*(i*.618034+.07*rnd()),c=Math.cos(a),s=Math.sin(a)
    const length=.32+rnd()*.68,arc=.081+rnd()*.249
    const radius=.036+.116*rnd(),blade=.0066+.0071*rnd()
    const shade=.68+rnd()*.505,chain=[]
    for(const z of [0,.374,.719,1]){
      const r=radius+arc*z*z
      const h=length*(1.17*z-.35*z*z*z)
      const w=blade*(1-.435*z)
      const x=r*c,y=r*s
      if(z===1){
        const p=vertex(x,h,y,0,z,shade)
        idx.push(...chain,p)
      }else{
        const k=vertex(x+s*w,h,y-c*w,0,z,shade)
        vertex(x-s*w,h,y+c*w,0,z,shade)
        if(chain.length)idx.push(chain[0],chain[1],k,k,chain[1],k+1)
        chain[0]=k;chain[1]=k+1
      }
    }
  }
  // Slender stems carry either an oat panicle or a five-petalled bloom.
  for(let i=0;i<6;i++){
    const a=i*TAU/6+.19*rnd(),c=Math.cos(a),s=Math.sin(a)
    const r=.086+.141*rnd(),x=r*c,z=r*s,h=.716+rnd()*.503
    const k=vertex(x*.63+.005*s,0,z*.63-.005*c,0,0,.86)
    vertex(x*.63-.005*s,0,z*.63+.005*c,0,0,.77)
    vertex(x,h,z,0,1,.97)
    idx.push(k,k+1,k+2)
    if(i>2){
      const o=vertex(x,h-.087,z,1,1,.84)
      vertex(x-.0127*s,h+.075,z+.0127*c,1,1,1.057)
      vertex(x+.0127*s,h+.075,z-.0127*c,1,1,.78)
      vertex(x+.031*c,h+.221,z+.031*s,1,1,.953)
      idx.push(o,o+1,o+2,o+1,o+2,o+3)
    }else{
      const k=vertex(x,h+.013,z,3,1,.99)
      for(let j=0;j<5;j++){
        const a=j*TAU/5,x1=Math.cos(a),z1=Math.sin(a)
        const p=vertex(x+.037*x1-.012*z1,h+.063*x1,z+.037*z1+.012*x1,2,1,.86+rnd()*.252)
        vertex(x+.04*x1+.012*z1,h+.044*x1+.029,z+.04*z1-.012*x1,2,1,.824+rnd()*.234)
        idx.push(k,p,p+1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('anatomy',new T.Float32BufferAttribute(model,3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

export function meadowMaterial(u){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...u,grassRange:{value:1}},
    vertexShader:/*glsl*/`
      attribute vec3 anatomy;
      varying vec3 P,C,N;
      varying float ao;
      uniform vec3 playerPos;
      uniform float clock,grassRange;
      void main(){
        vec3 root=instanceMatrix[3].xyz;
        float range=length(root.xz-playerPos.xz);
        float tall=1.-smoothstep(15.,29.,range/grassRange);
        vec3 p=mat3(instanceMatrix)*position;
        float tide=sin(.617*root.z+.432*root.x+clock*2.85);
        float gust=sin(.781*root.x+.232*root.z-clock*1.67);
        float t=anatomy.y;
        p.xz+=vec2(.014*tide+.023*gust,.012*gust)*t*t;
        P=root+p*tall;
        N=normalize(mat3(instanceMatrix)*normal);
        float flowers=instanceMatrix[0].w;
        vec3 grass=mix(vec3(.107,.123,.039),vec3(.367,.426,.154),t);
        if(anatomy.x==1.)grass=vec3(.559,.491,.254);
        if(anatomy.x>=2.){
          if(flowers>.5){
            if(anatomy.x>2.5)grass=vec3(.956,.612,.137);
            else grass=flowers>.72?vec3(.774,.483,.689):vec3(.896,.851,.714);
          }else grass=vec3(.347,.38,.157);
        }
        C=grass*instanceColor*anatomy.z;
        ao=.314+.686*t;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }
    `,
    fragmentShader:common+/*glsl*/`
      varying vec3 P,C,N;
      varying float ao;
      void main(){
        vec3 n=normalize(N);
        float lit=surfaceLight(P,vec3(0.,1.,0.));
        float scatter=.251+.536*abs(dot(n,sun))+.287*sunShaft(normalize(P-eyePos));
        vec3 c=C*(bounce*(.739+.181*abs(n.y))+keyLight*lit*scatter)*ao;
        gl_FragColor=vec4(aerial(c,P),1.);
      }
    `})
}
