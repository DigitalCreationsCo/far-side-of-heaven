// Fine silhouette between the large boulders. Every instance lives in a
// terrain-aligned frame, with separate roots on the same soil survey as the
// ground and rocks. Only the player's main lens needs the lower vegetation.
import * as T from 'three'
import {binary} from './asset.js'
import {common} from './light.js'
import {soilGLSL} from './soil-view.js'
import {BankLayers,parseBeds} from './pietra.js'

export const parseArgine=buf=>parseBeds(buf,0x41524731,3)
export async function argineData(){
  const resource=await binary('./models/argine.bin')
  if(!resource.ok)throw Error('Missing woodland banks')
  return parseArgine(await resource.arrayBuffer())
}
export class Argine extends BankLayers{
  constructor(geos,u){
    super(geos,argineMaterial(u),{
      first:31,stems:true,ranges:[23.84,22.72,22.14],budgets:[488,258,184],
      names:['Nardo','Scaglia','Radice'],title:'Argine • bank habitats'
    })
    for(const mesh of this.layers)mesh.renderOrder=1
  }
}
export function argineMaterial(u){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...u},
    vertexShader:stem,fragmentShader:common+soilGLSL+face})
}

const stem=/*glsl*/`
  uniform sampler2D soilMap;
  uniform vec4 soilFrame;
  uniform vec3 playerPos;
  uniform float clock;
  attribute vec4 info;
  varying vec3 P,N,ink;
  varying vec2 type;
  void main(){
    vec3 anchor=instanceMatrix[3].xyz;
    float reach=instanceMatrix[0].w;
    float d=distance(anchor.xz,playerPos.xz);
    float open=1.-smoothstep(.704*reach,reach,d);
    if(open<.012){gl_Position=vec4(3.,3.,3.,1.);return;}
    mat3 m=mat3(instanceMatrix);
    vec3 local=m*position*open;
    vec3 n=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
    vec3 axis=normalize(m[1]);
    // The uv of each leaf holds the socket of that entire shoot. This is
    // why the leaf stays rigid as the bed rises over a hidden shoulder.
    vec3 socket=anchor+(m[0]*uv.x+m[2]*uv.y)*open;
    vec2 sampleAt=(socket.xz*soilFrame.z-soilFrame.xy+.5)*soilFrame.w;
    vec2 hi=textureLod(soilMap,sampleAt,0.).rg;
    float delta=dot(hi,vec2(510.,1.9921875))-64.-socket.y;
    local.y+=clamp(delta-.046,-.23,.23)*open*.87;
    float kind=info.x,hue=info.z;
    float leaf=kind<.5||kind>3.5?1.:0.;
    if(leaf>.5){
      float phase=dot(anchor.xz,vec2(.651,.159));
      float gust=sin(phase+clock*1.35)+.5*sin(anchor.z*.13-clock*2.83);
      float bend=(.0123*gust+.0041*sin(phase*4.92+info.z*2.31+clock*4.49))*info.w*info.w*open;
      local.xz+=bend*vec2(1.,.51);
      // The upper canopy reaches for the sky, including on steep cuts.
      local+=(vec3(0.,1.,0.)-axis)*info.w*open*length(m[1])*.062;
      n.y+=.127;
    }
    vec3 color=mix(vec3(.127,.176,.052),vec3(.316,.387,.149),clamp(hue*1.73,0.,1.));
    color=mix(color,vec3(.457,.361,.178),smoothstep(.47,.834,hue));
    if(kind>3.5)color=mix(vec3(.064,.139,.026),vec3(.312,.412,.12),hue);
    else if(kind>2.5)color=mix(vec3(.146,.115,.086),vec3(.421,.326,.219),hue*hue);
    else if(kind>1.5)color=mix(vec3(.188,.169,.138),vec3(.462,.431,.384),hue);
    else if(kind>.5)color=mix(vec3(.169,.173,.077),vec3(.347,.366,.136),hue);
    ink=color*instanceColor*mix(.313+.719*info.y,info.y,leaf);
    type=vec2(kind,leaf);
    N=n;
    P=anchor+local;
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*((anchor-cameraPosition)+local),1.);
  }
`
const face=/*glsl*/`
  varying vec3 P,N,ink;
  varying vec2 type;
  uniform sampler2D schist,chip;
  uniform float damp;
  void main(){
    vec3 n=safeNorm(N);
    vec3 v=safeNorm(cameraPosition-P);
    vec4 ground=groundContact(P);
    vec2 plane=vec2(.869*P.x+.347*P.z+P.y*.63,P.z-.34*P.x+.476*P.y);
    vec4 flakes=texture2D(chip,plane*.766);
    vec4 rock=texture2D(schist,plane*1.28);
    float mica=1.-smoothstep(.015,.294,abs(2.-type.x));
    float lichen=1.-smoothstep(.015,.294,abs(1.-type.x));
    float root=smoothstep(.03,.202,ground.x);
    float leaf=type.y;
    float heel=1.-root;
    float grain=.31*(flakes.b-.49)+.41*(rock.b-.47);
    vec3 c=ink*(1.+grain*(1.654+.491*mica-.841*leaf));
    float tissue=lichen+.493*(1.-leaf-lichen);
    float moss=smoothstep(.383,.712,flakes.a*.51+rock.a*.47+heel*.138);
    c=mix(c,vec3(.243,.279,.107)*(rock.a+.381),tissue*moss*.844);
    vec3 micro=vec3(rock.r-.5,flakes.g-.5,rock.g-.5);
    n=safeNorm(n+(micro-n*dot(n,micro))*(1.274-.981*leaf));
    float light=surfaceLight(P,n*.017+vec3(0.,.76,0.));
    float direct=dot(n,sun);
    float wrap=max(0.,direct)*(.914-.193*leaf)+.129;
    float thin=leaf*max(0.,-direct)*(.327+.517*sunShaft(-v));
    vec3 irradiance=ambientLight(n,P)+keyLight*light*(wrap+vec3(1.13,1.,.69)*thin);
    c*=irradiance;
    // Fine stranded moss takes the colour of the underlying parent
    // stone at contact. Keep the slender dry tips individually legible.
    vec3 earth=vec3(.242,.219,.153)*(.591+rock.b+grain*.591);
    c=mix(c,earth*irradiance,ground.w*heel*(.109+.425*lichen+.19*mica));
    c*=1.-ground.w*(.143*heel+.212*ground.y+.103*ground.z)*(1.-.52*leaf*root);
    float shine=pow(max(0.,dot(n,safeNorm(sun+v))),34.);
    c+=keyLight*(.067+.16*damp)*light*shine*root*(leaf+mica*.77);
    gl_FragColor=vec4(aerial(c,P),1.);
  }
`
