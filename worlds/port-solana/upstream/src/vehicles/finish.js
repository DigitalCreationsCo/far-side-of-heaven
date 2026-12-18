import * as T from 'three';
import {coat} from './coating.js';

// One paint / trim / lamp shader for the entire fleet. Mechanical pivots are baked per vertex.
// The final five attributes vary per instance and are shared between glazing and opaque draws.
const mechanics=`
attribute vec4 pivot,finish;
attribute vec4 drive,ride,signals,wound,motion;
varying float vCoverage,vPhase;
varying vec4 vFinish;
varying vec4 vState;
varying vec3 vShell;
varying vec2 vLabel;
varying float vSpeed;
mat2 swivel(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
`;
const joints=`
vec3 carPoint=position-pivot.xyz;
float part=pivot.w;
int corner=int(mod(part,10.0))-1;
if((part==26.&&ride.w==1.)||(part==27.&&ride.w==-1.))carPoint=vec3(0.);
// A hard vertical climb also loads the fan while forward speed is low.
// Stopped engines keep their vanes and stators visible on a falling wreck.
float fanRate=(int(round(signals.x))&2048)!=0 ? max(abs(signals.w),(ride.y-.495)*82.) : 0.;
if(finish.w== -9. && fanRate<11.)carPoint=vec3(0.);
if(part==20.||part==21.||part==31.||part==32.){
  mat2 fan=swivel((part==20.||part==31.)?drive.y:-drive.y);
  carPoint.xz*=1.-smoothstep(12.,25.,fanRate);
  carPoint.xz=fan*carPoint.xz;objectNormal.xz=fan*objectNormal.xz;
}
if(part>=30.&&part<=32.){
  mat2 tilt=swivel(motion.y*ride.w);
  carPoint.yz=tilt*carPoint.yz;objectNormal.yz=tilt*objectNormal.yz;
}else if(part==33.||part==34.){
  float door=((int(round(signals.x))&2048)!=0)?1.-ride.w:0.;
  mat2 hatch=swivel((part==33.?-1.29:1.29)*door);
  carPoint.xy=hatch*carPoint.xy;objectNormal.xy=hatch*objectNormal.xy;
}else if(part==35.){
  float vectorAngle=.087+1.39*abs(ride.z)+.36*drive.x*sign(pivot.x);
  mat2 louvre=swivel(-mix(1.143,vectorAngle,ride.w));
  carPoint.yz=louvre*carPoint.yz;objectNormal.yz=louvre*objectNormal.yz;
}else if(part==36.){
  // Linear actuator inboard end stays in the cylinder while the outboard
  // clevis follows the rotating trunnion. Both use the same local pivot.
  float span=abs(carPoint.z);
  float travel=1.-smoothstep(.67,1.16,abs(carPoint.x)/max(.01,span));
  mat2 ram=swivel(travel*ride.w*motion.y);
  carPoint.yz=ram*carPoint.yz;objectNormal.yz=ram*objectNormal.yz;
}else if(part==37.&&motion.z<.5){
  carPoint=vec3(0.);
}else if(part==38.||part==39.){
  float slide=(part==38.?drive.z:drive.w);
  carPoint.x+=sign(pivot.x)*.114*smoothstep(0.,.22,slide);
  carPoint.z-=1.12*smoothstep(.12,1.,slide);
}else if(part==40.||part==41.){
  mat2 swing=swivel(motion.w*(part==40.?-1.91:1.84));
  carPoint.yz=swing*carPoint.yz;objectNormal.yz=swing*objectNormal.yz;
}else if(part==43.){
  mat2 yoke=swivel(1.14*motion.y);
  carPoint.xy=yoke*carPoint.xy;objectNormal.xy=yoke*objectNormal.xy;
}else if(part==42.){
  float up=.063+.408*smoothstep(8.,54.,signals.w)+.23*float((int(round(signals.x))&2)!=0);
  mat2 angle=swivel(up);
  carPoint.yz=angle*carPoint.yz;objectNormal.yz=angle*objectNormal.yz;
}else if(part==22.){
  mat2 fold=swivel(-1.55*(1.-ride.x));
  carPoint.yz=fold*carPoint.yz;objectNormal.yz=fold*objectNormal.yz;
  carPoint*=mix(.07,1.,smoothstep(0.,.4,ride.x));
  carPoint.y+=.049*(1.-ride.x);
}else if(part==23.){
  mat2 nozzle=swivel(-ride.z);
  carPoint.yz=nozzle*carPoint.yz;objectNormal.yz=nozzle*objectNormal.yz;
}else if(part==24.||part==25.){
  mat2 gull=swivel(part==24.?drive.z*1.5:-drive.w*1.5);
  carPoint.xy=gull*carPoint.xy;objectNormal.xy=gull*objectNormal.xy;
}
if(part==17.){
  float travel=fract(signals.x)*2.5;
  carPoint.x-=.113*smoothstep(0.,.17,travel);
  carPoint.z-=1.473*smoothstep(.09,1.,travel);
}
if(part==15. && signals.y<.46)carPoint=vec3(0.);
if(signals.z<0. && part==16.){
  float collapse=smoothstep(.04,.59,carPoint.y);
  carPoint.z+=collapse*(.176+.139*cos(17.*pivot.x+4.7*pivot.z));
  carPoint.y-=collapse*(.241+.053*cos(31.*carPoint.x));
}
if((part>=1.0 && part<=4.0)||(part>=11.0 && part<=14.0)){
  if(part<10.0){
    float diff=corner%2==0?motion.z:-motion.z;
    mat2 spin=swivel(corner>=2 ? motion.w+diff : drive.y+diff);carPoint.yz=spin*carPoint.yz;objectNormal.yz=spin*objectNormal.yz;
  }
  if(corner<2){
    float tangent=tan(drive.x);
    float inside=corner==0?1.:-1.;
    float ackermann=atan(tangent,max(.2,1.-inside*motion.y*tangent));
    mat2 turn=swivel(-ackermann);carPoint.xz=turn*carPoint.xz;objectNormal.xz=turn*objectNormal.xz;
  }
  carPoint.y+=ride[corner];
}else if(part==5.0 || part==6.0){
  mat2 door=swivel(part==5.0?drive.z:-drive.w);
  carPoint.xz=door*carPoint.xz;objectNormal.xz=door*objectNormal.xz;
}else if(part==7.0 || part==8.0){
  mat2 rotor=swivel(drive.y);
  if(part==7.0){carPoint.xz=rotor*carPoint.xz;objectNormal.xz=rotor*objectNormal.xz;}
  else{carPoint.yz=rotor*carPoint.yz;objectNormal.yz=rotor*objectNormal.yz;}
}else if(part==9.0){
  mat2 turn=swivel(drive.x*5.0);carPoint.xy=turn*carPoint.xy;objectNormal.xy=turn*objectNormal.xy;
}
carPoint+=pivot.xyz;
float crush=0.;
if(wound.w>0. && (part==0. || part==5. || part==6.)){
  vec3 d=position-wound.xyz;
  crush=(1.-smoothstep(0.,.39+wound.w,length(d)))*wound.w;
  carPoint-=normalize(wound.xyz+vec3(0.,-.32,.001))*crush*(.88+.12*sin(dot(d,vec3(32.,21.,24.))));
}
vShell=position;
vSpeed=finish.w== -9.?fanRate:signals.w;
if(finish.w==23.&&uv.y>1.)vSpeed=max(0.,instanceMatrix[3].y);
vCoverage=motion.x;
vPhase=fract(signals.x)*10.;
vFinish=finish;
vState=vec4(signals.xyz,crush);
vLabel=uv;
if(vLabel.x>.81)vLabel.y-=floor(signals.y*63.99)/64.;
if(finish.w==-10.)vLabel=(position-pivot.xyz).xz;
`;

