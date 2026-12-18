import * as T from 'three';

// Port coordinates are metres, +Z towards the shipping channel. Assemble
// all fixed and moving sections into one draw. Only the carriages have
// non-zero vehicle indices. Their guides follow the taper of the spire.
const vertex=/* glsl */`
  attribute vec3 finish, tint;
  uniform float uTime;
  varying vec3 surface,paint,N,P;
  varying vec2 panel;
  varying float gate;
  void main(){
    vec3 point=position;
    gate=0.;
    if(finish.z>0.){
      float car=abs(finish.z);
      float cycle=fract(.026*uTime+.34*(car-1.));
      float height=smoothstep(.30,.94,cycle);
      float dir=car<1.5?-1.:1.;
      // Dwell at the concourse and close the loading doors before lift.
      gate=smoothstep(.01,.054,cycle)*(1.-smoothstep(.218,.299,cycle));
      point+=vec3(-dir*18.*height,339.*height,-54.*height);
      point.xz=mix(vec2(dir*5.,17.),point.xz,1.-smoothstep(.83,1.,height));
      // Open the loading doors on either side of the lower saloon.
      if(point.y<185.1)point.x+=dir*gate*.88;
    }
    P=(modelMatrix*vec4(point,1.)).xyz;
    N=mat3(modelMatrix)*normal;
    surface=finish;
    paint=tint;
    panel=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`;

const fragment=/* glsl */`
  uniform vec3 uFogColor,uSunDir,uSkyAmbient,uSunColor;
  uniform float uNight,terminalVisibility,uTime,stratus,uFogDensity;
  varying vec3 surface,paint,N,P;
  varying vec2 panel;
  varying float gate;
  float dice(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float band(float x,float halfWidth,float aa){
    return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(x));
  }
  void main(){
    vec3 n=normalize(N),v=normalize(cameraPosition-P);
    float kind=surface.x,occ=surface.y;
    float fresnel=pow(1.-max(.0,dot(n,v)),4.);
    float mu=max(0.,dot(n,uSunDir));
    vec3 sky=uSkyAmbient*(.46+.42*n.y);
    vec3 key=uSunColor*(.319*mu);
    vec3 illum=(sky+key)*occ;
    float glint=pow(max(.0,dot(normalize(uSunDir+v),n)),89.);
    vec3 lit=paint*illum+uSunColor*glint*.38*occ+fresnel*sky*.35;
    vec2 f=max(vec2(.035),fwidth(panel));
    float energy=.024+2.32*uNight;
    float waterline=smoothstep(-2.,5.,P.y);
    if(kind<.5){
      // Expansion seams, exposed upper rims and grime under overhangs.
      vec2 tile=panel/vec2(9.,4.2);
      float d=dice(floor(tile));
      float seam=band(fract(tile.x)-.5,.024,clamp(f.x/9.,.015,.46));
      lit*=.88+.19*d-.23*seam;
      lit+=.056*illum*band(fract(tile.y)-.5,.075,min(.39,f.y/5.));
    }else if(kind<1.5){
      // Four metre floors, two metre windows, denser mullions on the
      // ferry decks. Modulate by occupancy down to the angular limit.
      vec2 scale=vec2(3.05,4.05);
      vec2 cell=panel/scale;
      vec2 footprint=clamp(f/scale,.012,.49);
      float shade=dice(floor(cell)+21.);
      float unit=dice(floor(cell/vec2(5.,1.))+.41);
      float window=band(fract(cell.x)-.5,.354,footprint.x*.6)
                  *band(fract(cell.y)-.53,.285,footprint.y*.6);
      float dark=.76+.24*shade;
      vec3 glass=vec3(.047,.102,.144)*dark*(.24+illum)+sky*(.07+.54*fresnel);
      lit=mix(lit,glass,window);
      vec3 colour=mix(vec3(1.,.454,.123),vec3(.46,.76,1.),step(.825,unit));
      float occupied=smoothstep(.42,.72,.62*unit+.38*shade);
      float distanceFade=smoothstep(4.,13.,f.x);
      lit+=mix(colour*window*occupied*(.21+shade*.79),vec3(.137,.102,.079),distanceFade)*energy;
      if(surface.z>0. && P.y<186.){
        float door=1.-smoothstep(3.5,5.5,abs(panel.x-7.));
        lit+=gate*door*vec3(1.,.412,.095)*1.22;
      }
    }else if(kind<2.5){
      // Continuous recessed ceramic lighting.
      lit+=paint*(.16+.79*uNight);
    }else if(kind<3.5){
      // Widely spaced edge lamps along railings. Filter by the pixel
      // footprint to preserve the mean energy in long shots.
      float cell=panel.x/7.5;
      float light=band(fract(cell)-.5,.105,clamp(f.x/15.,.018,.45));
      float lamps=mix(light,.21,smoothstep(3.,10.,f.x));
      lit+=paint*(.13+1.75*uNight)*lamps;
    }else if(kind<4.5){
      float phase=cos(uTime*2.28+P.y*.12);
      lit+=paint*(.42+4.2*pow(max(.0,phase),13.));
    }else if(kind<5.5){
      // Magnetic coupler and the warm glow behind its bearing fins.
      float ripple=.84+.16*cos(uTime*2.6-P.y*.24);
      lit+=paint*(1.87+2.1*uNight)*ripple;
    }else{
      float x=fract(panel.x*.5);
      float rib=band(x-.5,.073,min(.46,f.x*.24));
      lit=mix(lit,lit*.50,rib);
    }
    // Spill from the amber service levels falls across the undersides
    // of the stepped passenger decks. The upper spine stays sky-lit.
    float quay=exp(-abs(P.y-42.)*.023)+.7*exp(-abs(P.y-111.)*.065);
    lit+=uNight*quay*vec3(.16,.056,.014)*paint*occ*(.63-.37*n.y);
    lit*=mix(.32,1.,waterline);
    float d=length(cameraPosition-P);
    // The maritime path crosses a shallow humid layer at the platform.
    // The intervening open ocean is clearer, especially above the decks.
    float tau=d*(.000027+.000148*stratus+.044*uFogDensity);
    tau*=.64+.36*exp(-max(0.,P.y)*.0037);
    vec3 scatter=mix(uFogColor,vec3(.007,.014,.026)+uFogColor*.44,uNight);
    vec3 trans=exp(-tau*vec3(.92,1.,1.13))*terminalVisibility;
    gl_FragColor=vec4(mix(scatter,lit,trans),1.);
  }`;

