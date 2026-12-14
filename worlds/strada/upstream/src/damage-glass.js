import {Vector4} from 'three'

const {abs,min,max}=Math
const tables=new WeakMap()
const smooth=(a,b,x)=>{
  const t=min(1,max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// The STR1 sports cars have distinct bonded panes. The estates use
// cross-sections instead, with extra glass in the roof, lamps and mirrors.
// Label just the actual cabin panes once in the undeformed coordinates.
export function prepareGlass({rest,normal,ids,scale,variant}){
  let table=tables.get(rest)
  if(table)return table
  const label=new Uint8Array(rest.length/3),vertices=[[],[],[],[]]
  function mark(i,slot){
    label[i]=slot+1
    vertices[slot].push(i*3)
  }
  if(variant>=3){
    const lower=[.945,1.036,.994][variant-3]??.945
    const front=[-.115,-.175,-.44][variant-3]??-.115
    const rear=[1.612,1.667,1.928][variant-3]??1.612
    for(let i=0,j=0;i<label.length;i++,j+=3){
      if(ids[i*2]!==1||rest[j+1]<lower||abs(rest[j])>.915)continue
      if(abs(normal[j])>.535*scale&&abs(rest[j])>.511)mark(i,rest[j]<0?2:3)
      else if(rest[j+2]<front)mark(i,0)
      else if(rest[j+2]>rear)mark(i,1)
    }
  }else{
    for(let i=0;i<label.length;){
      if(ids[i*2]!==1){i++;continue}
      const start=i
      let left=Infinity,right=-Infinity,bottom=Infinity
      while(i<label.length&&ids[i*2]===1){
        const x=rest[i*3]
        left=min(left,x);right=max(right,x)
        bottom=min(bottom,rest[i*3+1])
        i++
      }
      if(i-start<24||bottom<.751||abs(rest[start*3+2])>1.69)continue
      const slot=left>0?3:right<0?2:rest[start*3+2]<0?0:1
      for(let j=start;j<i;j++)mark(j,slot)
    }
  }
  table={label,vertices}
  tables.set(rest,table)
  return table
}

// Screens stay laminated even after the surrounding structure folds.
// Side windows craze at lower loads. Each pane retains two independent
// fracture origins, fitted to the actual edge under the greatest load.
export class GlassDamage{
  constructor(source){
    this.table=prepareGlass(source)
    this.scars=Array.from({length:8},()=>new Vector4(0,0,0,0))
    this.uniforms={windowScars:{value:this.scars},brokenGlass:{value:0}}
    this.active=false
  }
  repair(){
    for(const scar of this.scars)scar.set(0,0,0,0)
    this.uniforms.brokenGlass.value=0
    this.active=false
  }
  strike(f,{rest}){
    if(f.load<4.2)return null
    const {px,py,pz,nx,nz,severity,shear}=f
    let debris=null
    for(let i=0;i<4;i++){
      const side=i>1,dir=i%2?1:-1
      if(side?px*dir<.21:pz*dir<.02)continue
      const force=smooth(side?4.2:6.25,side?13.4:18.6,f.load)*(1-.243*shear)
      if(force<.025)continue
      // The sill, scuttle and deck relay pressure to the lower edge.
      // Loading an A-pillar also stresses its adjacent door pane.
      const transfer=side?max(abs(nx),smooth(.39,.91,abs(px))*.81):
        max(abs(nz),smooth(.12,1.13,abs(pz))*.87)
      const width=side?.53+.27*severity:.59+.66*severity
      const depth=side?.739+.984*severity:1.75+1.02*severity
      const height=.83+.36*severity
      let nearest=-1,distance=1.32
      for(const j of this.table.vertices[i]){
        const u=(rest[j]-px)/width,v=(rest[j+1]-py)/height,w=(rest[j+2]-pz)/depth
        const d=u*u+v*v+w*w
        if(d<distance){distance=d;nearest=j}
      }
      const load=force*transfer*(1-smooth(.184,1.32,distance))
      if(nearest<0||load<.034)continue
      const x=rest[nearest],y=rest[nearest+1],z=rest[nearest+2]
      const a=this.scars[i],b=this.scars[i+4]
      const delta=s=>(s.x-x)**2+(s.y-y)**2+(s.z-z)**2
      let scar=!a.w||delta(a)<.121?a:!b.w||delta(b)<delta(a)?b:a
      const before=scar.w
      if(before>=1)continue
      if(!before)scar.set(x,y,z,load)
      else scar.w=min(1,before+(1-.42*before)*load)
      const failure=side?.39:.777
      if(before<failure&&scar.w>=failure){
        if(!debris)debris=[]
        debris.push({slot:i,x,y,z,load:scar.w})
      }
      this.active=true
      this.uniforms.brokenGlass.value=1
    }
    return debris
  }
}

export const glassFragment=/*glsl*/`
  uniform float brokenGlass;
  uniform vec4 windowScars[8];
  varying float vPane;

  // Inter-cell boundaries of tempered glass. Only evaluated near a
  // crushed pane. The network stays attached through livery and dents.
  vec2 granules(vec2 at){
    vec2 cell=floor(at),p=fract(at);
    float d1=6.,d2=6.,flake=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 b=vec2(float(x),float(y));
      float seed=hash21(cell+b);
      vec2 r=b+vec2(.132)+.736*fract(vec2(seed,seed*43.73))-p;
      float d=dot(r,r);
      if(d<d1){d2=d1;d1=d;flake=seed;}
      else if(d<d2)d2=d;
    }
    return vec2(1.-smoothstep(.004,.098,sqrt(d2)-sqrt(d1)),flake);
  }
  vec3 craze(vec3 colour,vec4 hit,int pane,float distance2){
    if(hit.w<.002)return colour;
    bool side=pane>1;
    vec3 dp=vLocal-hit.xyz;
    vec2 plane=side?vec2(dp.z,dp.y-.36*dp.x*sign(hit.x)):
      vec2(dp.x,dp.y*.52-dp.z*sign(hit.z)*.92);
    float radius=length(plane);
    float spread=(side?.174:.249)+(.734+.147*float(!side))*hit.w;
    if(radius>spread)return colour;
    float influence=1.-smoothstep(.196*spread,spread,radius);
    float fracture=hit.w*influence;
    vec2 dir=vec2(.9135,.4068)*sign(hit.x+.002);
    vec2 uv=mat2(dir.x,dir.y,-dir.y,dir.x)*plane*.592+.5;
    float mip=max(0.,.5*log2(max(.01,distance2))-1.04);
    vec4 brush=textureLod(abrasionMap,uv,mip);
    float ridge=textureLod(abrasionMap,uv+vec2(.0022,-.0027),mip).b;
    vec2 edge=abs(uv-.5);
    float border=1.-smoothstep(.421,.493,max(edge.x,edge.y));
    float veins=border*smoothstep(.039,.482,brush.b);
    float lip=border*(1.-veins)*smoothstep(.043,.464,ridge);
    // A hard blow loads both plies of the laminated screen. The inner
    // cracks travel farther along the scuttle, with offset branches held
    // by the interlayer. Keep them out of the side glass and far LOD.
    if(!side&&hit.w>.416&&distance2<324.){
      vec2 sheet=plane*vec2(.381,.437);
      sheet.y+=sheet.x*(.121*dir.y+.322*abs(sheet.x));
      vec2 radial=mat2(.617,.787,-.787,.617)*sheet;
      float reach=1.-smoothstep(.429,.491,max(abs(radial.x),abs(radial.y)));
      float back=textureLod(abrasionMap,radial+.5,max(0.,mip-.33)).b;
      float both=smoothstep(.416,.934,hit.w)*(1.-smoothstep(169.,324.,distance2));
      float line=reach*both*smoothstep(.05,.539,back);
      veins=max(veins,.85*line);
      lip=max(lip,(1.-veins)*line*.39);
    }
    float rim=1.-abs(dot(safeNorm(vNormal),safeNorm(cameraPosition-vWorld)));
    float light=.335+.43*rim+.289*brush.a;
    vec3 white=vec3(.704,.847,.855)*light;
    float impact=smoothstep(.034,.359,hit.w)*influence;
    float craze=smoothstep(side?.176:.542,side?.656:.915,fracture+.086*brush.a);
    float chip=smoothstep(.034,.441,hit.w)*(1.-smoothstep(.005,.062+.075*hit.w,radius));
    if(craze>.01&&distance2<261.){
      vec2 grain=granules(plane*(side?64.:38.)+.631);
      float sparkle=grain.y*grain.y;
      float close=1.-smoothstep(102.,261.,distance2);
      white+=vec3(.168,.181,.207)*sparkle;
      colour=mix(colour,vec3(.069,.099,.111)+white*sparkle*.57,craze*close*.687);
      // Tempered fragments nearest the sill shake free first. The facets
      // still in the frame lose their coherent reflection in individual
      // cells, revealing a dark recess with a light-catching torn edge.
      if(side){
        float loss=smoothstep(.732,.966,fracture+.259*(grain.y-.5))*close;
        colour=mix(colour,vec3(.012,.017,.024)+.049*sparkle,loss);
        veins*=1.-loss;
        white*=1.-.83*loss;
      }
      veins=max(veins,grain.x*craze*close);
      lip=max(lip,(1.-grain.x)*craze*.172);
    }
    colour=mix(colour,vec3(.021,.036,.047),lip*.82*impact);
    return mix(colour,white,min(.91,.957*veins*impact+chip*(.23+.46*brush.a)));
  }
  vec3 brokenPane(vec3 colour){
    int pane=clamp(int(vPane+.5)-1,0,3);
    vec3 ray=cameraPosition-vWorld;
    float distance2=dot(ray,ray);
    if(distance2>2401.)return colour;
    vec3 cracked=craze(colour,windowScars[pane],pane,distance2);
    cracked=craze(cracked,windowScars[pane+4],pane,distance2);
    return mix(colour,cracked,1.-smoothstep(529.,2401.,distance2));
  }
`
