// The finish byte doubles as building use and a stable schedule identifier
// on glass quads. V contains the absolute storey. All panels along a facade
// keep the same lighting schedule regardless of mesh or level of detail.
export const occupancy=`
uniform float archHours;
float occupancyHash(vec2 s){
  vec3 v=fract(s.xyx*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
// RGB is the linear lamp colour. Alpha controls emission, including rolling
// changeovers at shift boundaries. A suite shares one switch across panes.
vec4 roomSchedule(float code,vec2 uv,float clock){
  float useType=floor((code-64.)/32.);
  float address=mod(code,32.);
  vec2 cell=floor(uv);
  float hour=archHours<9.?archHours+24.:archHours;
  float floorSeed=occupancyHash(vec2(address,cell.y+63.));
  float switchBank=floor((cell.x+mod(address,3.))/3.);
  float suite=occupancyHash(vec2(address*11.+switchBank,cell.y+9.));
  float bulb=occupancyHash(cell+vec2(address*11.,.93));
  float core=1.-step(1.,mod(cell.x+address,13.));
  float vacant=1.-step(.096,floorSeed);
  float power=0.;
  vec3 c=vec3(1.);
  if(useType==2.){
    // Office blocks empty by lease and by department. Some cleaners turn on
    // the entire floor, then switch off as they move up through the building.
    float endShift=18.35+1.93*suite+.53*floorSeed;
    float evening=1.-smoothstep(endShift-.22,endShift+.23,hour);
    float cleaning=1.-smoothstep(.47,.86,abs(hour-(18.7+floorSeed*5.5)));
    float late=step(.88,suite)*step(.21,bulb)*(1.-smoothstep(20.,23.,hour));
    power=(1.-vacant)*max(max(.59*evening,.68*cleaning),late*.45);
    c=mix(vec3(.91,.79,.622),vec3(.71,.836,.97),smoothstep(.54,.87,floorSeed));
    if(core>.5&&vacant<.5){power=.34;c=vec3(.61,.94,.81);}
  }else if(useType==3.){
    power=.49*(1.-smoothstep(20.+suite*3.,21.+suite*3.,hour))+.061;
    c=vec3(1.,.63,.318);
  }else{
    float group=useType==0.?bulb:mix(suite,bulb,.24);
    float arrival=16.02+group*6.71;
    float bed=21.51+4.79*suite+1.14*bulb;
    float living=smoothstep(arrival-.36,arrival+.24,hour)*(1.-smoothstep(bed-.36,bed+.25,hour));
    if(useType==4.)living=max(living,.51*step(.46,bulb));
    c=mix(vec3(1.,.389,.133),vec3(1.,.571,.246),suite);
    power=living*(.32+.47*bulb)*(1.-vacant);
    if(core>.5&&useType==1.){
      c=vec3(.62,.942,.762);power=.32;
    }else if(bulb>.927&&hour<25.){
      c=vec3(.136,.49,1.);
      power=.214+.036*sin(clock*8.+cell.x)+.023*sin(clock*3.71+address);
    }
  }
  return vec4(c,power);
}
`;
export function schedule(shader,hours){
  shader.uniforms.archHours=hours;
  shader.vertexShader='attribute float finish;varying float roomAddress;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nroomAddress=finish;');
  shader.fragmentShader='varying float roomAddress;\n'+occupancy+shader.fragmentShader
    .replace('float office=psStyle.y;', 'float office=roomAddress<128.||roomAddress>=192.?0.:psStyle.y;')
    .replace(/float lit=1\.-smoothstep\(psStyle\.x[^;]*;\s*vec3 lamp=[^;]*;/,`
      vec4 service=roomSchedule(floor(roomAddress+.5),uv,psClock);
      float lit=service.a;
      vec3 lamp=service.rgb;`)
    .replace('float fabric=1.-smoothstep(.46,.48,rand.y);',
      'float fabric=(1.-office)*(1.-smoothstep(.46,.48,rand.y));')
    .replace('float shade=smoothstep(.18+.78*key.y,.192+.78*key.y,st.y);',
      'float drop=mix(.18+.78*key.y,.53,step(.72,key.z));float shade=smoothstep(drop,drop+.016,st.y);')
    .replace('fixture*powered*.92','fixture*powered*.48')
    .replace('inside+=vec3(.036,.098,.22)*tv*flicker;', 'inside+=vec3(.036,.098,.22)*tv*flicker*(1.-office);');
}

