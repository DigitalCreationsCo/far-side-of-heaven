import * as T from 'three';
import { terminal } from './terminal.js';

// Local geocentric tangent frame: east +X, north -Z, zenith +Y.
// Distances for planetary calculations are expressed in Earth radii.
const earth = 6371000, radius = 1.86;
const latitude = 25.7 * Math.PI/180, longitude = .538;
const s = Math.sin(latitude), c = Math.cos(latitude);
const axis = new T.Vector3(0,s,-c);
const platform = new T.Vector3(7150,0,3890);
const docking = new T.Vector3(Math.sin(longitude)*radius,
  Math.cos(longitude)*radius*c-1,Math.cos(longitude)*radius*s).multiplyScalar(earth);

export const orbit = /* glsl */`
  uniform vec3 planetEye;
  uniform float systemPhase;
  float railMask(float width,float distanceFromCentre,float aa){
    return 1.-smoothstep(width-aa,width+aa,abs(distanceFromCentre));
  }
  vec3 orbitalRing(vec3 sky,vec3 ray,bool probe){
    // In the local east/zenith/south frame the orbital equator is tilted
    // 25.7 degrees. Solve in geocentric space, including the camera offset.
    const vec3 axis=vec3(0.,${s.toFixed(8)},-${c.toFixed(8)});
    const vec3 south=vec3(0.,${c.toFixed(8)},${s.toFixed(8)});
    float den=-dot(axis,ray);
    if(den<.14 || ray.y<=0.)return sky;
    vec3 p=planetEye+ray*(dot(axis,planetEye)/den);
    float dist=length(p);
    // At low angles the deck is seen edge-on. Looking up reveals the
    // broad collector terraces above the keel. The centreline and the
    // lift's orbital bearing always use the exact geocentric intersection.
    float profile=.68+1.06*smoothstep(.10,.69,ray.y);
    float t=(dist-${radius.toFixed(4)})/(.024*profile);
    if(abs(t)>3.2)return sky;
    float phi=atan(p.x,dot(p,south));
    float sector=(phi-${longitude.toFixed(5)})*15.27887454; // 96 orbital precincts
    float id=floor(sector+.5),u=sector-id;
    float aa=clamp(fwidth(t)*.60,.012,.81);
    float ax=clamp(fwidth(u)*.5,.002,.1);
    // The interval between the top collector deck and the ventral keel
    // is a continuous load path. Housing and collectors project beyond it.
    float body=railMask(.72,t,aa);
    float bay=fract(sector*4.+.5)-.5;
    float block=hash(vec2(floor(sector*4.+.5),.57));
    float hab=railMask(.43,bay,4.*ax)*railMask(.52+.14*block,t-.30,aa);
    float arrayPanel=railMask(.36,bay,4.*ax)*railMask(.24,t-1.035,aa);
    float spine=railMask(.082,t+.59,aa);
    float deck=railMask(.116,t-.52,aa);
    float seam=railMask(.042,bay-.43,4.*ax);
    float sill=railMask(.085,t-.07,aa);
    float shell=max(max(body,arrayPanel),hab);
    float spur=railMask(.025,u,ax)*railMask(1.06,t+.21,aa);
    float port=railMask(.094,u,ax)*railMask(.94,t+.20,aa);
    float major=1.-step(.5,abs(id));
    float collar=major*railMask(1.,length(vec2(u*5.7,(t+.13)*.47)),max(.05,aa*.44));
    float tower=major*railMask(.051,u,ax)*railMask(2.31,t-.25,aa);
    float skirt=major*railMask(.116,u,ax)*railMask(.15,t+1.73,aa);
    float berth=max(tower,max(skirt,collar));
    shell=max(max(spur,port),max(shell,berth));
    if(shell<.0001 && abs(u)>.22)return sky;
    // A cylinder cast by Earth eclipses only the anti-solar part of the
    // ring. The finite sun disc and atmosphere soften and redden its edge.
    float limb=length(cross(p,uSunDir));
    float behind=1.-step(0.,dot(p,uSunDir));
    float shadow=behind*(1.-smoothstep(.984,1.023,limb));
    float copper=behind*(1.-smoothstep(.985,1.14,limb));
    vec3 radial=p/dist;
    float light=dot(radial,uSunDir);
    float face=.69+.31*max(0.,-light);
    float night=1.-smoothstep(-.19,.08,uSunDir.y);
    vec3 white=mix(vec3(1.,.98,.91),vec3(1.,.65,.41),.74*night+.17*(1.-abs(uSunDir.y)));
    white=mix(white,vec3(1.,.24,.076),copper);
    float strength=mix(1.5,.26,night)*(1.-.996*shadow)*face;
    vec3 alloy=mix(vec3(.12,.165,.21),vec3(.77,.83,.89),smoothstep(-.12,.09,t));
    alloy=mix(alloy,vec3(.78,.81,.82)*(.75+.34*block),hab);
    alloy*=1.-(.54*seam+.43*sill);
    alloy+=vec3(.78,.75,.69)*(deck+.24*spine);
    float mirror=pow(max(0.,cos(phi*41.+uSunDir.x*5.8+block*1.35)),29.);
    vec3 arrayColour=vec3(.072,.15,.27)+vec3(1.,.94,.79)*(3.9*mirror+.28*railMask(.018,fract(sector*20.)-.5,ax*20.));
    alloy=mix(alloy,arrayColour,arrayPanel);
    alloy=mix(alloy,vec3(.48,.55,.67)*(.66+.55*step(-.35,t)),port);
    float bands=railMask(.085,fract(t*1.19+.32)-.5,min(.32,aa));
    vec3 ceramic=mix(vec3(.21,.30,.37),vec3(.88,.89,.83),smoothstep(-.06,.052,u));
    alloy=mix(alloy,ceramic*(.87-.45*bands)+.58*skirt,berth);
    float rim=railMask(.10,length(vec2(u*6.8,t*.54))-.87,max(.04,aa*.54))*major;
    alloy+=rim*.64+spur*.31;
    vec3 L=white*strength*alloy+vec3(.012,.021,.033)*(1.+.5*hab);
    if(!probe){
      float window=floor(sector*78.);
      float seed=hash(vec2(window,floor(t*4.+.3)));
      float occupied=smoothstep(.34,.87,hash(vec2(floor(sector*9.),7.)));
      float row=railMask(.092,t+.27,aa)+.61*railMask(.087,t-.41,aa);
      vec3 panes=mix(vec3(1.,.52,.208),vec3(.45,.82,1.),hash(vec2(floor(sector*15.),45.)));
      float power=night*(.52+1.62*shadow);
      L+=power*(panes*(.055+.64*occupied*seed*seed)*row+
         vec3(.19,.49,.67)*(.105*spine+.21*skirt+.37*rim));
      float portLight=exp(-u*u*3400.-(t+.61)*(t+.61)*4.6);
      float flash=.21+1.74*pow(max(0.,cos(uTime*2.68+id*8.)),19.);
      vec3 beacon=mix(vec3(.52,.85,1.),vec3(1.,.31,.094),step(.74,hash(vec2(id,1.2))));
      L+=beacon*(flash*portLight*night+.033*port)+vec3(.74,.93,1.)*rim*(.29+night);
    }
    // Increasing slant path at grazing angles attenuates blue before red.
    // Never cut the orbit at a fixed elevation or a longitude seam.
    float path=1./sqrt(.0011+ray.y*ray.y);
    float horizon=1.-smoothstep(.01,.29,ray.y);
    vec3 air=exp(-path*(vec3(.044,.058,.082)+horizon*vec3(.042,.068,.106)));
    air*=smoothstep(0.,.113,ray.y)*mix(.32,1.,smoothstep(.0,.247,ray.y))*(1.-.986*stratus);
    return mix(sky,L,air*shell);
  }

  vec3 orbitTraffic(vec3 ray){
    // Moving navigational lights follow inclined orbital great circles.
    vec3 light=vec3(0.);
    for(int i=0;i<5;i++){
      float k=float(i);
      vec3 n=normalize(vec3(sin(k*4.85+.3),.61+.4*cos(k*4.1),cos(k*4.85+.3)));
      float d=dot(n,ray);
      if(abs(d)>.009)continue;
      vec3 left=normalize(cross(vec3(0.,1.,0.),n));
      vec3 along=cross(n,left);
      float t=atan(dot(ray,along),dot(ray,left));
      float route=(t+uTime*(.007+k*.0013))*1.432394+3.46*k;
      float pos=fract(route+.5)-.5;
      float id=floor(route+.5);
      float heading=hash(vec2(id,k));
      if(heading<.32)continue;
      float wake=exp(-abs(d)*1720.-abs(pos)*mix(26.,69.,heading))*step(0.,pos);
      float head=exp(-d*d*510000.-pos*pos*172000.);
      light+=mix(vec3(.29,.65,1.),vec3(1.,.68,.36),heading)*(.067*wake+.82*head);
    }
    return light*smoothstep(.08,.29,ray.y);
  }

  vec3 ionosphere(vec3 ray){
    vec2 q=ray.xz/(ray.y+.27);
    float sheet=nebula(q*1.32+uTime*.0027);
    float arc=ray.y-.53-.14*sin(3.1*ray.x+.36*ray.z+sheet*3.);
    float wave=exp(-abs(arc)*11.);
    float pulse=.5+.5*cos(systemPhase*6.2831853+ray.z*3.2+sheet*5.);
    float filament=valueNoise(q*vec2(32.,7.)+sheet);
    return mix(vec3(.001,.005,.0075),vec3(.002,.006,.004),filament)*wave*pulse*filament;
  }
`;

