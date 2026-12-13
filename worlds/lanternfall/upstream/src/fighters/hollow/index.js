import {groundExterior} from '../contact/index.js';
import {gilt} from './foil.js';
import {tandem} from '../tandem/index.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The hull and the two forward hooks are lofted along Z. A station is
// [z, x, y, half breadth, half depth, roll]. Armour follows the same mould
// line as the pressure shell, including its tilt and the turn of the hooks.
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const TAU = Math.PI * 2, X = V(1), Y = V(0,1), Z = V(0,0,1);
const unit = p => THREE.MathUtils.clamp(p,0,1);
const coal = 0x25252e, iron = 0x48505a, steel = 0x7a8690, silver = 0xb6aba1;
const oxide = 0x72382b, copper = 0xc7764b, brass = 0xe4a669, dark = 0x12141a;
const colours = [0xa95637,0xba6544,0xc87446,0xb85d36,0xd08354];
const plates = [0x4a5159,0x565c62,0x41434c,0x60616b,0x383c46];
const spine = [
 [-10.25,0,-.18,.26,.25],[-9.75,0,-.16,.45,.42],[-8.3,0,-.15,.68,.56],
 [-6.85,0,-.09,1,.82],[-5.8,0,-.02,1.18,.98],[-4.55,0,.09,1.32,1.12],
 [-3.4,0,.07,1.35,1.27],[-2.65,0,0,1.26,1.35],[-2.2,0,-.04,1.23,1.21],
 [-1.1,0,-.09,1,1.05],[.6,0,-.1,.95,1],[2.9,0,-.04,1.08,1.04],
 [4.1,0,.07,1.62,1.18],[5.4,0,.15,2,1.34],[6.9,0,.25,1.98,1.18],
 [7.9,0,.29,1.33,.86],[9.15,0,.39,.41,.35],[9.36,0,.39,.32,.24]
];
const hook = [
 [-9.68,4.15,2.03,.052,.072,-.6],[-9.02,4.47,1.86,.16,.29,-.56],
 [-7.3,5.26,1.29,.34,.56,-.46],[-5.35,5.91,.51,.51,.81,-.25],
 [-3.3,6.36,-.23,.63,.92,.12],[-1.1,6.46,-.73,.65,.95,.26],
 [.5,6.25,-.89,.72,.84,.47],[2.25,5.79,-.78,.93,.81,.53],
 [4,5,-.3,1.12,.9,.48],[5.35,4.28,.17,1.28,1.09,.42],
 [6.8,3.74,.42,1.04,1,.48],[7.8,3.81,.6,.52,.62,.53],[8.8,4.04,.83,.12,.16,.6]
];
const nacelle = [
 [2.23,2.6,0,.75,.73],[2.85,2.6,0,1.03,1.07],[4.25,2.6,0,1.26,1.34],
 [5.54,2.6,0,1.34,1.4],[7.15,2.6,0,1.29,1.27],[8.38,2.6,0,1.16,1.18],
 [8.65,2.6,0,1,1],[9.28,2.6,0,.8,.79],[10.34,2.6,0,.96,.96]
];
const crown = [
 [-6.97,0,.56,.3,.22],[-6.37,0,.63,.62,.62],[-5.6,0,.71,.76,.96],
 [-4.62,0,.87,.82,1.05],[-3.75,0,1,.8,1.09],[-3.2,0,1,.73,.99],
 [-2.51,0,.93,.44,.58],[-2.32,0,.9,.25,.34]
];

function sample(stations,z,a,pad=0,s=1) {
  let i=1;
  while(i<stations.length-1 && stations[i][0]<z) i++;
  const b=stations[i], l=stations[i-1];
  const t=unit((z-l[0])/(b[0]-l[0]));
  const val=j=>(l[j]||0)*(1-t)+(b[j]||0)*t;
  const u=(val(3)+pad)*Math.cos(a), v=(val(4)+pad)*Math.sin(a), r=val(5);
  const p=V((val(1)+u*Math.cos(r)-v*Math.sin(r))*s,val(2)+u*Math.sin(r)+v*Math.cos(r),z);
  // Recess the flight deck inside the pressure shell. The unused cabin
  // volume at each end ramps up to meet the windscreen sills.
  if(stations===spine && Math.sin(a)>.83) {
    const fall=unit((z+6.64)/.72)*unit((-z-2.67)/.64);
    p.y-=fall*unit((Math.sin(a)-.83)*10)*.43;
  }
  return p;
}

