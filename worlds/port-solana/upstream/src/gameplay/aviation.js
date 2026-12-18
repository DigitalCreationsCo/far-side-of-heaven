import * as T from 'three';
import {form,finishMaterial} from './forms.js';
import {prepare} from './common.js';

const porcelain=0xe1e4dd,ink=0x10222a,glass=0x163744,steel=0x687882,gold=0xe09248;
const sides=[-1,1];
// A small library for the traffic impostors, articulated service drones and
// the two response hulls. Local +Z is forward. Every light has an emitter.
function shell(stations,n=14){
  const xyz=[],index=[];
  for(const [z,y,w,h] of stations)for(let j=0;j<n;j++){
    const a=j/n*Math.PI*2,s=Math.sin(a),c=Math.cos(a);
    xyz.push(w*Math.sign(s)*Math.abs(s)**.81,y+h*Math.sign(c)*Math.abs(c)**.81,z);
  }
  for(let i=0;i<stations.length-1;i++)for(let j=0;j<n;j++){
    const a=i*n+j,b=i*n+(j+1)%n;
    index.push(a,a+n,b,b,a+n,b+n);
  }
  const g=new T.BufferGeometry();g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();return g;
}
function craft(kind){
  const body=form(),lit=form();
  const {part,box,oval,tube,ring}=body;
  function duct(x,y,z,r,c,rotor=true){
    const first=rotor?23:12;
    part(new T.CylinderGeometry(r,r*.94,.29*r,first,1,true),c,x,y,z);
    for(const s of sides){
      part(new T.RingGeometry(r*.79,r,first),s<0?ink:c,x,y+s*r*.145,z,-s*Math.PI/2);
      if(rotor)ring(steel,x,y+s*r*.145,z,r*.8,r*.04,Math.PI*.5);
    }
    if(rotor){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        box(ink,x+r*.469*Math.sin(a),y,z+r*.469*Math.cos(a),.138*r,.051*r,.64*r,.12,a,.25);
      }
      oval(steel,x,y,z,.214*r,.13*r,.214*r);
    }
    lit.ring(0x64dbf8,x,y-.147*r,z,.812*r,.031*r,Math.PI/2);
  }
  if(kind==='pin'){
    // A foil-backed navigation light needs only one projected face per
    // direction when the entire commuter is below a dozen pixels.
    part(shell([[-2.48,0,.18,.12],[0,.17,1.24,.57],[2.43,0,.12,.08]],4),porcelain);
    for(const s of sides)lit.part(new T.PlaneGeometry(1.67,.32),s>0?0xe1f6ff:0xff4728,0,.05,s*2.44,0,s>0?0:Math.PI);
  }else if(kind==='commuter'||kind==='cargo'||kind==='pursuit'){
    const urgent=kind==='pursuit',paint=urgent?ink:kind==='cargo'?gold:porcelain;
    part(shell([[-2.5,0,.09,.09],[-2.31,.04,.91,.41],[.7,0,1.07,.46],[2.09,-.05,.67,.28],[2.48,0,.06,.06]],9),paint);
    part(shell([[-1.73,.43,.084,.012],[-.74,.58,.79,.38],[.62,.51,.81,.29],[1.64,.2,.14,.06]],7),glass);
    if(kind==='cargo')box(steel,0,.537,-1.137,1.77,1.02,1.86);
    for(const s of sides){
      box(paint,s*.981,.018,-.21,.44,.27,3.73);
      for(const t of sides){
        part(new T.CylinderGeometry(.495,.47,.23,9,1,true),paint,s*1.344,.03,t*1.26);
        part(new T.RingGeometry(.237,.49,9),ink,s*1.344,.15,t*1.26,-Math.PI/2);
        lit.part(new T.RingGeometry(.31,.473,9),0x6edcf1,s*1.344,-.089,t*1.26,Math.PI/2);
      }
      lit.box(urgent?0xff9948:0xe6f4ff,s*.571,-.013,2.12,.43,.085,.144);
      lit.box(urgent?0x9cedff:0xff4b24,s*.558,.072,-2.395,.51,.168,.105);
    }
  }else if(kind==='node'){
    part(new T.OctahedronGeometry(1).scale(.71,.176,.315),porcelain);
    lit.part(new T.OctahedronGeometry(.19),0xffad52,0,-.076,.324);
  }else if(kind==='watch'){
    // The high formation is always read against the sky. Its twin rotors
    // retain their apertures without the close-up hub, vanes and optics.
    part(shell([[-.47,0,.02,.012],[-.21,.04,.29,.18],[.21,.01,.26,.21],[.39,-.02,.06,.055]],6),porcelain);
    box(ink,0,.042,0,1.02,.092,.176);
    for(const s of sides){
      part(new T.CylinderGeometry(.26,.235,.079,7,1,true),porcelain,.47*s,.055,0);
      for(const t of sides)part(new T.RingGeometry(.162,.253,7),steel,.47*s,.055+.039*t,0,-t*Math.PI*.5);
    }
    lit.part(new T.OctahedronGeometry(.183),0xffad52,0,-.076,.324);
  }else if(kind==='observer'||kind==='courier'){
    const work=kind==='courier';
    part(shell([[-.46,0,.01,.01],[-.32,.04,.238,.172],[.086,.03,.289,.204],[.32,.02,.18,.143],[.39,.021,.011,.01]]),work?gold:porcelain);
    oval(ink,0,-.092,.221,.217,.192,.194);
    ring(steel,0,-.11,.384,.109,.016);
    ring(ink,0,-.11,.404,.091,.009);
    ring(work?steel:gold,0,-.11,.411,.074,.006);
    for(let i=0;i<7;i++){
      const a=6.283*i/7;
      box(0x879da5,.114*Math.cos(a),-.11+.114*Math.sin(a),.401,.011,.017,.02,0,0,a);
    }
    oval(ink,0,.137,.21,.139,.065,.056);
    for(const k of [-1,1])lit.oval(0x82d4df,k*.072,.145,.259,.024,.018,.009);
    box(ink,0,.184,-.128,.236,.059,.189);
    for(let j=-2;j<=2;j++)box(steel,j*.041,.216,-.128,.014,.011,.157);
    lit.oval(work?0xff9b47:0x7ce6ff,0,-.105,.403,.083,.084,.026);
    for(const s of sides){
      tube(ink,[s*.18,.03,-.03],[s*.54,.073,-.1],.053);
      duct(s*.454,.078,-.044,.242,porcelain);
      box(gold,s*.217,.064,-.196,.046,.11,.129);
      box(ink,s*.289,.013,.053,.046,.073,.107);
      lit.box(0xaefaff,s*.313,.014,.057,.012,.016,.086);
      if(work){
        tube(steel,[s*.12,-.094,0],[s*.229,-.324,0],.021);
        tube(ink,[s*.229,-.324,0],[s*.236,-.39,0],.046,.026);
        box(ink,s*.2,-.376,0,.106,.039,.108);
        box(gold,s*.2,-.4,0,.068,.016,.084);
      }
    }
  }else if(kind==='arbiter'){
    // Four ducted lift units with a recessed ventral sensor array.
    part(shell([[-3.74,.2,.036,.048],[-3.21,.12,1.03,.56],[-1.09,.28,1.91,.96],[1.14,.2,1.49,.928],[2.84,-.14,.81,.48],[3.51,-.22,.03,.024]],24),ink);
    part(shell([[-2.6,.91,.03,.04],[-1.9,1.07,.93,.31],[.61,1.09,1.29,.47],[2.35,.47,.568,.271],[2.83,.12,.043,.018]]),porcelain);
    oval(ink,0,-.621,.948,1.01,.757,1.264);
    ring(gold,0,-.725,2.035,.403,.087);
    ring(steel,0,-.725,2.089,.512,.039);
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5;
      box(steel,.466*Math.cos(a),-.725+.466*Math.sin(a),2.14,.091,.068,.036,0,0,a);
    }
    for(let j=0;j<9;j++){
      box(0x405763,0,-.767+j*.033,-.59-j*.194,1.04-j*.058,.031,.078);
      if(j%3===1)lit.box(0xf09347,0,-.792+j*.033,-.59-j*.194,.49,.029,.054);
    }
    lit.oval(0xff7c28,0,-.728,2.12,.313,.296,.174);
    for(const s of sides){
      for(const t of sides){
        box(steel,s*2.08,.13,1.46*t,2.9,.38,.7,0,s*t*-.23,-s*.082);
        duct(s*(t>0?3.02:3.46),.33,t*1.82,1.55,t>0?porcelain:steel);
        box(ink,s*1.411,-.096,t*1.71,.53,.94,1.93,.038,0,.025);
        for(let i=0;i<5;i++)box(steel,s*1.7,.041,t*1.69+(i-2)*.279,.101,.295,.194,.29);
      }
      box(ink,s*1.49,.906,-2.391,.19,2.19,1.24,-.54,0,-.31*s);
      box(gold,s*1.785,1.775,-2.92,.207,.282,1.153,-.54,0,-.31*s);
      tube(steel,[s*1.31,-.33,-.256],[s*1.831,-1.54,1.404],.218);
      box(porcelain,s*1.824,-1.33,1.76,.44,.487,1.47,-.19);
      lit.box(0xff973f,s*1.824,-1.17,2.496,.265,.129,.073);
      lit.box(0xff8731,s*1.48,.039,2.69,.373,.075,.07);
    }
  }else{
    const far=kind==='distant',urgent=kind==='interceptor',cargo=kind==='hauler';
    const c=urgent?0x222d36:cargo?0xb46728:porcelain;
    part(shell([[-2.54,.06,.06,.06],[-2.42,.04,.787,.381],[-1.24,.06,.946,.484],[.91,.04,1.01,.421],[2.11,-.054,.636,.28],[2.49,-.106,.033,.025]],far?5:16),c);
    part(shell([[-1.73,.43,.073,.011],[-.816,.594,.732,.399],[.516,.551,.806,.318],[1.63,.231,.169,.041]],far?5:16),glass);
    if(cargo)box(0x6b7b77,0,.537,-1.137,1.77,1.02,1.86);
    for(const s of sides){
      if(!far){
        part(shell([[-2.44,0,.017,.021],[-2.238,.057,.229,.241],[-1.06,.097,.327,.296],[1.19,.012,.19,.188],[1.78,-.11,.01,.01]]),urgent?porcelain:c,s*.95,0,0,0,-s*.037);
        for(const t of sides){
          tube(steel,[s*.831,.097,t*1.38],[s*1.45,0,t*1.219],.131);
          duct(s*1.344,.042,t*1.26,.492,urgent?ink:c,false);
        }
        ring(steel,s*.688,.06,-2.31,.249,.08);
        for(let j=0;j<4;j++)box(ink,s*.982,.373,-1.8+.123*j,.229,.036,.067,.14);
        if(urgent){
          box(ink,s*1.028,.68,-1.731,.117,1.226,.87,-.57,0,-.325*s);
          box(gold,s*1.227,1.163,-2.066,.121,.117,.816,-.57,0,-.325*s);
          lit.box(0xff7a28,s*1.075,.191,.261,.068,.057,1.816);
        }
      }else box(c,s*1.018,0,-.07,.39,.163,3.71);
      lit.box(urgent?0xff9948:0xe6f4ff,s*.571,-.013,2.12,far?.73:.37,far?.226:.048,.144);
      lit.box(urgent?0x9cedff:0xff4b24,s*.558,.072,-2.395,far?.831:.40,far?.314:.119,.105);
      if(!far)lit.oval(0x4bb6ff,s*.695,.048,-2.409,.148,.126,.07);
    }
  }
  return [body.finish(),lit.finish()];
}
export function aviation(game){
  const models=new Map(),opaque=finishMaterial(game,{roughness:.42,metalness:.43});
  const luminous=prepare(game,new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(12,12,12),toneMapped:false}));
  const get=kind=>{if(!models.has(kind))models.set(kind,craft(kind));return models.get(kind)};
  function object(kind){
    const node=new T.Group();node.name='Meridian / '+kind;
    const [body,lit]=get(kind);
    const m=new T.Mesh(body,opaque);m.castShadow=m.receiveShadow=true;
    node.add(m,new T.Mesh(lit,luminous));return node;
  }
  // Cull individual instances before uploading a batch. A single bounding
  // sphere for all 848 aircraft previously submitted the whole hemisphere.
  const frustum=new T.Frustum(),vp=new T.Matrix4(),bound=new T.Sphere(),white=new T.Color();
  let ready=false;
  function begin(){
    const cam=game.camera;
    if(!cam?.matrixWorldInverse)return;
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(vp,cam.coordinateSystem,!!cam.reversedDepth);
    ready=true;
  }
  function group(kind,capacity){
    const meshes=get(kind).map((geometry,i)=>{
      const m=new T.InstancedMesh(geometry,i?luminous:opaque,capacity);
      m.count=0;m.name='Airspace / '+kind;m.frustumCulled=false;
      // Prime the colour permutation before the first coloured instance.
      m.setColorAt(0,white);
      m.instanceColor.setUsage(T.DynamicDrawUsage);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);game.scene.add(m);return m;
    });
    let n=0;
    return {meshes,add(matrix,tint,glow){
      if(n>=capacity)return;
      for(const m of meshes)m.setMatrixAt(n,matrix);
      meshes[0].setColorAt(n,tint||white);meshes[1].setColorAt(n,glow||white);
      n++;
    },finish(){
      for(const m of meshes){
        m.visible=n>0;m.count=n;
        if(n){
          m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,16*n);m.instanceMatrix.needsUpdate=true;
          m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,3*n);m.instanceColor.needsUpdate=true;
        }
      }
      n=0;
    }};
  }
  const profiles={
    // Close radius, reduced hull, maximum full-detail instances, cull margin.
    pod:[52,'commuter',6,9],hauler:[64,'cargo',4,13],interceptor:[77,'pursuit',4,9],
    courier:[29,'watch',3,3],observer:[40,'watch',4,4],distant:[367,'pin',170,14],watch:[97,'node',46,6]
  };
  function batch(kind,capacity){
    const p=profiles[kind];
    if(!p)return group(kind,capacity);
    const [threshold,variant,max,radius]=p;
    const high=group(kind,Math.min(capacity,max)),low=group(variant,capacity);
    let full=0;
    return {meshes:high.meshes,low:low.meshes,add(matrix,tint,glow){
      bound.center.setFromMatrixPosition(matrix);bound.radius=radius;
      if(ready&&!frustum.intersectsSphere(bound))return;
      const d=game.camera?.position?.distanceToSquared(bound.center)??0;
      // Beyond this range the dome's real additive beacon points are
      // already the size of the aircraft. Keep only those point sprites.
      if(kind==='watch'&&d>268**2)return;
      if(d<threshold*threshold&&full<max){high.add(matrix,tint,glow);full++}
      else low.add(matrix,tint,glow);
    },finish(){high.finish();low.finish();full=0}};
  }
  return {object,batch,get,begin};
}
