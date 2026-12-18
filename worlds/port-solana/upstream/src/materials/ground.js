import * as T from 'three';
import {mipBytes} from './bake.js';

// A single R8 route mask catches the difference between a polished shortcut
// and the rough, less-travelled margins. It is shared by the pedestrian stone
// and greenways. All local scratches and crystals stay sharp in world space.
function footfall(city){
  const width=1536;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=width;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  c.scale(width/3200,width/3200);c.translate(1600,1600);
  c.lineCap=c.lineJoin='round';c.strokeStyle='white';
  function track(x,z,X,Z,r){
    c.beginPath();c.moveTo(x,z);c.lineTo(X,Z);
    c.globalAlpha=.32;c.lineWidth=r+2.6;c.stroke();
    c.globalAlpha=.87;c.lineWidth=r;c.stroke();
  }
  const graph=city?.pedGraph;
  for(const link of graph?.edges??[]){
    const a=graph.nodes[link.a],b=graph.nodes[link.b];
    if(a&&b)track(a.x,a.z,b.x,b.z,link.crosswalk?2.28:1.66);
  }
  for(const {points} of city?.greenways??[])for(let j=1;j<points.length;j++){
    const [x,,z]=points[j-1],[X,,Z]=points[j];track(x,z,X,Z,2.81);
  }
  for(const {a,b} of city?.skyBridges??[])track(a[0],a[2],b[0],b[2],1.92);
  for(const court of [...(city?.courtyards??[]),...(city?.pocketParks??[])]){
    const {x,z,depth,width,heading}=court;
    const u=Math.sin(heading),v=Math.cos(heading);
    for(const side of [-1,1]){
      // Two walks cross the square from the street and split around the pool.
      const a=side*Math.min(width*.24,5.2),b=depth*.48;
      const X=x+v*a,Z=z-u*a;
      track(x+u*b,z+v*b,X,Z,1.83);
      track(X,Z,x-u*b,z-v*b,1.44);
    }
  }
  const source=c.getImageData(0,0,width,width).data;
  const bytes=new Uint8Array(width*width);
  for(let i=0;i<bytes.length;i++)bytes[i]=source[i*4+3];
  const map=new T.DataTexture(bytes,width,width,T.RedFormat);
  map.name='Port Solana · pedestrian routes';
  map.generateMipmaps=true;map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
  return map;
}

// Coarse courtyard lookup, 64 KiB. The final route is evaluated directly
// in the measured coordinate frame, with full precision even near a seam.
function courts(city){
  const cells=new Uint8Array(256*256);
  const origins=Array.from({length:64},()=>new T.Vector4());
  const seats=Array.from({length:64},()=>new T.Vector4());
  const list=[...(city?.courtyards??[]),...(city?.pocketParks??[])];
  list.slice(0,64).forEach(({x,z,width:w,depth:d,heading,kind},i)=>{
    const c=Math.cos(heading),s=Math.sin(heading),orchard=kind==='orchard';
    // Leave room for the bench legs on the narrow Spring court.
    const gap=w*(orchard?.0615:kind==='forum'?.207:.2155)+.517;
    const offset=orchard?w*.081:0;
    origins[i].set(x+c*offset,z-s*offset,c*gap,-s*gap);
    // Coordinates of the seating rows in City’s garden frame.
    seats[i].set(.5*w-1.3*Math.min(4.3,w*.21),-.18*d,.14*d,offset);
    const r=(Math.hypot(w,d)*.5+9.)/12.5;
    const X=128+x/12.5,Z=128+z/12.5;
    for(let j=Math.max(0,Math.floor(Z-r));j<Math.min(256,Z+r);j++){
      for(let k=Math.max(0,Math.floor(X-r));k<Math.min(256,X+r);k++){
        const u=(k+.5-X)*12.5,v=(j+.5-Z)*12.5;
        if(Math.abs(u*c-v*s)<w*.5+8.9&&Math.abs(u*s+v*c)<d*.5+8.9)cells[j*256+k]=i+1;
      }
    }
  });
  const map=new T.DataTexture(cells,256,256,T.RedFormat);
  map.name='Courtyard frames';map.needsUpdate=true;
  return {origins,seats,map};
}