// A brushed surface with long abrasion marks, micrometeorite pits and
// broad mottling. Channels drive albedo, roughness and relief together.
function millFinish() {
  let seed=29731;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216;
  const n=512, data=new Uint8Array(n*n*4);
  const fields=[8,32,64,128].map(w=>{
    const a=Float32Array.from({length:w*w},rand);
    return (x,y)=>{
      const U=x*w/n,V=y*w/n, i=Math.floor(U),j=Math.floor(V),u=U-i,v=V-j;
      const at=(x,y)=>a[(x%w)+(y%w)*w];
      return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
    };
  });
  for(let y=0,i=0;y<n;y++){
    const brush=rand()*8;
    for(let x=0;x<n;x++,i+=4) {
      let c=145+brush+fields[0](x,y)*39+fields[1](x,y)*27+
        fields[2](x,y)*14+fields[3](x/4,y)*24+rand()*15;
      if(rand()<.0022)c*=.39;
      const b=Math.min(255,c);
      data[i]=data[i+1]=data[i+2]=b; data[i+3]=255;
    }
  }
  const tex=new THREE.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipMapLinearFilter;
  tex.generateMipmaps=true; tex.needsUpdate=true;
  return tex;
}

function design() {
  const raw=new Map(), layout=new Map(), anchors={
    cockpit:V(0,1.16,-5.4), crew:[V(0,1.16,-5.4),V(0,1.47,-3.8)],
    engines:[], muzzle:V(0,-.18,-11), laser:V(0,1.68,-1.65),
    bay:V(0,-1.38,.55), rcs:[], rcsDirs:[]
  };
  let batch='fixed', origin=V(), n=0;
  function move(name='fixed',d=V()){
    batch=name; origin=d; layout.set(name,d);
  }
  move();
  // Bake all moving subassemblies into hinge space. Each surface category
  // becomes one indexed draw per hinge and geometry is shared across craft.
  function piece(g,c,material='skin',flat=false) {
    if(flat) {g=g.toNonIndexed();g.deleteAttribute('normal');}
    if(!g.attributes.normal)g.computeVertexNormals();
    const p=g.attributes.position, color=new THREE.Color(c);
    const rgb=new Float32Array(p.count*3), uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      rgb[i*3]=color.r; rgb[i*3+1]=color.g; rgb[i*3+2]=color.b;
      uv[2*i]=z*.43+x*.18; uv[2*i+1]=x*.48+y*.33;
    }
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(!g.index)g.setIndex(Array.from({length:p.count},(_,i)=>i));
    g.translate(-origin.x,-origin.y,-origin.z);
    const key=batch+'/'+material;
    if(!raw.has(key))raw.set(key,[]);
    raw.get(key).push(g); n++;
  }
  const orb=(at,w,h,d,c,mat='skin',nx=10,ny=6)=>{
    piece(new THREE.SphereGeometry(1,nx,ny).scale(w,h,d).translate(...at.toArray()),c,mat);
  };
  function beam(A,B,r,c,r2=r,N=6,m='skin'){
    const axis=B.clone().sub(A), mid=A.clone().lerp(B,.5);
    const g=new THREE.CylinderGeometry(r2,r,axis.length(),N,1,false);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y,axis.normalize()));
    piece(g.translate(...mid.toArray()),c,m);
  }
  function hoop(at,r,thick,c,axis=Z,m='skin',N=18) {
    const g=new THREE.TorusGeometry(r,thick,5,N);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z,axis));
    piece(g.translate(...at.toArray()),c,m);
  }
  function grid(points,nx,reverse=false) {
    const id=[],w=nx+1;
    for(let a=0;a<points.length-w;a++) {
      if(a%w===nx) continue;
      id.push(a,a+1,a+w, a+1,a+1+w,a+w);
    }
    const g=new THREE.BufferGeometry().setFromPoints(points);
    g.setIndex(reverse?id.reverse():id);
    return g;
  }
  function panel(st,s,z0,z1,a0,a1,pad,c,m='skin',steps=4,bevel=.018) {
    const zB=Math.min(bevel,(z1-z0)*.25),aB=Math.min(bevel,(a1-a0)*.25);
    const zs=[z0, ...st.map(v=>v[0]).filter(z=>z>z0+zB && z<z1-zB),z1];
    const as=Array.from({length:steps+1},(_,i)=>a0+aB+(a1-a0-2*aB)*i/steps);
    if(bevel>0) {
      zs.splice(1,0,z0+zB); zs.splice(-1,0,z1-zB);
      as.unshift(a0);as.push(a1);
    }
    const points=[];
    zs.forEach((z,j)=>as.forEach((a,i)=>{
      const edge=i===0 || j===0 || i===as.length-1 || j===zs.length-1;
      points.push(sample(st,z,a,pad-(edge&&bevel?pad+.005:0),s));
    }));
    piece(grid(points,as.length-1,s<0),c,m);
  }
  function shingle(st,s,cuts,rows,pad=.044) {
    for(let i=0;i<cuts.length-1;i++) {
      rows.forEach(([a,b,palette],j)=>{
        const lo=cuts[i]+.021,hi=cuts[i+1]-.021;
        const c=palette[(i*3+j*4+(s>0?0:2))%palette.length];
        panel(st,s,lo,hi,a+.017,b-.017,pad,c,'skin',Math.ceil((b-a)*3));
        if((st===spine||st===hook||st===nacelle)&&hi-lo>.38&&j<3&&lo>-8.36){
          for(const z of [lo+.066,hi-.066]){
            const t=a+.11,pt=sample(st,z,t,pad+.006,s);
            const p=sample(st,z,t,pad-.025,s);
            beam(p,pt,.036,coal,.032,6);
            beam(pt,sample(st,z,t,pad+.018,s),.021,j%2?steel:brass,.015,6);
          }
        }
      });
    }
  }

  // Carapace with staggered throat bands and a ventral keel.
  panel(spine,1,-10.25,9.36,0,TAU,0,coal,'skin',24,0);
  for(const s of [-1,1]){
    shingle(spine,s,[-10.16,-9.47,-8.21,-6.94,-6.4,-5.54,-4.74,-3.13,-2.42,-2.08],
      [[-1.55,-.54,plates],[-.54,.15,colours],[.15,.69,plates],[.69,1.56,plates]]);
    shingle(spine,s,[-2.07,-1.55,-.26,.61,2.4,3.22,4.19,5.9,6.25,7.77,8.86,9.29],
      [[-1.56,-.35,plates],[-.35,.64,plates],[.64,1.2,colours],[1.2,1.56,plates]]);
    for(let i=0;i<9;i++) {
      const z=-4.96+.168*i;
      panel(spine,s,z,z+.087,-.26,.05,.09,coal,'skin',2);
    }
    for(const [z0,z1] of [[-9.8,-8.4],[-7.8,-7.17],[-6.77,-6.55]]) {
      beam(sample(spine,z0,.26,.067,s), sample(spine,z1,.26,.067,s),.037,0xff172e,.031,6,'red');
    }
    // Paired crimson indicators with graphite seals, clear of panel studs.
    for(const z of [-5.32,-5.146]){
      const at=r=>sample(spine,z,.28,r,s),axis=at(.1).sub(at(0)).normalize();
      beam(at(.023),at(.068),.07,coal,.061,20);
      hoop(at(.067),.053,.0075,copper,axis,'skin',24);
      orb(at(.069),.018,.046,.046,0x800911,'lacquer',18,10);
      orb(at(.082),.011,.033,.033,0xff0724,'red',18,10);
    }
  }
  beam(V(0,-.18,-9.99),anchors.muzzle,.25,steel,.18,12);
  for(let i=0;i<4;i++) hoop(V(0,-.18,-10.27-i*.21),.186,.043,i===0?copper:iron);
  beam(V(0,-.18,-10.98),V(0,-.18,-11.006),.12,dark,.12,12);
  orb(V(0,.39,9.305),.354,.267,.11,iron);
  beam(V(0,.39,9.35),V(0,.39,9.418),.179,coal,.172,12);
  hoop(V(0,.39,9.41),.161,.019,copper);
  for(const x of [-.088,0,.088]) orb(V(x,.39,9.42),.026,.047,.022,0xff0728,'red',7,4);

  // Tandem, stepped pressure cabin with articulated pressure suits.
  tandem({anchors,orb,piece,beam,hoop});
  panel(crown,1,-6.97,-2.32,-.2,Math.PI+.2,.002,0x475362,'glass',52,0);
  for(const z of [-6.84,-6.19,-4.66,-3.12,-2.57]){
    panel(crown,1,z-.077,z+.077,-.19,Math.PI+.19,.046,iron,'skin',40);
    panel(crown,1,z-.026,z+.026,-.2,Math.PI+.2,.063,copper,'skin',40,.008);
  }
  for(const a of [.05,.22,Math.PI-.05,Math.PI-.22]) {
    panel(crown,1,-6.96,-2.38,a-.05,a+.05,.038,steel,'skin',2);
  }
  for(const s of [-1,1]){
    for(let j=0;j<19;j++){
      const z=-6.36+.193*j;
      orb(sample(crown,z,.22,.044,s),.025,.025,.025,brass,'skin',6,3);
    }
  }
  orb(V(0,1.17,-1.65),.55,.46,.58,iron);
  hoop(V(0,1.32,-1.65),.51,.055,copper,Y);
  orb(anchors.laser,.178,.119,.177,0xdf2031,'red');


  // Cryogen bladders. Distort foil along intermittent helical folds, with a
  // second, finer scale of crinkles and a tight metal strap over each seam.
  const foilTank=(x,y,z,r,half)=>{
    const g=new THREE.SphereGeometry(1,54,54);
    g.rotateX(Math.PI/2);
    const a=g.attributes.position;
    for(let j=0;j<a.count;j++){
      const u=a.getX(j), v=a.getY(j), w=a.getZ(j);
      const phi=Math.atan2(v,u);
      const crease=Math.cos(13*phi+8*w+1.8*Math.cos(5*phi-4*w));
      const k=r*(1+.029*crease+.021*Math.sin(21*u+7*v+50*w)+.017*Math.sin(61*u+90*w+5*crease));
      a.setXYZ(j,x+k*u,y+k*v,z+half*w);
    }
    g.computeVertexNormals();
    piece(g,0xffbc56,'foil');
    const col=g.attributes.color;
    for(let j=0;j<a.count;j++){
      const phi=TAU*(.5-(j%55)/54);
      const f=(a.getZ(j)-z)/half;
      const web=Math.abs((a.getZ(j)+3.47)/1.355-Math.round((a.getZ(j)+3.47)/1.355));
      const fade=.53+.41*Math.min(1,web*4);
      col.setXYZ(j,col.getX(j)*fade,col.getY(j)*fade,col.getZ(j)*fade);
      g.attributes.uv.setXY(j,4*phi/TAU,half*f*.9);
    }
    for(const f of [-.77,-.42,.45,.78]) {
      const rr=r*Math.sqrt(1-f*f);
      beam(V(x,y,z+half*f-.058),V(x,y,z+half*f+.058),rr+.067,iron,rr+.067,24);
      hoop(V(x,y,z+half*f),rr+.069,.022,silver,Z,'skin',24);
    }
  };
  const port=(at,dir)=>{
    dir.normalize();
    const inside=at.clone().addScaledVector(dir,-.185);
    beam(inside,at,.126,steel,.158,9);
    hoop(at,.137,.027,copper,dir,'skin',19);
    hoop(at.clone().addScaledVector(dir,.008),.082,.012,iron,dir,'skin',15);
    hoop(at.clone().addScaledVector(dir,.009),.039,.006,oxide,dir,'skin',15);
    beam(at,at.clone().addScaledVector(dir,.004),.106,dark,.11,9);
    anchors.rcs.push(at);
    anchors.rcsDirs.push(dir);
  };
  for(const s of [-1,1]){
    const P=(x,y,z)=>V(x*s,y,z);
    // Four-sided truss cages with alternate bronze cross-struts. The
    // rear yoke bridges both negative spaces and wraps the engine mounts.
    foilTank(s*2.37,.08,-.15,.838,2.91);
    foilTank(s*1.18,-.63,.09,.422,2.28);
    const nodes=[];
    for(let i=0;i<6;i++) {
      const z=-3.47+i*1.355, k=i===0?.56:i===1?.9:1;
      const arr=[P(2.37-1.075*k,.08+1.092*k,z),P(2.37+1.073*k,.08+1.061*k,z),
        P(2.37+1.038*k,.08-1.047*k,z),P(2.37-1.045*k,.08-1.064*k,z)];
      nodes.push(arr);
      arr.forEach((p,j)=>{
        orb(p,.136,.136,.136,iron,'skin',10,6);
        const cap=p.clone().add(V(0,j<2?.143:-.143,0));
        beam(p,cap,.074,brass,.062,8);
        beam(cap,cap.clone().add(V(0,j<2?.01:-.01,0)),.034,coal,.035,6);
        beam(p,arr[(j+1)%4],.055,iron);
        if(i>0){
          const q=nodes[i-1][j];
          beam(p,q,.081,j===1?copper:steel,.081,7);
          beam(p,nodes[i-1][(j+1)%4],.045,j===2?steel:iron);
          beam(p,p.clone().lerp(q,.165),.098,coal,.098,7);
        }
      });
      if(i%2===0 || i===5) {
        const root=P(.452,.69,z);
        beam(root,arr[0],.096,iron);
        beam(root,P(.26,.42,z),.126,coal);
        hoop(root,.102,.018,brass,X,'skin',10);
      }
    }
    beam(P(1.19,.34,-3.67),P(2.43,.08,-2.78),.16,iron,.27,10);
    beam(P(1.3,.36,-3.57),P(2.73,.16,-2.72),.08,brass,.08);
    beam(P(1.52,.61,-3.33),P(1.98,.61,-3.00),.046,0xff1c37,.046,6,'red');
    // A split pectoral leading into the hook knuckle.
    const yoke=[
      [.15,3.13,.19,.16,.1,-.12],[.72,3.58,.08,.48,.16,-.13],
      [1.9,4.31,-.044,1.24,.22,-.18],[2.87,4.57,-.11,1.71,.27,-.14],
      [4.3,4.29,.02,1.6,.34,-.09],[5.65,3.89,.1,1.07,.26,.11],
      [6.47,3.84,.29,.31,.19,.18],
    ];
    panel(yoke,s,.16,6.47,0,TAU,0,coal,'skin',14,0);
    shingle(yoke,s,[.39,1.03,1.83,2.53,3.07,4.55,6.33],
      [[-.32,1.8,plates],[1.8,3.52,colours],[3.52,5.953,plates]],.034);
    // Hybrid duct and drive bell. The central plasma pocket and outward
    // cooling coils stay readable through the nozzle aperture.
    panel(nacelle,s,2.23,10.34,0,TAU,0,coal,'skin',20,0);
    beam(P(2.6,0,2.05),P(2.6,0,2.27),.65,iron,.775,18);
    hoop(P(2.6,0,2.16),.708,.069,copper);
    hoop(P(2.6,0,2.04),.566,.043,steel);
    shingle(nacelle,s,[2.31,3.42,4.2,5.44,6.81,7.02,7.69,8.51],
      [[-.9,.23,plates],[.23,1.45,colours],[1.45,2.73,plates],[2.73,3.68,plates],[3.68,5.38,colours]]);
    for(let i=0;i<6;i++){
      const a=1.08+i*.145;
      beam(sample(nacelle,5.62,a,.07,s),sample(nacelle,6.63,a,.095,s),.041,coal,.06,5);
    }
    for(const [z,r,c] of [[8.47,1.095,steel],[8.75,.96,copper],[9.1,.851,iron],[9.4,.835,brass],[10.88,.98,steel]]) {
      hoop(P(2.6,0,z),r,.088,c,Z,'skin',22);
    }
    for(let i=0;i<14;i++){
      const a=i*TAU/14;
      const at=(r,z,t=a)=>P(2.6+r*Math.cos(t),r*Math.sin(t),z);
      beam(at(1.133,8.43),at(.864,9.21),.058,i%2?iron:steel,.072);
      beam(at(.86,9.17),at(.986,10.86),.071,i%2?copper:iron,.131);
      beam(at(.91,9.53,a+.18),at(.948,10.56,a+.18),.045,0xe84012,.067,5,'drive');
    }
    beam(P(2.6,0,10.24),P(2.6,0,10.71),.91,coal,.91,24);
    // A recessed, radially graded throat behind a fluted exit.
    const discs=new THREE.RingGeometry(.0001,.769,42,16);
    discs.translate(s*2.6,0,10.758);
    piece(discs,0xffffff,'drive');
    for(let j=0;j<discs.attributes.position.count;j++){
      const k=Math.floor(j/43)/16, band=1-Math.pow(k,.74);
      const hot=.044+1.46*band;
      discs.attributes.color.setXYZ(j,hot,hot*band*.76,hot*band*band*.52);
    }
    for(let j=0;j<28;j++){
       const a=j*TAU/28;
       const pt=(r,z)=>P(2.6+r*Math.cos(a),r*Math.sin(a),z);
       beam(pt(.703,10.772),pt(.811,10.911),.021,j%3===0?copper:steel,.041,6);
       beam(pt(.861,10.954),pt(.861,10.974),.027,brass,.021,6);
    }
    hoop(P(2.6,0,10.789),.652,.016,0xd93909,Z,'drive',28);
    hoop(P(2.6,0,10.797),.721,.047,copper,Z,'skin',28);
    hoop(P(2.6,0,10.845),.834,.073,iron,Z,'skin',24);
    anchors.engines.push(P(2.6,0,10.96));

    port(P(1.295,-.12,-5.74),P(1,-.13,-.05));
    port(P(.858,.789,-5.74),P(.49,.88,0));
    port(P(.571,-1.01,-5.74),P(.3,-.96,0));
    port(P(3.922,0,8.23),P(1,0,.26));
    port(P(2.6,1.344,8.23),Y.clone());
    port(P(2.6,-1.344,8.23),V(0,-1));

    // Hook hinges rotate about local flight axes. A luminous strip in the
    // inside edge outlines the negative space between a hook and its tank.
    const hinge=P(4.44,-.19,3.59);
    beam(P(4.44,-.19,2.46),P(4.44,-.19,4.35),.53,iron,.53,16);
    hoop(P(4.44,-.19,2.48),.495,.091,copper);
    move('hook'+s,hinge);
    panel(hook,s,-9.68,8.8,0,TAU,0,coal,'skin',18,0);
    shingle(hook,s,[-9.52,-8.17,-7.85,-6.63,-5.27,-4.33,-2.49,-1.08,.84,1.12,2.71,3.22,4.87,6.44,7.31,8.61],
      [[-.74,.58,colours],[.58,1.85,colours],[1.85,2.96,plates],[2.96,3.68,plates],[3.68,5.54,plates]]);
    for(const z of [-8.09,-4.23,1.17,3.26,6.52]){
      panel(hook,s,z,z+.079,-.71,2.86,.066,silver,'skin',12,.013);
    }
    for(let i=0;i<8;i++) {
      const z=-3.88+i*.38;
      panel(hook,s,z,z+.217,.88,1.57,.088,coal,'skin',3);
      panel(hook,s,z,z+.061,.85,1.61,.111,steel,'skin',3);
    }
    for(const [a,z0,z1] of [[3.04,-9.5,-7.56],[3.04,-7.45,-7.06],[2.77,-5.11,-4.47],
      [.33,-8.94,-7.51],[.33,-7.39,-7.14],[.33,-7.04,-6.78],[.26,-1.14,.52],
      [1.71,2.96,4.61],[.3,6.68,7.81],[-1.42,-7.45,-6.46]]) {
      const zs=[z0,...hook.map(q=>q[0]).filter(z=>z>z0&&z<z1),z1];
      for(let j=0;j<zs.length-1;j++){
        beam(sample(hook,zs[j],a,.051,s),sample(hook,zs[j+1],a,.051,s),.079,coal,.072,8);
        beam(sample(hook,zs[j],a,.092,s),sample(hook,zs[j+1],a,.092,s),.041,0xff061e,.037,8,'red');
      }
    }
    for(let i=0;i<18;i++){
      const z=-6.57+i*.738;
      const p=sample(hook,z,.68,.058,s);
      orb(p,.052,.052,.052,i%3?silver:iron,'skin',6,3);
    }
    // The only asymmetry of the hooks is the array on the port jaw.
    if(s<0){
      const mount=sample(hook,-6.64,.86,.015,s);
      const probe=sample(hook,-7.89,.77,.187,s);
      beam(mount,probe,.112,coal,.046,8);
      beam(probe,sample(hook,-9.31,.7,.208,s),.046,silver,.013,8);
    }
    move('hatch'+s,P(.684,-.862,.55));
    const doors=[[-1.51,.36,-.84,.33,.122,.37],[-1.18,.35,-1.06,.39,.13,.37],
      [2.13,.35,-1.05,.39,.13,.37],[2.62,.41,-.83,.31,.12,.37]];
    panel(doors,s,-1.51,2.62,0,TAU,0,iron,'skin',12,0);
    shingle(doors,s,[-1.46,-.96,.68,1.64,2.58],[[Math.PI,4.88,plates],[4.88,TAU,colours]],.025);
    move();
  }


  // Offset dorsal vane. Shoulder pylons end in two different silhouettes
  // to make banking direction legible even in backlight.
  const vane=[
    [2.42,0,1.01,.09,.14,-.18],[4.28,.08,1.37,.275,.41,-.18],
    [6.22,.218,2.11,.257,1.21,-.18],[7.62,.31,2.54,.19,1.64,-.18],
    [8.19,.33,3.16,.148,1.21,-.18],[8.82,.43,4.08,.063,.43,-.18],
    [8.99,.47,4.49,.028,.074,-.18],
  ];
  panel(vane,1,2.42,8.99,0,TAU,0,coal,'skin',14,0);
  shingle(vane,1,[2.55,4.3,5.12,6.4,7.6,8.07,8.81],
    [[-1.48,.62,plates],[.62,2.58,colours],[2.58,4.8,plates]],.033);
  for(const z of [6.21,6.68,7.15]) {
    panel(vane,1,z,z+.087,.57,2.64,.071,brass,'skin',7);
  }
  beam(V(.438,4.14,8.82),V(.49,4.5,8.98),.071,0xff0921,.03,6,'red');
  for(let i=0;i<8;i++) {
    const z=-.87+i*.38;
    beam(V(0,.82,z),V(0,1.04+i*.019,z+.31),.119,iron,.061);
    beam(V(0,1.04+i*.019,z+.31),V(0,1.04+i*.019,z+.37),.061,brass,.061);
  }
  // Retractable tripod skids stow longitudinally under the belly.
  for(const s of [-1,0,1]){
    const d=s?V(2.6*s,-1.22,5.12):V(0,-.92,-5.47);
    move('leg'+s,d);
    const P=(x,y,z)=>d.clone().add(V(x,y,z));
    beam(d,P(.12*s,-1.65,0),.11,steel,.08);
    beam(d,P(.07*s,-.84,0),.17,coal,.13);
    beam(P(.31*s,-.18,.08),P(.12*s,-1.46,0),.048,copper);
    orb(P(.12*s,-1.67,0),.245,.11,.52,iron);
  }
  move();
  const grouped=[];
  for(const [key,items] of raw){
    const [name,kind]=key.split('/');
    const g=mergeGeometries(items);
    g.computeBoundingSphere();
    grouped.push({name,kind,g});
  }
  groundExterior(grouped.filter(({name,kind})=>name==='fixed'&&(kind==='skin'||kind==='foil')).map(o=>o.g),'hollow');
  return {grouped,layout,anchors,parts:n,surface:millFinish()};
}