export function orbitalParameters(game) {
  const origin=new T.Vector3(0,1,0),shade=new T.Vector4();
  const uniforms={planetEye:{value:origin},systemPhase:{value:0},bandShadow:{value:shade}};
  const p=new T.Vector3(),normal=new T.Vector3();
  function update() {
    origin.copy(game.camera.position).multiplyScalar(1/earth);
    origin.y+=1;
    uniforms.systemPhase.value=game.uniforms.uMeridianPulse?.value?.w ?? (game.uniforms.uTime.value*.125)%1;
    const sun=game.uniforms.uSunDir.value;
    const slope=-axis.dot(sun);
    shade.set(0,0,0,0);
    if(slope<.09 || sun.y<=.012) return;
    p.set(0,1,0).addScaledVector(sun,s/slope);
    const d=p.length()-radius;
    if(Math.abs(d)>.05)return;
    p.normalize();
    normal.copy(p).addScaledVector(axis,p.dot(sun)/slope);
    // Parallel collector rows cast a soft penumbra inside the wider band.
    shade.set(normal.x,normal.z,d*earth,1-T.MathUtils.smoothstep(Math.abs(d),.018,.05));
  }
  return {uniforms,update};
}

export function buildThread(game, shared, sampleClouds) {
  const visibility={value:1};
  const base=terminal(game,platform,shared,visibility);
  const start=platform.clone();start.y=553;
  const ribbon=new T.PlaneGeometry(1,1,96,1);
  // Interpolate unit endpoints, clipping depth at the far plane without
  // changing screen direction. At planetary range subpixel filtering is
  // critical for the wire, so expand its triangle strip in angular units.
  const cable=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{...shared,terminalVisibility:visibility,anchor:{value:start},dock:{value:docking},farLimit:{value:game.camera.far}},
    vertexShader:`
      uniform vec3 anchor,dock;
      uniform float farLimit;
      varying vec2 route;
      varying vec3 direction;
      void main(){
        vec3 a=anchor-cameraPosition,b=dock-cameraPosition;
        vec3 n=normalize(cross(a,b));
        vec3 point=mix(normalize(a),normalize(b),uv.x);
        direction=normalize(point);
        route=vec2(uv.x,uv.y*2.-1.);
        vec3 ray=direction+n*(route.y*.0096);
        float depth=length(point)/mix(1./length(a),1./length(b),uv.x);
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray*min(depth,farLimit*.98),1.);
      }`,
    fragmentShader:sampleClouds+`
      varying vec2 route;
      varying vec3 direction;
      uniform vec3 uSunDir,uFogColor;
      uniform float uTime,uNight,stratus,terminalVisibility;
      void main(){
        float s=route.x,x=abs(route.y);
        float w=.102+.244*pow(1.-s,1.53);
        float aa=max(.015,fwidth(route.y));
        float wire=clamp((min(w,route.y+.58*aa)-max(-w,route.y-.58*aa))/aa,0.,1.);
        float lane=s*7.+.079*sin(16.*s+uTime*.047)-uTime*.044;
        float p=fract(lane)-.5;
        float pod=exp(-p*p*448.-x*x*13.6);
        float glimmer=pow(max(0.,cos(17.*s+uTime*.94)),7.);
        float dotLight=exp(-p*p*164.-x*x*6.);
        float day=smoothstep(-.107,.02,uSunDir.y);
        float terminator=exp(-abs(uSunDir.y)*4.7);
        float cloud=cloudAt(normalize(direction)).a;
        float air=mix(.56,.92,s)*(1.-.67*stratus)*mix(.95,cloud,smoothstep(.12,.61,s));
        air*=mix(terminalVisibility,1.-stratus,smoothstep(.11,.78,s));
        float side=clamp(route.y/w,-1.,1.);
        float roundness=sqrt(max(0.,1.-side*side));
        float facet=side*sign(uSunDir.x+.28)*.9+roundness*.24;
        float key=smoothstep(-.21,.49,facet);
        vec3 direct=mix(vec3(1.19,1.27,1.34),vec3(2.85,1.46,.57),smoothstep(.06,.55,terminator));
        vec3 glint=mix(vec3(.057,.093,.134),direct,key);
        glint+=direct*(.26+.46*terminator)*pow(roundness,16.);
        vec3 hull=mix(vec3(.016,.029,.052)+vec3(.049,.096,.13)*key,glint,day);
        vec3 led=mix(vec3(.57,.86,1.),vec3(1.,.53,.17),step(.5,fract(lane*.5)));
        float lights=(pod+.096*dotLight)*(.39+.61*glimmer+.48*uNight);
        led=mix(led,vec3(1.,.88,.64),day);
        float coupler=exp(-s*29.-x*x*5.);
        hull+=vec3(1.86,.77,.20)*coupler;
        float a=max(wire,lights);
        gl_FragColor=vec4((wire*hull+lights*led*(2.36+day*glimmer*4.))/max(a,.001),min(1.,a)*air);
      }`
  });
  const thread=new T.Mesh(ribbon,cable);
  thread.name='Thread • equatorial lift';thread.frustumCulled=false;thread.renderOrder=960;thread.userData.shadow='none';
  game.scene.add(thread);
  let warm=false;
  thread.onAfterRender=()=>{warm=true};
  return function updateLift(){
    // Integrate the same 20% uniform + 80% exponential density used by
    // the city. Above optical depth 4.5 less than 1.2% reaches the eye.
    const eye=game.camera.position;
    const altitude=Math.max(0,eye.y)*.5;
    const layer=.2+.8*Math.exp(-altitude/Math.max(1,shared.uHazeHeight.value));
    const depth=eye.distanceTo(platform)*shared.uFogDensity.value*layer;
    visibility.value=1-T.MathUtils.smoothstep(depth,3.2,4.5);
    base.visible=!base.frustumCulled || visibility.value>0;
    thread.visible=!warm || visibility.value>0 || shared.stratus.value<1;
  };
}