// Keep the physical rooms in psSuite small. Only their switches are ganged
// across adjoining offices and apartments. The address and absolute floor
// keep the same lease at every LOD, including across a setback.
const leases=/* glsl */ `
    if(lobby<.5 && psSolarNight>.002){
      float pairStart=2.*floor(cell.y*.5);
      float floorId=psFHash(vec2(pairStart,address+19.))<.32?pairStart:cell.y;
      float offset=floor(26.*psFHash(vec2(floorId,address+74.)));
      // A different split in each 26-bay span gives two 6–20 bay tenancies.
      float block=floor((cell.x+offset)/26.);
      vec2 key=vec2(block+address*13.,floorId);
      float split=6.+floor(15.*psFHash(key));
      key.x=2.*key.x+step(split,mod(cell.x+offset,26.));
      float contract=psFHash(key+7.4);
      float lamp=psFHash(key+45.);
      residential=step(.46,psFHash(key+21.));

      // The garden is at level 30 of each 40-floor transfer. Plant rooms
      // halfway between gardens and entirely vacant levels stay dark.
      float openFloor=step(2.,mod(cell.y-9.,20.))*step(.119,row);
      float demand=mix(.397,.596,residential);
      power=openFloor*step(contract,demand)*(.48+.42*psFHash(key+68.));
      // A few individual rooms per minute. Both ends of the eight-minute
      // cycle are flat, with four seconds to bring each dimmer up or down.
      if(pane>.9986){
        float tick=fract(psSignalClock/480.+psFHash(cell+address+33.));
        power*=1.-smoothstep(.18,.189,tick)*(1.-smoothstep(.66,.669,tick));
      }
      // Linear lamp colours, 2700–3500 K residential and 4000 K office.
      c=mix(vec3(1.,.675,.407),mix(vec3(1.,.405,.118),vec3(1.,.566,.263),lamp),residential);
      if(pane<.009)c=vec3(.32,.55,.94);
      // One or two panes per blind. Glowing fabric catches the light
      // instead of punching black windows through the middle of a lease.
      float draw=psFHash(vec2(floor((cell.x+offset)*.5),cell.y+address));
      float hem=mix(.32,.67,draw);
      float blind=step(.42,draw)*smoothstep(hem-aa.y,hem+.022+aa.y,f.y);
      float fold=1.-smoothstep(.08+.26*draw,.106+.26*draw+aa.x,min(f.x,1.-f.x));
      float cloth=mix(blind,step(.31,draw)*fold,residential);
      float shade=mix(.18,cloth,nearPane);
      light=power*mix(depth,.123+.05*draw,shade)*(.69+.22*draw+.09*pane)
          *(.84+.24*site)*(1.-.33*skin)*(1.-.83*spandrel);
      atrium*=1.-psSolarNight;
    }
`;

// Scope these changes to the Buildings copy of the curtain shader. The
// compute monoliths share psLayerTrace and retain their own channel density.
export function towerCurtain(future){
  const source=future?.glsl??'';
  if(!future?.curtain)return source;
  return source.replace('glow=vec3(.19,.78,1.)*veins',`
  float nightWall=psSolarNight*(1.-lobby);
  float tracePower=.41+.59*front;
  veins*=mix(1.,tracePower*step(.7,psFHash(vec2(floor(channels.x),address+13.))),nightWall);
  bus*=mix(1.,tracePower*step(.7,psFHash(vec2(floor(q.x*.2+.5),address+23.))),nightWall);
  glow=vec3(.19,.78,1.)*veins`)
    .replace('vec3 interior=c*psSolarNight*light;',leases+'    vec3 interior=c*psSolarNight*light;');
}