const noise=/* glsl */ `
float psBedNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(cityFleck(i),cityFleck(i+vec2(1.,0.)),f.x),
             mix(cityFleck(i+vec2(0.,1.)),cityFleck(i+1.),f.x),f.y);
}`;

const induction=/* glsl */ `
  vec2 bed=cityRoute;
  float kerb=cityParams.x-abs(bed.x);
  float aa=max(.001,.55*fwidth(bed.x));
  float ab=max(.001,.53*fwidth(bed.y));
  float enabled=step(.05,cityParams.x);
  // A recessed laminated strip follows each side of the guideway. The
  // return lead is continuous. Short overlapping sections act as indicators.
  float span=mod(bed.y+2.31,4.62)-2.31;
  float gate=1.-smoothstep(1.38,1.61+ab,abs(span));
  float wire=kerb-1.42+.23*smoothstep(.81,1.43,abs(span));
  float edge=cityVein(wire,.077,aa);
  float trench=cityVein(wire,.116,aa);
  float glass=cityVein(wire,.028,aa);
  float lip=cityVein(wire-.093,.012,aa)+cityVein(wire+.093,.012,aa);
  float pulse=cityWave(cityWorld);
  float tracer=mod(bed.y*sign(bed.x)-psBedClock*8.7,23.1);
  float flux=exp(-tracer*.59);
  float open=enabled*gate;
  float bevel=cityVein(kerb-.247,.017,aa);
  diffuseColor.rgb*=1.-open*trench*.83;
  diffuseColor.rgb+=open*lip*vec3(.204,.149,.096);
  vec3 colour=mix(vec3(.158,.615,.73),vec3(.479,.921,1.),pulse);
  float bloom=exp(-abs(wire)*4.6)*.034+exp(-abs(kerb-.42)*6.8)*.081;
  totalEmissiveRadiance+=colour*enabled*((glass*gate+.06*edge*gate+bloom)
      *(.37+1.33*psBedNight+2.63*pulse+1.88*flux)+.085*bevel);
  float scratch=psBedNoise(bed*vec2(42.,1.6));
  float glaze=1.-smoothstep(.05,.57,abs(kerb-2.47+.11*scratch));
  roughnessFactor+=enabled*(.04*(scratch-.5)*psBedNear-.159*edge*gate-.105*glaze);
  vec2 t=dFdx(cityWorld.xz)*dFdy(bed.y)-dFdy(cityWorld.xz)*dFdx(bed.y);
  float direction=sign(dFdx(bed.x)*dFdy(bed.y)-dFdy(bed.x)*dFdx(bed.y));
  psBedSlope.xz+=t/max(.000001,length(t))*(direction*open*lip*sign(wire)*.046);
`;

const stone=/* glsl */ `
  vec2 rock=mat2(.894,.447,-.447,.894)*cityWorld.xz;
  float grain=psBedNoise(rock*vec2(.71,1.49));
  float crystal=psBedNoise(rock*vec2(5.1,13.79)+grain*1.14);
  float theta=3.31*rock.y+.69*rock.x+grain*4.19+.37*crystal;
  float aa=max(.001,.57*fwidth(theta));
  float strata=cityVein(fract(theta*.463)-.5,.018,aa*.463);
  float rind=cityVein(fract(theta*.463+.039)-.5,.029,aa*.463);
  float pearl=.164*(grain-.5)+.143*(crystal-.5)+.103*strata-.063*rind;
  diffuseColor.rgb*=1.+pearl;
  diffuseColor.rgb+=vec3(.033,.018,.002)*rind;
  roughnessFactor+=.116*(crystal-.5)+.064*rind-.117*strata;
  psBedSlope.xz+=vec2(.009,.024)*(rind-strata);
`;