let template;
export function makeHollow(opts={}) {
  const {grouped,layout,anchors,parts,surface}=template??=design();
  const ship=new THREE.Group();
  ship.name='Hollow / Thorn tandem interceptor';
  const standard=(colour,roughness,metalness,other={})=>new THREE.MeshStandardMaterial({
    color:colour,vertexColors:true,roughness,metalness,...other
  });
  const materials={
    skin:standard(0xffffff,.52,.55,{map:surface,roughnessMap:surface,bumpMap:surface,bumpScale:.0018}),
    foil:gilt(),
    lacquer:standard(0xffffff,.19,.25),
    glass:standard(0xffffff,.13,.22,{transparent:true,opacity:.33,depthWrite:false}),
    red:new THREE.MeshBasicMaterial({vertexColors:true}),
    drive:new THREE.MeshBasicMaterial({vertexColors:true}),
  };
  materials.skin.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float coarse=texture2D(map,vMapUv*.48+vec2(.213,.693)).g;
      float fleck=texture2D(map,vMapUv*3.7).r;
      float groove=1.-smoothstep(.55,.751,fleck);
      float oxide=smoothstep(.774,.913,coarse);
      diffuseColor.rgb*=.81+coarse*.34-.165*oxide;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.087,.065,.045),groove*.57);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.18*groove+.12*oxide-.09*fleck,.22,.82);`);
  };
  materials.glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
      float g=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.18);
      float k=exp(-abs(r.y+.35*r.z-.14)*45.);
      outgoingLight+=g*vec3(.266,.447,.62)+vec3(.62,.349,.16)*k;
      diffuseColor.a=clamp(.17+.64*g+.25*k,0.,.95);
      #include <opaque_fragment>`);
  };
  const groups={};
  for(const [name,pivot] of layout) {
    const group=new THREE.Group();
    group.position.copy(pivot);
    group.name=name;
    ship.add(groups[name]=group);
  }
  for(const {name,kind,g} of grouped) {
    const mesh=new THREE.Mesh(g,materials[kind]);
    mesh.name='Thorn / '+name+' / '+kind;
    mesh.castShadow=mesh.receiveShadow=kind==='skin'||kind==='foil';
    groups[name].add(mesh);
  }
  ship.userData.parts=parts;
  ship.userData.anchors=Object.fromEntries(Object.entries(anchors).map(([k,v])=>
    [k,Array.isArray(v)?v.map(p=>p.clone()):v.clone()]));
  let power=.74,heat=0;
  function relight(){
    materials.drive.color.setScalar((.69+power*5.6)*(1-.84*heat));
    materials.red.color.setRGB(2.49-1.8*heat,.23,.47);
    materials.skin.color.setRGB(1-.28*heat,1-.58*heat,1-.64*heat);
    materials.skin.emissive.setRGB(.082*heat*heat,.006*heat*heat,.001*heat*heat);
  }
  const controls=ship.userData.set={
    wings(p) {
      for(const s of [-1,1])groups['hook'+s].rotation.z=s*(unit(p)-1)*.44;
    },
    bayDoors(p) {
      for(const s of [-1,1])groups['hatch'+s].rotation.z=s*unit(p)*1.41;
    },
    gear(p) {
      for(const s of [-1,0,1])groups['leg'+s].rotation.x=(unit(p)-1)*Math.PI/2;
    },
    throttle(p){power=unit(p);relight();},
    damage(p){heat=unit(p);relight();},
  };
  controls.wings(opts.wings??1);
  controls.bayDoors(opts.bayDoors??0);
  controls.gear(opts.gear??0);
  controls.throttle(opts.throttle??.74);
  controls.damage(opts.damage??0);
  return ship;
}
