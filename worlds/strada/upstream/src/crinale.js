// A continuous, low frequency copy of the actual mountain rather than
// another camera-facing skyline. Neighbouring road sections share rows.
// Only elevation is stored; the route table provides x, z and heading.
import * as T from 'three'
import {binary} from './asset.js'
import {sidePoint,LENGTH,clamp} from './route.js'
import {common} from './light.js'
import {alpineSurface} from './alpine.js'

export const pitch=10
export const lo=-1590,hi=LENGTH+1590
export const offsets=[-182,-150.5,-121,-97,-79.7,-59.7,-46.6,-32,-20.64,-11.02,-4.54,4.54,11.02,16.58,25.9,32,46.6,66,88,121,167,202,331,468]
const columns=offsets.length
const rows=1+(hi-lo)/pitch
export const total=rows*columns
const step=(columns-1)*6

// Also used on the outer edge of the detailed terrain, before dissolving
// it into the permanent surface. At this distance tree crowns, not grass
// blades, carry most of the contrast. All fields are fixed to the valley.
export const highland=/*glsl*/`
uniform sampler2D groves;
uniform vec2 terrainReach;
uniform float odometer;
vec3 highlandColour(vec3 p,vec3 n){
  vec2 slope=vec2(-p.z+p.x*.362,p.y-p.x*.797)*.00186;
  vec3 stand=texture2D(groves,slope,-.39).rgb;
  vec4 field=texture2D(fields,p.xz*.00564);
  vec4 fold=texture2D(schist,vec2(p.z*.0074,p.y*.01+p.x*.0031));
  float meadow=smoothstep(.424,.816,field.r+stand.y*.135);
  float escarpment=smoothstep(.174,.54,1.-n.y+.207*(field.b-.5));
  vec3 pine=mix(vec3(.146,.186,.158),vec3(.341,.356,.173),stand.g);
  pine=mix(pine,vec3(.376,.354,.153),.64*meadow);
  pine*=.363+.641*stand.r+.453*stand.b+.282*field.g;
  vec3 shale=vec3(.439,.43,.421)*(.281+fold.b*1.29);
  vec3 cover=mix(pine,shale,escarpment);
  float line=highPass(p);
  if(line>.045)cover=mix(cover,firn(fold.b,.66),snowDepth(p,n,line,fold.b,.053));
  float key=sat(dot(n,sun))*(.124+.819*smoothstep(.196,.819,field.g));
  return cover*(bounce*(.65+.37*n.y)+keyLight*(.084+key));
}
`
const vertex=/*glsl*/`
  uniform vec2 terrainReach;
  uniform float odometer;
  varying vec3 P,N;
  varying float station;
  attribute float survey;
  void main(){
    float along=survey-odometer;
    float fade=abs(along)/(along<0.?terrainReach.y:terrainReach.x);
    vec3 p=position;
    // The overlap is buried inside the surveyed hill. At the approach
    // end, well beyond the marked road, let the last ridge meet the sea.
    float inside=smoothstep(.685,.875,fade);
    float terminal=1.-smoothstep(1340.,1585.,max(-survey,survey-24000.));
    p.y=mix(-9.,p.y-.528,inside*terminal);
    P=p;N=normal;station=abs(along);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(p-cameraPosition),1.);
  }
`
const fragment=common+alpineSurface+/*glsl*/`
  uniform sampler2D schist;
  varying vec3 P,N;
  varying float station;
`+highland+/*glsl*/`
  void main(){
    if(P.y<.3)discard;
    vec3 v=P-cameraPosition;
    float dist=length(v);
    vec3 ground=highlandColour(P,normalize(N));
    float layer=smoothstep(.851,1.,dist/sight);
    float fog=1.-exp(-dist*(.00082+forest*.00197+rainCloud*.00581));
    fog+=layer*(1.-fog)*.56;
    vec3 c=mix(ground,fogTint(v/dist),fog);
    float tail=smoothstep(2980.,3690.,station);
    if(tail>0.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))<tail)discard;
    gl_FragColor=vec4(c,1.);
  }
`
export function crinaleMaterial(u){
  return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:u,side:T.DoubleSide})
}
export class Crinale{
  constructor(u,elev){
    if(elev.length!==total||total>65535)throw Error('Missing mountain survey')
    const pos=new Float32Array(3*total),station=new Float32Array(total)
    const idx=new Uint16Array((rows-1)*step)
    const p=new T.Vector3()
    for(let i=0,k=0,j=0;i<rows;i++){
      const d=lo+i*pitch
      for(const x of offsets){
        sidePoint(d,x,0,p)
        pos[3*k]=p.x;pos[3*k+1]=elev[k]/32;pos[3*k+2]=p.z
        station[k]=d
        if(i>0&&k%columns){
          const a=k-columns-1
          idx[j++]=a;idx[j++]=a+1;idx[j++]=k-1
          idx[j++]=a+1;idx[j++]=k;idx[j++]=k-1
        }
        k++
      }
    }
    const geo=this.geometry=new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(idx,1))
    geo.setAttribute('position',new T.BufferAttribute(pos,3))
    geo.setAttribute('survey',new T.BufferAttribute(station,1))
    geo.computeVertexNormals()
    const root=this.root=new T.Mesh(geo,crinaleMaterial(u))
    root.name='Crinale • distant terrain'
    root.layers.set(7)
    root.frustumCulled=false
    root.renderOrder=9
    this.reach=u.terrainReach.value
  }
  update(d,view,around){
    this.reach.set(view.ahead,view.back)
    const start=clamp(Math.floor((d+(around?-3710:.65*view.ahead)-lo)/pitch),0,rows-1)
    const end=clamp(Math.ceil((d+3710-lo)/pitch),0,rows-1)
    this.geometry.setDrawRange(start*step,(end-start)*step)
  }
}
export async function loadCrinale(u){
  const res=await binary('./models/crinale.bin')
  if(!res.ok)throw Error('Missing ridge elevations')
  return new Crinale(u,new Int16Array(await res.arrayBuffer()))
}