const atrium=/* glsl */ `
  float traffic=texture2D(psBedRoutes,cityWorld.xz/3200.+.5).r;
  float worn=smoothstep(.14,.88,traffic+.24*(crystal-.5));
  diffuseColor.rgb*=1.-.096*worn;
  roughnessFactor-=.17*worn;
  psBedSlope*=1.-.67*worn;
  // Mineral computing paths within the stone are aligned to the same bond
  // as the grout. Short amber taps mark the few active junctions.
  vec2 course=rock*vec2(.408,.817);
  course.x+=floor(course.y)*.5;
  float node=cityFleck(floor(course)+41.7);
  float pixel=max(.001,.5*length(fwidth(cityWorld.xz)));
  vec2 tile=abs(fract(course)-.5);
  vec2 centre=fract(course)-.5;
  vec2 seam=(.5-tile)*vec2(2.451,1.224);
  vec2 edgeAA=max(vec2(.0005),.5*fwidth(rock));
  float lip=min(seam.x,seam.y);
  float filterWidth=seam.x<seam.y?edgeAA.x:edgeAA.y;
  float paver=cityFleck(floor(course));
  float polish=cityFleck(floor(course)-7.31);
  // The dry joint, the chipped chamfer and the height difference on the
  // next flag all share one edge. Give each stone a different cut plane.
  vec2 plane=vec2(paver-.5,polish-.5);
  vec2 cut=rock*vec2(.87,3.72)+plane*8.;
  float fossil=psBedNoise(cut+grain*.603);
  float pore=psBedNoise(rock*34.+paver*12.);
  float joint=cityVein(lip,.0067+.004*pore,filterWidth);
  vec2 seamID=seam.x<seam.y?floor(course+vec2(.5,0.)):floor(vec2(rock.x*.408,course.y+.5));
  float sealant=cityFleck(seamID+vec2(33.7,17.3));
  float sealDust=psBedNoise(rock*1.37+grain*.3);
  vec3 grout=mix(vec3(.146,.119,.098),vec3(.458,.472,.441),.17+.6*sealant+.23*sealDust);
  float bevel=cityVein(lip-.012,.009,filterWidth);
  float waterEdge=exp(-lip*27.);
  float chip=bevel*smoothstep(.37,.82,pore+.25*crystal);
  vec2 facing=seam.x<seam.y?vec2(sign(centre.x),0.):vec2(0.,sign(centre.y));
  mat2 basis=mat2(.894,-.447,.447,.894);
  psBedSlope.xz+=basis*(facing*(bevel*.32+.22*chip+waterEdge*.054)
    +plane*(.016+.013*fossil)+.029*vec2(fossil-.5,grain-.5));
  diffuseColor.rgb*=mix(vec3(.575,.612,.628),vec3(1.,.967,.863),.18+.71*paver);
  diffuseColor.rgb*=1.+.146*(fossil-.5)+.153*(pore-.5)*atten-.171*chip-.089*waterEdge;
  diffuseColor.rgb*=mix(vec3(1.),grout,joint);
  roughnessFactor+=.161*(polish-.46)-.046*bevel+.212*joint+.1*chip;
  // Flush amber tactile bars and raised studs in the squares. Their bevel
  // faces the ramp, with the highest polish on the tops under foot traffic.
  float phase=mod(course.y,6.)*1.224;
  float drainDist=phase-5.374;
  vec2 run=vec2(rock.x,phase);
  vec2 along=vec2(.894,-.447),across=vec2(.447,.894);
  int site=int(texture2D(psCourtCells,cityWorld.xz/3200.+.5).r*255.+.5);
  float seatDust=0.;
  if(site>0){
    vec4 patio=psCourtAxes[site-1];
    float separation=max(.1,length(patio.zw));
    vec2 delta=cityWorld.xz-patio.xy;
    vec2 axis=patio.zw/separation;
    float crosswalk=dot(delta,axis);
    along=vec2(-axis.y,axis.x);
    across=sign(crosswalk)*axis;
    phase=abs(crosswalk)-separation+1.69;
    drainDist=phase-1.388;
    run=vec2(dot(delta,along),phase);
    vec4 seats=psCourtSeats[site-1];
    vec2 foot=vec2(abs(crosswalk+seats.w)-seats.x,min(abs(run.x-seats.y),abs(run.x-seats.z)));
    // Drier recess under the seat, small spots under both ends of the
    // frame and a polished crescent where people rest their feet.
    float footfall=length(vec2(foot.x+.47,.54*foot.y));
    float track=1.-smoothstep(.22,.91,footfall+.36*(sealDust-.53));
    float iron=1.-smoothstep(.051,.29,length(vec2(foot.x,foot.y-.79))+.1*(pore-.57));
    seatDust=iron*.46+.21*track+.17*(1.-smoothstep(.3,1.14,length(foot*vec2(1.4,.79))));
    roughnessFactor-=.117*track;
  }
  vec2 slotAA=max(vec2(.0004),.5*fwidth(run));
  float tread=cityVein(phase-1.69,.186,slotAA.y);
  vec2 nub=vec2(mod(run.x+.042,.084)-.042,mod(phase-1.69+.042,.084)-.042);
  float crown=cityVein(length(nub),.023,pixel);
  float rib=cityVein(nub.y,.016,slotAA.y);
  float tactile=mix(rib,crown,step(.56,worn));
  vec2 profile=mix(vec2(0.,sign(nub.y)),nub/max(.001,length(nub)),step(.56,worn));
  float curb=tread*(1.-.78*joint);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.392,.214,.078)*(.65+.56*tactile+.13*fossil),curb);
  psBedSlope.xz+=mat2(along,across)*profile*curb*tactile*.397;
  roughnessFactor=mix(roughnessFactor,.452-.172*tactile,curb);
  // Recessed slot, two milled stainless edges and protective cross bars.
  float drain=cityVein(drainDist,.073,slotAA.y);
  float wash=exp(-abs(drainDist)*4.36)*(.31+.46*sealDust+.31*crystal);
  float deposit=wash*mix(.32,1.11,smoothstep(.32,.82,psBedNoise(run*vec2(1.3,8.))));
  float stain=(.54*deposit+seatDust)*(.58+.39*pore+.23*sealDust);
  diffuseColor.rgb*=1.-vec3(.81,.914,1.)*stain;
  roughnessFactor+=.12*wash;
  float trim=cityVein(abs(drainDist)-.065,.009,slotAA.y);
  float grate=cityVein(mod(run.x+.031,.062)-.031,.012,slotAA.x);
  vec3 steel=vec3(.264,.289,.285)*(.38+.62*crystal);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.014,.019,.021),steel,max(grate,trim)),drain);
  psBedSlope.xz+=across*sign(drainDist)*(.27*trim-.09*drain);
  roughnessFactor=mix(roughnessFactor,.231+.126*grate,drain);
  psBedLow=.078*joint+.077*waterEdge+.051*(paver-.5)-.118*drain-.126*curb;
  float pin=cityVein(length((tile-vec2(.43,.38))*vec2(2.,1.)),.029,pixel);
  float line=cityVein(tile.y-.38,.006,pixel)*step(tile.x,.43);
  float bus=cityVein(tile.x*2.-.86,.007,pixel)*step(tile.y,.38);
  float relay=step(.78,node)*(.27+.81*psBedNight+cityWave(cityWorld));
  float bead=abs(phase-1.973);
  float lead=cityVein(bead,.017,slotAA.y);
  float spread=.116*exp(-bead*14.)+.039*exp(-bead*4.3);
  float guide=(.38+1.19*psBedNight+1.65*cityWave(cityWorld));
  diffuseColor.rgb*=1.-cityVein(bead,.031,slotAA.y)*.71;
  totalEmissiveRadiance+=vec3(.196,.703,.771)*guide*(lead+spread);
  totalEmissiveRadiance+=relay*(vec3(.14,.62,.65)*(line+bus)*.63+pin*vec3(1.6,.68,.19));
`;