export function terminal(game,platform,shared,visibility){
  const position=[],normal=[],uv=[],finish=[],tint=[],index=[];
  const col=new T.Color();
  const ceramic=0xe2e6e4,pearl=0xf2ecdb,gunmetal=0x374551,glass=0x263944,
    rib=0x879398,flank=0x546771,bronze=0xb88959,keel=0x1b2b33,brass=0xd19950,
    gold=0xffb769,ice=0x96e3ff,copper=0xe47740,red=0xff3927;
  let car=0;
  const vector=new T.Vector3(),N=new T.Vector3(),Y=new T.Vector3(0,1,0);
  const basis=new T.Quaternion();
  const TAU=2*Math.PI;
  function vertexAt(x,y,z,nx,ny,nz,u,v,kind){
    position.push(x,y,z);normal.push(nx,ny,nz);uv.push(u,v);
    finish.push(kind,kind===1?.62:kind===6?.76:1,car);tint.push(col.r,col.g,col.b);
  }
  function quad(a,b,c,d){index.push(a,b,c,a,c,d)}
  // Frusta with elliptical plans. Arc length is tracked in metres so one
  // window has the same pitch on a narrow spire and an arrivals gallery.
  function skin(x,z,y,h,a,b,A,B,colour,kind=0,segments=48,caps=true){
    const first=position.length/3;
    col.setHex(colour);
    let u=0,px=0,pz=b;
    for(let i=0;i<=segments;i++){
      const t=TAU*i/segments,s=Math.sin(t),c=Math.cos(t);
      const X=s*a,Z=c*b;
      u+=Math.hypot(X-px,Z-pz);px=X;pz=Z;
      N.set(s/a,(s*s*(1-A/a)+c*c*(1-B/b))/h,c/b).normalize();
      vertexAt(x+X,y,z+Z,N.x,N.y,N.z,u,0,kind);
      vertexAt(x+A*s,y+h,z+B*c,N.x,N.y,N.z,u,h,kind);
      const j=first+i*2;
      if(i)quad(j-2,j,j+1,j-1);
    }
    if(!caps)return;
    for(const top of [0,1]){
      const f=position.length/3;
      for(let i=0;i<segments;i++){
        const t=TAU*i/segments;
        const X=Math.sin(t)*(top?A:a),Z=Math.cos(t)*(top?B:b);
        vertexAt(x+X,y+h*top,z+Z,0,2*top-1,0,X,Z,kind===5?5:0);
        if(i>=2)index.push(f,...(top?[f+i-1,f+i]:[f+i,f+i-1]));
      }
    }
  }
  const plate=(x,z,y,h,a,b,c,k=0,n=40)=>skin(x,z,y,h,a,b,a,b,c,k,n);
  const hub=(y,h,r,R,c,k=0)=>skin(0,0,y,h,r,r*.84,R,R*.84,c,k,80);
  const pylon=(x,z,y,h,r,c,k=0,n=9)=>plate(x,z,y,h,r,r,c,k,n);
  // Slender members use six sides. The ferrules close their open ends.
  function beam(x,y,z,X,H,Z,r,c,k=0,sides=6){
    const f=position.length/3;
    col.setHex(c);vector.set(X-x,H-y,Z-z);
    const l=vector.length();
    basis.setFromUnitVectors(Y,vector.normalize());
    for(let i=0;i<=sides;i++){
      const t=TAU*i/sides;
      N.set(Math.sin(t),0,Math.cos(t)).applyQuaternion(basis);
      const a=N.x*r,b=N.y*r,d=N.z*r;
      vertexAt(x+a,y+b,z+d,N.x,N.y,N.z,r*t,0,k);
      vertexAt(X+a,H+b,Z+d,N.x,N.y,N.z,r*t,l,k);
      const j=f+2*i;
      if(i)quad(j-2,j,j+1,j-1);
    }
  }

  // Three inhabited terraces hover over submerged pump housings. Leave
  // open gaps between them with separate cores and tension bracing.
  for(const row of [
    [-27,37,188,201,keel],[9,7,199,235,flank],[16,4,235,240,ceramic],
    [20,12,226,222,glass,1],[32,4,239,244,pearl],[36,1.7,244,244,ice,3],
    [37,9,217,196,keel],[44,13,184,181,gunmetal,1],[57,3,212,228,rib],
    [60,3,228,223,ceramic],[63,1.4,223,223,gold,3],[64,12,206,199,glass,1],
    [76,4,214,209,ceramic],[80,2,201,202,bronze],[82,12,157,147,keel,6],
    [94,7,169,183,ceramic],[101,17,158,155,glass,1],[118,5,170,173,pearl],
    [123,1.6,173,170,ice,3],[124,5,149,144,flank],[129,12,115,110,keel,6],
    [141,5,130,138,ceramic],[146,12,126,121,glass,1],[158,4,130,131,pearl],
    [162,2,127,125,gold,3]
  ])hub(...row);
  for(let i=0;i<28;i++){
    const a=i*TAU/28,x=Math.cos(a),z=Math.sin(a)*.84;
    beam(195*x,38,195*z,219*x,61,219*z,2.1,ceramic);
    beam(159*x,82,159*z,174*x,98,174*z,2,bronze);
    if(i%2)continue;
    pylon(208*x,208*z,16,44,4.2,flank);
    beam(114*x,123,114*z,134*x,145,134*z,2.2,pearl);
    pylon(241*x,241*z,35,6,1.2,gold,3);
  }
  // A high porcelain bearing tower. Split tapering ribs reveal the dark
  // glass core and the two vertical launch tracks from the harbour side.
  for(const row of [
    [163,62,76,61,glass,1],[225,8,65,67,bronze],[233,99,60,41,gunmetal,6],
    [331,11,59,55,glass,1],[342,3,56,52,ice,2],[345,109,42,26,glass,6],
    [453,21,32,38,ceramic],[473,9,37,35,glass,1],[482,3,37,33,gold,2],
    [485,27,32,24,gunmetal,6],[512,10,27,24,bronze],[522,24,23,19,ice,5],
    [546,4,22,22,pearl],[550,7,19,17,gold,5]
  ])hub(...row);
  for(let i=0;i<12;i++){
    const a=(i+.5)*TAU/12,x=Math.sin(a),z=Math.cos(a)*.84;
    const stations=[[117,165,6],[102,201,5.6],[73,267,4.9],[53,342,4.0],[38,428,3.3],[30,481,2.3],[23,546,1.8]];
    if(z<.71)for(let j=1;j<stations.length;j++){
      const [d,h,r]=stations[j-1],[D,H]=stations[j];
      beam(d*x,h,d*z,D*x,H,D*z,r,pearl,0,9);
      if(i%3===1)beam((d+r)*x,h,(d+r)*z,(D+r)*x,H,(D+r)*z,.74,ice,2);
    }
    beam(30*x,487,30*z,21*x,552,21*z,1.65,pearl);
    if(i%3===0)pylon(35*x,35*z,469,26,1.8,red,4);
  }
  for(const sign of [-1,1]){
    // Forked station buttresses follow the curve of the compression ring.
    for(const z of [-58,36]){
      const arc=[[197,66],[164,99],[120,147],[91,207],[65,271],[49,337],[35,435],[25,486]];
      for(let i=1;i<arc.length;i++){
        const [a,b]=arc[i-1],[c,d]=arc[i],r=8.3-i*.82;
        beam(sign*a,b,z*a/194,sign*c,d,z*c/194,r,ceramic,0,9);
        beam(sign*(a+8),b,z*a/194,sign*(c+8),d,z*c/194,1.4,bronze);
      }
    }
    for(const x of [10,23,36]){
      beam(sign*x,153,72,sign*x*.224,504,20,2.8,flank);
      beam(sign*x,153,75,sign*x*.224,504,23,.78,x===23?gold:ice,2);
    }
    // Two independently loaded climbers, with boarding bridge, lit doors,
    // carbon pressure hulls, wrap-around windows and capture shoes.
    plate(52*sign,85,159,5,41,16,ceramic,0,18);
    plate(62*sign,84,164,9,31,11,glass,1,16);
    plate(62*sign,84,173,2,33,12,pearl,0,16);
    const x=23*sign;
    car=sign<0?1:2;
    for(const [y,h,r,R,c,k=0] of [[164,6,7,13,flank],[170,4,13,14,brass],[174,11,14,14,glass,1],
      [185,2,14,14,ice,2],[187,15,14,12,ceramic],[202,10,12,9,glass,1],
      [212,2,9,9,gold,2],[214,8,9,4,pearl]]){
      skin(x,82,y,h,r,.82*r,R,.82*R,c,k,20);
    }
    for(const side of [-1,1]){
      beam(x+side*11,169,90,x+side*11,207,90,1,bronze);
      beam(x+side*8,172,92,x+side*8,202,92,.75,gold,2);
    }
    car=0;
  }

  // Open water between five projecting quays. Each pair of ferry slips
  // straddles a floating promenade with a shelter and landing beacons.
  function quay(x,z,width,reach){
    for(const d of [-.81,0,.81]){
      pylon(x,z+d*reach,-12,20,width*.73,keel,0,14);
      pylon(x,z+d*reach,6,3,width*.83,bronze,0,14);
    }
    plate(x,z,7,3.4,width,reach,flank,0,24);
    plate(x,z,10,1.4,width+1,reach+1,pearl,0,24);
    plate(x,z,11,1.3,width,reach,ice,3,24);
    plate(x,z-reach*.16,12,5,width*.6,reach*.72,glass,1,22);
    plate(x,z-reach*.16,17,2,width*.74,reach*.75,ceramic,0,22);
    for(const s of [-1,1]){
      const a=x+s*width*.61,b=z+reach*.64;
      pylon(a,b,11,10,.76,flank);
      pylon(a,b,21,2.2,1.1,s<0?red:ice,4);
    }
  }
  for(const sign of [-1,1]){
    // Island platform, perforated breakwater and slim pilot tower.
    const t=sign*331;
    for(let j=0;j<5;j++){
      const x=sign*(229+55*j);
      pylon(x,-81,-20,38,17,gunmetal,0,18);
      pylon(x,-81,3,6,19,rib,0,18);
      pylon(x,-81,16,3,20,ceramic,0,18);
      beam(x-19,17,-81,x+9,34,-81,2.3,flank);
    }
    skin(t,-83,17,12,158,60,193,82,flank,0,40);
    plate(t,-83,29,3,194,83,ceramic);
    plate(t,-83,32,1.5,193,82,gold,3);
    plate(t,-83,33,13,158,62,glass,1);
    plate(t,-83,46,4,168,68,pearl);
    plate(t,-83,50,1.6,159,65,ice,3);
    plate(t,-84,52,7,98,50,glass,1);
    plate(t,-84,59,2,103,51,rib);
    const h=sign>0?91:63;
    skin(t,-91,61,h,19,16,9,10,ceramic,6,24);
    skin(t,-91,h+55,8,13,13,29,24,bronze,0,22);
    plate(t,-91,h+63,8,29,24,glass,1,24);
    plate(t,-91,h+71,2,30,25,pearl,0,24);
    pylon(t,-91,h+73,1.8,21,ice,3,18);
    pylon(t,-91,h+74,38,1.2,flank);
    pylon(t,-91,h+112,2.6,1.2,red,4);
    for(const x of [-14,14])pylon(t+x,-91,h+74,11,.95,ceramic);
    // Thin roof blades over a glass transit hall and its train viaduct.
    for(let j=0;j<3;j++){
      const z=-47-j*35;
      for(let i=0;i<7;i++){
        const p=i/7,q=(i+1)/7;
        const a=sign*(181+266*p),b=sign*(181+266*q);
        const y=58+42*Math.sin(p*3.14159),Y=58+42*Math.sin(q*3.14159);
        beam(a,y,z,b,Y,z,2.65,pearl);
        if(i%2)beam(a,y,z,a,50,z,1.12,rib);
        if(j>0)beam(a,y,z,a,y,z+35,1.3,bronze);
      }
    }
    const dx=sign*400;
    quay(dx,76,24,121);
    quay(sign*249,118,18,138);
    for(const x of [277,293,450,464,481]){
      const tower=x%2?42:61;
      pylon(sign*x,-77,48,tower,1.3,flank);
      pylon(sign*x,-77,48+tower,2,1.48,x%2?ice:gold,4);
    }
    beam(sign*387,47,-107,sign*260,47,-107,2.5,pearl);
    for(let i=0;i<5;i++){
      const x=sign*(346+i*26),z=242-i*7;
      pylon(x,z,-9,15,7,gunmetal,0,12);
      pylon(x,z,6,3,9,pearl,0,12);
      pylon(x,z,9,1.7,7,gold,2,12);
      if(i<4)beam(x,4,z,x+sign*26,4,z-7,1.7,rib);
    }
    for(const x of [98,167]){
      const z=x===98?225:188;
      quay(sign*x,z,12,93);
    }
  }
  // Passenger hydrofoils at berth. Stagger their greenhouse canopies,
  // raked bridge fins, aft service hatches and mast/navigation lights.
  function ship(x,z,size,colour,turn){
    const s=size;
    const hull=(height,h,w,l,dx,dz,c,k=0)=>{
      plate(x+dx*s,z+dz*turn*s,height*s,h*s,w*s,l*s,c,k,24);
    };
    for(const side of [-1,1]){
      hull(-3,7,4.7,64,side*13,0,keel);
      hull(3,2,4.6,65,side*13,0,colour);
    }
    hull(4,5,19,69,0,0,ceramic);
    hull(8,1.55,19.1,67,0,0,gold,3);
    hull(9,5,17,58,0,-5,glass,1);
    hull(14,2,19,60,0,-5,pearl);
    hull(16,5,14,34,0,-17,glass,1);
    hull(21,2,15,37,0,-16,colour);
    hull(23,5,11,15,0,3,glass,1);
    hull(28,2,12,17,0,2,pearl);
    hull(30,1,11,16,0,2,ice,3);
    const mast=z-29*turn*s;
    beam(x,19*s,mast,x,39*s,mast-8*turn*s,1.63*s,ceramic);
    beam(x-6*s,35*s,mast-6*turn*s,x+6*s,35*s,mast-6*turn*s,.85*s,flank);
    pylon(x,mast-8*turn*s,39*s,2.1*s,1.35*s,red,4);
    for(const j of [-1,1]){
      const X=x+11*j*s;
      beam(X,14*s,z+11*s*turn,X,28*s,z-19*s*turn,1.4*s,colour);
      pylon(X,z+9*turn*s,17*s,2*s,1.25*s,j>0?ice:red,2);
    }
  }
  ship(-333,99,1.27,copper,1);
  ship(342,68,.95,ice,-1);
  ship(457,93,1.23,brass,1);
  ship(-448,34,.68,ceramic,-1);
  ship(-205,165,.91,flank,-1);
  ship(198,156,.77,pearl,1);
  ship(51,275,.88,brass,1);
  ship(-65,261,.73,ice,-1);
  // A utility tender lies broadside at the water gate.
  for(const row of [[-3,8,62,13,keel],[4,3,63,14,copper],[7,1.5,59,13,ice,3],
    [9,5,43,11,glass,1],[14,1.2,48,11,pearl]])plate(-247,311,...row);
  plate(-221,311,15,6,11,9,glass,1,18);
  plate(-221,311,21,2,13,10,ceramic,0,18);
  pylon(-233,311,15,21,.83,pearl);
  pylon(-233,311,36,1.7,1.1,red,4);

  const geom=new T.BufferGeometry();
  for(const [name,arr] of Object.entries({position,normal,uv,finish,tint}))
    geom.setAttribute(name,new T.Float32BufferAttribute(arr,name==='uv'?2:3));
  geom.setIndex(index);
  geom.computeBoundingSphere();
  const material=new T.ShaderMaterial({
    uniforms:{...shared,terminalVisibility:visibility},
    vertexShader:vertex,fragmentShader:fragment
  });
  const base=new T.Mesh(geom,material);
  base.name='Thread • Pelagic Transfer Terminal';
  base.userData.shadow='none';
  base.position.copy(platform);
  base.rotation.y=Math.atan2(-6330,-4421);
  base.frustumCulled=false;
  base.onAfterRender=()=>{base.frustumCulled=true};
  game.scene.add(base);
  return base;
}