export function finishes(game,atlas){
  function build(panes){
    const hook=shader=>{
      shader.uniforms.vhClock=game.uniforms.uTime;
      shader.uniforms.vhJitter=game.uniforms.uDitherPhase||{value:0};
      shader.uniforms.vhNight=game.uniforms.uNight;
      shader.uniforms.vhAtlas={value:atlas};
      shader.vertexShader=mechanics+shader.vertexShader
        .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+joints)
        .replace('#include <uv_vertex>',`
          #include <uv_vertex>
          #ifdef USE_NORMALMAP
            vNormalMapUv=position.xz+position.y*vec2(.42,.83);
          #endif
        `)
        .replace('#include <begin_vertex>','vec3 transformed=carPoint;')
        .replace('#include <color_vertex>',`
          #include <color_vertex>
          vColor.rgb=color*mix(vec3(1.),instanceColor,finish.z);
          if(finish.w==-1.)vColor.rgb*=mix(.385,1.,step(.347,signals.y));
        `);
      shader.fragmentShader=`
        uniform float vhClock,vhNight,vhJitter;
        uniform sampler2D vhAtlas;
        varying vec4 vFinish,vState;
        varying vec3 vShell;
        varying vec2 vLabel;
        varying float vSpeed,vCoverage,vPhase;
      `+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          float vhGrain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(vCoverage<1.){
            float mask=fract(52.982*fract(dot(gl_FragCoord.xy+vhJitter,vec2(.06711056,.00583715))));
            if((vCoverage>=0.&&mask>vCoverage)||(vCoverage<0.&&mask<=-vCoverage))discard;
          }
          float vhDirt=(1.-smoothstep(.16,.85,vShell.y))*(.048+.161*vState.y)*(.88+.24*vhGrain);
          // Fine directional tooling on the unpainted compressor parts.
          if(vFinish.y>.7&&vFinish.z<.1&&vState.z>0.){
            float mm=(vShell.y+.016*sin(vShell.x*9.))*1684.;
            float abrasion=sin(mm+.49*sin(mm*.376)+vShell.z*13.)*.027+.014*(vhGrain-.5);
            diffuseColor.rgb*=1.+abrasion;
          }
          diffuseColor.rgb*=mix(1.,1.-vhDirt,vFinish.z);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.069,.056,.05),smoothstep(.01,.21,vState.w)*.66);
          if(vLabel.x>=0.&&abs(vFinish.w+10.)>.25){
            vec3 ink=texture2D(vhAtlas,vLabel).rgb;
            if(vLabel.x<.0999 && vLabel.y<.126 && ink.r<.019)discard;
            diffuseColor.rgb*=ink;
          }
          // Stable soot and patches of heat-oxidised metal in local body space.
          if(vState.z<0.){
            vec3 p=vShell*vec3(4.1,5.4,4.4);
            float flecks=fract(sin(dot(floor(p*31.),vec3(41.7,13.9,87.1)))*15497.1);
            p+=.29*sin(p.yzx*3.2+sin(p.zxy*7.71))+.12*sin(p.zxy*17.43);
            float scale=sin(p.x+cos(p.z))+sin(p.y*2.3+p.z)+cos(p.z*1.6-p.y);
            float rust=smoothstep(.48,2.13,scale+.27*sin(8.*p.y+6.*p.z));
            vec3 charColor=mix(vec3(.008,.008,.009),vec3(.054,.039,.03),rust);
            float blister=smoothstep(.63,.94,flecks)*smoothstep(.34,.95,scale);
            float primer=smoothstep(.806,.958,sin(2.9*p.x+p.z+1.5*cos(p.y*1.17))*.39+scale*.21+.24);
            charColor=mix(charColor,vec3(.086,.081,.077),primer*.718);
            charColor+=blister*.028;
            float ash=smoothstep(.34,.87,scale*.26+sin(p.x*6.+p.y*3.+sin(p.z*8.))*.14);
            diffuseColor.rgb=mix(charColor,vec3(.119,.117,.109),ash*.43)
              *(.74+.41*flecks);
          }
          if(vFinish.w== -1. && vState.z>0.)diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.127*vState.y),vec3(.148),smoothstep(8.,32.,vSpeed)*.82);
          ${panes?`
          if(vState.z<.001)discard;
          if(vFinish.w< -8.5){
            float visibility=smoothstep(11.,24.,vSpeed);
            if(visibility<.003)discard;
            float pass=16.*6.2831853*vLabel.x+vhClock*(89.+.35*vSpeed)+vLabel.y*vLabel.y*11.;
            float pulse=sin(pass)+.33*cos(pass*2.01);
            float ridges=sin(vLabel.y*79.)+.38*cos(vLabel.y*161.);
            diffuseColor.a=visibility*(.914+.031*ridges+.036*pulse+.054*step(.951,vLabel.y));
            diffuseColor.rgb=diffuseColor.rgb*(1.+.21*pulse+.19*ridges)+vec3(.048,.059,.067)*(.8+.32*ridges);
          }else if(vFinish.w< -1.5){
            int zone=int(round(-vFinish.w))-2;
            if((int(round(vState.x)) & (64<<zone))!=0){
              vec3 p=vShell*36.;
              float chip=fract(sin(dot(floor(p),vec3(9.9,13.4,17.3)))*4371.71);
              // Narrow shattered remnants inside the frame, no opaque glass sheet.
              if(chip<.56||vShell.y>.983+.066*chip)discard;
              diffuseColor.rgb=vec3(.41,.58,.61);
            }
          }
          if(vState.w>.006){
            vec3 grid=floor(vShell*39.);
            float chip=fract(sin(dot(grid,vec3(87.17,13.451,78.21)))*1515.37);
            if(vState.w>.067+chip*.063)discard;
            diffuseColor.rgb+=vec3(.47,.57,.61)*step(.807,chip);
          }
          `:''}
        `)
        .replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          roughnessFactor=clamp(vFinish.x+.005*(vhGrain-.5)+vhDirt*vFinish.z*.48+vState.w,.048,1.);
          metalnessFactor=vFinish.y;
          if(vState.z<0.){
            float edge=1.-abs(dot(normal,normalize(vViewPosition)));
            float oxide=smoothstep(.59,.886,edge)*smoothstep(.021,.075,diffuseColor.r);
            roughnessFactor=.963-.287*oxide;metalnessFactor=.042+.252*oxide;
          }
          diffuseColor.rgb*=mix(1.,1.08,vFinish.z);
          ${panes?`if(vFinish.w>8.5&&vFinish.w<9.5)diffuseColor.a=.174; if(vFinish.w> -8.5)diffuseColor.a+=.45*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);`:''}
        `)
        .replace('#include <lights_physical_fragment>',`
          #include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat*=(1.-smoothstep(.28,.54,vFinish.x))*${panes?'1.':'mix(.18,1.,vFinish.z)'};
            material.clearcoatRoughness+=vFinish.z*(.005+vhDirt*.12);
            if(vState.z<0.)material.clearcoat=0.;
          #endif
        `)
        .replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          int id=int(round(vFinish.w)),bits=int(round(vState.x));
          if(id>0 && vState.w<.062 && vState.z>.0){
            bool on=(bits&1)!=0, stop=(bits&2)!=0;
            bool side=(bits&(vShell.x>0.?8:16))!=0;
            float blink=step(.48,fract(vhClock*1.57));
            float phase=fract(vhClock*2.45+vPhase);
            float strobe=mix(.24,1.,1.-step(.16,mod(phase,.25)))*step(.5,fract(phase+(id==6?0.:.5)));
            vec3 lamp=vec3(0.);
            if(id==1)lamp=((bits&1024)!=0?vec3(1.,.605,.284):vec3(1.,.853,.684))*(on?mix(2.5,38.,vhNight*vhNight):.032);
            if(id==2)lamp=vec3(1.,.006,.001)*(stop?26.:(on?8.8:0.));
            if(id==3)lamp=vec3(1.,.003,.002)*(stop?2.5:(on ? .35:0.));
            if(id==4 && (bits&4)!=0)lamp=vec3(5.);
            if(id==5 && side)lamp=vec3(16.,3.6,.09)*blink;
            if((id==6||id==7) && (bits&32)!=0)lamp=(id==6?vec3(.01,.07,1.):vec3(1.,.01,.005))*strobe*36.;
            if((id==9||id==10)&&on)lamp=((bits&1024)!=0?vec3(1.,.63,.31):vec3(1.,.852,.662))*(id==9?mix(.018,.654,vhNight):mix(.055,15.5,vhNight*vhNight));
            if(id==8)lamp=diffuseColor.rgb*(.34+vhNight*2.);
            bool live=(bits&2048)!=0;
            if(live){
              if(id==11)lamp=vec3(13.,.31,.045);
              if(id==12)lamp=vec3(.03,9.,3.1);
              if(id==13)lamp=vec3(.85,.94,1.)*(fract(vhClock*.91+vPhase)<.053?56.:.29);
              if(id==14)lamp=vec3(.18,.69,1.)*mix(.46,2.36,vhNight);
              if(id==15)lamp=vec3(.53,.89,1.)*mix(74.,139.,smoothstep(0.,83.,vSpeed));
              if(id==16)lamp=vec3(1.,.438,.091)*((bits&32)!=0?(2.+strobe*38.):2.3);
              if(id==24||id==26){
                // Two tucked strip lights bounce off the front bulkheads.
                // The ribbed footrests pick up a narrower reflection.
                float dx=abs(vShell.x)-.39,dy=vShell.y-.639,dz=vShell.z-.733;
                float pool=exp(-18.*dx*dx-32.*dy*dy-10.*dz*dz);
                lamp=vec3(.0056,.073,.069)*(.022+.978*vhNight)*pool*(id==24?1.:.56);
              }
              if(id==25)lamp=vec3(.221,.904,.797)*(.396+1.06*vhNight);
              if(id==20)lamp=vec3(.18,.25,.003)*(.41+.84*vhNight);
              if(id==19)lamp=vec3(1.,.804,.519)*3.65;
              if(id==17)lamp=vec3(1.,.957,.902)*(on?mix(4.,34.,vhNight):1.29);
              if(id==18)lamp=vec3(1.,.014,.006)*(stop?23.:mix(1.48,10.,vhNight));
              if((bits&8192)!=0){
                if(id==17)lamp=vec3(1.,.146,.018)*7.;
                if(id==18)lamp=vec3(1.,.957,.902)*mix(3.,31.,vhNight);
              }
            }
            totalEmissiveRadiance+=lamp;
          }
        `);
      coat(shader,game,panes);
    };
    const opts={color:0xffffff,vertexColors:true,side:T.DoubleSide,wetness:false,roughness:.26,metalness:.44,
      onBeforeCompile:hook,key:panes?'fleetGlazing':'fleetPaint'};
    // Paint, carbon, glass and turbine alloys share one physical shader pair.
    // Surface maps are local to the aircraft rather than the district ground.
    const m=new T.MeshPhysicalMaterial({vertexColors:true,side:T.DoubleSide,roughness:.22,metalness:.43,
      clearcoat:panes?.91:1,clearcoatRoughness:panes?.052:.061,envMapIntensity:panes?1.29:1.42,
      transparent:panes,opacity:panes?.406:1,depthWrite:!panes});
    m.name=panes?'Laminated flight glazing':'Pearlescent airframe';
    m.forceSinglePass=true;
    return game.render.prepareMaterial(m,opts);
  }
  return [build(false),build(true)];
}
// The shadow silhouette follows the same pivots and crumple displacement as the
// colour pass, including an opening door, the steering axle and both rotors.
export function depthFinish(){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  depth.onBeforeCompile=shader=>{
    const transform=joints.slice(0,joints.indexOf('vShell=position;'));
    shader.vertexShader=mechanics+shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 objectNormal = normal;\n'+transform+'\nvec3 transformed=finish.w==-10.?pivot.xyz:carPoint;');
  };
  depth.customProgramCacheKey=()=>'vehicleDepth';
  return depth;
}