const landing=/* glsl */ `
  vec2 pad=vCityPad.xz;
  float radius=length(pad);
  float aa=max(.0006,.57*fwidth(radius));
  vec2 ray=pad/max(.079,radius);
  float offset=psBedNoise(psBedPos.xz*5.9);
  float swirl=psBedNoise(ray*7.+radius*5.4);
  float blade=psBedNoise(ray*73.+radius*18.3+swirl*1.72);
  float sweep=smoothstep(.41,.71,radius)*(1.-smoothstep(.75,.96,radius));
  float dust=sweep*(.024+.114*blade+.126*swirl+.064*offset);
  vec2 skid=mat2(.985,.172,-.172,.985)*pad;
  float landingGroove=psBedNoise(skid*vec2(228.,8.));
  float run=cityVein(abs(skid.x)-.274,.041,aa+.014)
      *(1.-smoothstep(.232,.59,abs(skid.y+.103)));
  float rubber=run*(.39+.59*landingGroove);
  float jet=length(abs(skid)-vec2(.277,.201));
  float heat=1.-smoothstep(.047,.257,jet+.151*(offset-.5));
  float fringe=psBedNoise(psBedPos.xz*1.7);
  float haz=radius+.101*(swirl-.5)+.091*(fringe-.5)+.046*(offset-.5);
  float anneal=(1.-smoothstep(.18,.419,haz));
  vec3 temper=mix(vec3(.064,.076,.102),vec3(.214,.114,.043),smoothstep(.19,.34,haz));
  temper=mix(temper,vec3(.066,.034,.073),cityVein(haz-.232,.028,.033));
  float spatter=smoothstep(.54,.89,offset*.67+.45*fringe);
  float arc=cityVein(haz-.305,.021,.044)*smoothstep(.31,.67,swirl);
  float dual=cityVein(abs(skid.x)-.279,.013,aa+.008)*(.41+.33*landingGroove)
    *(1.-smoothstep(.114,.517,abs(skid.y-.081+.08*fringe)));
  vec2 track=mat2(.916,.401,-.401,.916)*pad;
  float trail=cityVein(abs(track.x+.074*track.y*track.y)-.275,.027,aa+.017)
      *(1.-smoothstep(.15,.61,abs(track.y-.14)))*(.64+.32*landingGroove);
  float deck=step(-.001,vCityPad.y);
  float hoop=cityVein(radius-.54,.009,aa)*smoothstep(.1,.71,offset);
  vec3 pigment=mix(diffuseColor.rgb,vec3(.48,.367,.19),dust);
  pigment=mix(pigment,vec3(.763,.685,.498),.61*hoop);
  float vents=cityVein(abs(skid.x)-.257,.006,aa)*step(.69,landingGroove);
  float burn=heat*(.52+.44*swirl+.29*spatter);
  float missing=smoothstep(.606,.827,.21*swirl+.51*offset+.28*fringe)+.426*burn;
  float paint=step(.796,radius)*(1.-step(.946,radius));
  pigment=mix(pigment,vec3(.079,.091,.091),paint*min(.81,missing*.89));
  pigment=mix(pigment,temper,anneal*.83);
  pigment=mix(pigment,vec3(.012,.009,.006),min(.92,.78*burn+.59*arc+.239*spatter*anneal));
  pigment*=1.-min(.89,.78*trail+dual*.75+vents*.42);
  totalEmissiveRadiance*=1.-min(.9,missing*.54+rubber*.38+dual*.39);
  roughnessFactor+=.22*arc+.15*trail-.121*anneal+.11*missing;
  psBedSlope.xz+=ray*(swirl-.5)*(.056+.134*arc)+skid*dual*.08;
  diffuseColor.rgb=mix(diffuseColor.rgb,pigment*(1.-.57*rubber),deck);
  roughnessFactor+=deck*(.39*dust-.143*rubber+.159*heat+.052*(offset-.5));
`;

// The low areas match the world frequencies in the wet-ground resolve.
// Radial capillary waves contribute to direct highlights and the sky BRDF.
const puddles=/* glsl */ `
  float frontX=psBedRegion.x;
  float edgeFade=smoothstep(frontX-.4,frontX+.4+psBedRegion.w,psBedPos.x);
  float localPools=mix(psBedRegion.z,psBedPools,edgeFade);
  float localRain=psBedRain*(psBedLattice>0.?smoothstep(frontX-.4,frontX+.4,psBedPos.x):1.);
  if(localPools>.006&&psBedPos.y<20.){
    vec2 p=psBedPos.xz;
    float low=.67*psBedNoise(p*.54)+.23*psBedNoise(p*1.87)+.1*psBedNoise(p*7.52);
    float edge=.87-.56*localPools;
    float basin=smoothstep(edge,edge+.078,low+psBedLow)*min(1.,localPools*5.);
    diffuseColor.rgb*=1.-basin*.247;
    roughnessFactor=mix(roughnessFactor,.084,basin);
    psBedSlope*=1.-.92*basin;
    if(basin*localRain>.003&&psBedNear>.01){
      vec2 cell=p*2.71;
      float phase=cityFleck(floor(cell));
      vec2 centre=fract(cell)-.29-.41*vec2(phase,cityFleck(floor(cell)-78.));
      float d=length(centre);
      float life=fract(psBedClock*1.43+phase*91.);
      float ring=d-.31*life;
      float push=cos(ring*96.)*(1.-smoothstep(.0,.13,abs(ring)))*(1.-life);
      psBedSlope.xz+=centre/max(.001,d)*push*.157*localRain*basin*psBedNear;
    }
  }
`;

const materials={induction,atrium:stone+atrium,shell:stone,landing};
export function ground(game){
  let routes,patios;
  const stats={textureBytes:0,applied:{}};
  function apply(shader,name){
    if(!Object.hasOwn(materials,name)||shader.fragmentShader.includes('psBedNoise'))return;
    if(name==='atrium'){
      if(!routes){
        routes=footfall(game.city);
        patios=courts(game.city);
        stats.textureBytes=mipBytes(routes.image.width)/4+patios.map.image.data.byteLength;
      }
      shader.uniforms.psBedRoutes={value:routes};
      shader.uniforms.psCourtCells={value:patios.map};
      shader.uniforms.psCourtAxes={value:patios.origins};
      shader.uniforms.psCourtSeats={value:patios.seats};
    }
    shader.uniforms.psBedClock=game.uniforms.uTime;
    shader.uniforms.psBedNight=game.uniforms.uNight;
    shader.uniforms.psBedPools=game.uniforms.uPuddles;
    shader.uniforms.psBedRain=game.uniforms.uRain;
    shader.uniforms.psBedRegion=game.uniforms.uDistrictWet??{value:new T.Vector4(-99999,0,0,0)};
    shader.uniforms.psBedLattice=game.uniforms.uLattice??{value:0};
    stats.applied[name]=(stats.applied[name]??0)+1;
    // Insert the helpers after cityFleck, before the standard lighting pass.
    shader.fragmentShader=shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,`
      uniform float psBedClock,psBedNight,psBedPools,psBedRain,psBedLattice;
      uniform vec4 psBedRegion;
      ${name==='atrium'?'uniform sampler2D psBedRoutes,psCourtCells;uniform vec4 psCourtAxes[64],psCourtSeats[64];':''}
      ${noise}
      void main() {`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec3 psBedSlope=vec3(0.);
        {
          vec3 psBedPos=${name==='landing'?'vCityPosition':'cityWorld'};
          float psBedNear=1.-smoothstep(6.,22.,distance(cameraPosition,psBedPos));
          float px=max(.001,length(fwidth(psBedPos.xz)));
          float atten=1.-smoothstep(.015,.056,px);
          vec2 grains=vec2(cityFleck(floor(psBedPos.xz*89.)),cityFleck(floor(psBedPos.zx*72.)))-.5;
          psBedSlope.xz+=grains*.074*psBedNear*atten;
          float psBedLow=0.;
          ${materials[name]}
          ${name==='induction'||name==='atrium'?puddles:''}
          roughnessFactor=clamp(roughnessFactor,.095,.959);
        }`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*psBedSlope);`);
    game.materials.specularAA?.apply(shader,'ground');
  }
  return {apply,stats,dispose(){routes?.dispose();patios?.map.dispose();}};
}
