import * as T from 'three';

// Flight hardware in metres. Each rigid moving assembly is baked into one draw.
const P=(x,y,z)=>new T.Vector3(x,y,z);
const both=[-1,1];
const ivory=0xd0d2c9, pale=0xb4bab9, blue=0x174783, darkBlue=0x132f56;
const tin=0x9aa6ad, steel=0x637079, dark=0x303841, voidBlack=0x151b21;
const amber=0xdd8d39, copper=0xa76443, rubber=0x262322;
const pi=Math.PI;
const saturate=t=>T.MathUtils.clamp(Number.isFinite(t)?t:0,0,1);
const smooth=t=>{t=saturate(t);return t*t*(3-2*t);};

function brushedFinish(){
  const size=256,texels=new Uint8Array(size*size*4);
  let state=52110;
  const rand=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  for(let x=0;x<size;x++){
    const streak=rand();
    for(let z=0;z<size;z++){
      const i=(x+z*size)*4;
      texels[i]=rand()*255;texels[i+1]=rand()*255;
      texels[i+2]=180+rand()*43+streak*32;texels[i+3]=0;
    }
  }
  for(let i=0;i<290;i++){
    const x=rand()*size,z=rand()*size,len=2+48*rand()**3,drift=rand()-.5;
    for(let j=0;j<len;j++) {
      const k=((Math.floor(x+j*drift)%size+size)%size+size*(Math.floor(z+j)%size))*4;
      texels[k+3]=255*(.36+rand()*.64)*Math.sin(pi*j/len)**.4;
    }
  }
  const tex=new T.DataTexture(texels,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.43,metalness:.36});
  mat.name='Scuffed underbody ceramic and Ti';
  mat.onBeforeCompile=s=>{
    s.uniforms.serviceDeck={value:tex};
    s.vertexShader='attribute vec4 margins; varying vec4 seamGap; varying vec2 deckUV;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      seamGap=margins;
      deckUV=uv;
    `);
    s.fragmentShader='uniform sampler2D serviceDeck; varying vec4 seamGap; varying vec2 deckUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec4 fineDust=texture2D(serviceDeck,.48*deckUV);
      vec4 wearMap=texture2D(serviceDeck,.133*deckUV);
      vec4 stain=texture2D(serviceDeck,.025*deckUV);
      float edgeDistance=min(min(seamGap.x,seamGap.y),min(seamGap.z,seamGap.w));
      float border=1.-smoothstep(.001,.027,edgeDistance);
      float chip=clamp(smoothstep(.70,.79,.50*wearMap.r+.23*fineDust.r+.22*stain.g+.24*border)+.65*fineDust.a,0.,1.);
      float dirty=clamp((1.-stain.r)*.24+border*(.07+.38*wearMap.g),0.,.9);
      diffuseColor.rgb*=mix(vec3(.88+.14*fineDust.b),vec3(.25,.175,.115),dirty);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.117,.124)*(.38+1.2*wearMap.g),chip);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor+=.16*(stain.r-.5)-.14*chip+.14*dirty;
    `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=mix(metalnessFactor,.76,chip);
    `);
  };
  return mat;
}

// Octagonal stampings, tapered reskinned lofts and turned parts. Kept indexed,
// with separate normals at every crease, including the short bevel segments.
class Batch{
  positions=[];indices=[];colours=[];uv=[];margins=[];parts=0;
  vertex(p,c,shade=1){
    const [x,y,z]=p;
    this.positions.push(x,y,z);this.colours.push(c.r*shade,c.g*shade,c.b*shade);
    this.uv.push(x*3.22+y*2.73,z*1.37+y*.81);
    return this.positions.length/3-1;
  }
  face(points,c,shade=1){
    const k=this.positions.length/3;
    const isStamp=points.length===8&&Math.abs(points[0][2]-points[1][2])<1e-8&&Math.abs(points[0][0]-points[1][0])>.001;
    for(const p of points){
      if(isStamp){
        const x=points.map(q=>q[0]),z=points.map(q=>q[2]);
        this.margins.push(p[0]-Math.min(...x),Math.max(...x)-p[0],p[2]-Math.min(...z),Math.max(...z)-p[2]);
      }else this.margins.push(.1,.1,.1,.1);
      this.vertex(p,c,shade);
    }
    for(let j=1;j<points.length-1;j++)this.indices.push(k,k+j,k+j+1);
  }
  // Ring order follows the outward normal at the start of the loft.
  loft(col,rings){
    this.parts++;
    const c=new T.Color(col);
    this.face(rings[0],c);
    for(let i=1;i<rings.length;i++){
      const a=rings[i-1],b=rings[i];
      for(let j=0;j<a.length;j++){
        const n=(j+1)%a.length;
        this.face([a[n],a[j],b[j],b[n]],c,i===1?1.13:i===rings.length-1?.78:.88);
      }
    }
    this.face(rings.at(-1).slice().reverse(),c,.96);
  }
  // Slightly crowned door skins use a common linear falloff on each leaf.
  plate(c,x,y,z,w,h,d,bevel=.005,clip=.035,fall=0){
    const b=Math.min(bevel,h*.4,w*.24,d*.24);
    const ring=(inset,height)=>{
      const a=w/2-inset,l=d/2-inset,f=Math.min(Math.max(.0002,clip-.6*inset),a*.69,l*.69);
      return [[-a+f,-l],[a-f,-l],[a,-l+f],[a,l-f],[a-f,l],[-a+f,l],[-a,l-f],[-a,-l+f]]
        .map(([dx,dz])=>[x+dx,y+height+dx*fall,z+dz]);
    };
    this.loft(c,[ring(b,-h*.5),ring(0,b-h*.5),ring(0,h*.5-b),ring(b,h*.5)]);
  }
  // Beaded metal shafts between any two points, optionally tapered.
  link(col,a,b,r0,r1=r0,n=8,round=true){
    const p=P(...a),d=P(...b).sub(p),length=d.length();d.normalize();
    const u=P(0,0,1);
    if(Math.abs(d.z)>.92)u.set(0,1,0);
    u.cross(d).normalize();
    const v=u.clone().cross(d);
    const ring=(l,r)=>Array.from({length:n},(_,i)=>{
      const t=2*pi*i/n;
      return p.clone().addScaledVector(d,l).addScaledVector(u,r*Math.cos(t)).addScaledVector(v,r*Math.sin(t)).toArray();
    });
    const e=Math.min(r0*.12,r1*.12,length*.21);
    const rings=round?[ring(0,r0-e),ring(e,r0),ring(length-e,r1),ring(length,r1-e)]:[ring(0,r0),ring(length,r1)];
    this.loft(col,rings);
  }
  bolt(x,y,z,r=.012){
    this.link(dark,[x,y-.002,z],[x,y+.001,z],r,r,6,false);
    this.link(tin,[x,y-.004,z],[x,y-.001,z],r*.56,r*.80,6,false);
  }
  mesh(name,mat,parent,p=[0,0,0]){
    const geo=new T.BufferGeometry();
    const attr=(key,data,n)=>geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
    attr('position',this.positions,3);attr('color',this.colours,3);attr('uv',this.uv,2);attr('margins',this.margins,4);
    geo.setIndex(this.indices);geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,mat);mesh.name=name;mesh.position.fromArray(p);
    mesh.castShadow=mesh.receiveShadow=true;mesh.userData.parts=this.parts;parent.add(mesh);
    return mesh;
  }
}

function shroud(b){
  // The aft and forward shrouds continue the belly contour. Chamfered side rails
  // protect the hinge while leaving a clear gap around the moving skins.
  for(const end of both){
    const stations=[[1.936,.823,1.425],[1.958,.857,1.434],[2.09,.868,1.36],[2.30,.704,1.143],[2.375,.546,1.012]];
    const fair=stations.map(([l,w,h])=>{
      const ring=[[-w+.092,-h],[w-.092,-h],[w-.026,-h+.045],[w+.102,-.965],[w+.055,-.912],[-w-.055,-.912],[-w-.102,-.965],[-w+.026,-h+.045]]
        .map(([x,y])=>[x,y,.59+end*l]);
      return end>0?ring.reverse():ring;
    });
    b.loft(end>0?steel:pale,fair);
    for(const s of both){
      for(let j=0;j<5;j++){
        const z=.59+end*(2.111+j*.032),y=-1.363+(.021+j*.032)*(.217/.21);
        b.link(j===0?steel:dark,[s*.105,y,z],[s*.366,y,z],.008,.008,6,false);
      }
      b.plate(dark,s*.573,-1.416,.59+end*2.00,.288,.028,.102,.009,.017);
      for(let k=-1;k<=1;k++)b.plate(k===-1?amber:tin,s*(.576+k*.076),-1.433,.59+end*2.00,.052,.01,.06,.002,.008);
    }
  }
  for(const s of both){
    const rings=[[-2.18,.28],[-2.04,.81],[-1.89,1],[1.90,1],[2.045,.79],[2.18,.29]]
      .map(([z,h])=>{
        const edge=[[.816,-.96-.366*h],[.872,-.96-.367*h],[.917,-.96-.316*h],[1.058,-.965-.065*h],[1.048,-.915],[.827,-.926],[.804,-.99]];
        const ring=edge.map(([x,y])=>[s*x,y,z+.59]);
        return s>0?ring.reverse():ring;
      });
    b.loft(darkBlue,rings);
    for(let j=0;j<5;j++){
      const z=.59+(j-2)*.751;
      b.plate(j===0?blue:j===4?steel:pale,s*.957,-1.214,z,.2,.026,.733,.007,.025,1.42*s);
      for(const k of both)for(const X of [.89,1.017]) {
        const x=s*X,y=-1.229+(X-.957)*1.42;
        b.link(dark,[x+.01*s,y-.007,z+k*.30],[x-.006*s,y+.004,z+k*.30],.014,.014,6,false);
      }
      b.link(tin,[s*.81,-1.366,z-.256],[s*.81,-1.366,z+.256],.035);
      for(const j of both){
        b.link(steel,[s*.81,-1.366,z+.263*j],[s*.81,-1.366,z+.337*j],.047);
        b.plate(dark,s*.848,-1.332,z+j*.297,.095,.102,.074,.006,.011);
      }
    }
  }
}

function bayDoor(s){
  const b=new Batch();
  const slope=.094*s;
  const skin=x=>-.094*x;
  const p=(col,x,y,z,w,h,d,bvl,clip)=>b.plate(col,-s*x,skin(x)+y,z,w,h,d,bvl,clip,slope);
  p(dark,.404,0,0,.794,.043,3.848,.009,.048);
  const cuts=[-1.915,-1.64,-.99,-.41,.53,1.10,1.60,1.915];
  for(let i=1;i<cuts.length;i++){
    const d=cuts[i]-cuts[i-1],z=cuts[i]-d/2;
    const paint=i===2?blue:i===6?pale:i===7?steel:ivory;
    p(paint,.456,-.029,z,.631,.021,d-.012,.006,.026);
    p(i===5?amber:i===2?pale:darkBlue,.076,-.028,z,.105,.019,d-.012,.005,.013);
    for(const x of [.18,.731])for(const k of both)b.bolt(-s*x,skin(x)-.04,z+k*(d/2-.051));
    p(steel,.41,.028,z,.669,.02,d-.042,.005,.044);
    p(dark,.411,.039,z,.567,.009,d-.113,.003,.043);
    if(i===1||i===7||i===5){
      for(const dz of both)p(i===5?steel:copper,.411,.049,z+dz*(d-.156)*.42,.54,.012,.024,.004,.009);
      for(let j=-2;j<=2;j++)p(j===-2?amber:steel,.411+j*.075,.048,z,.041,.009,.048,.002,.006);
    }else{
      const l=(d-.209)*.5;
      for(const k of both) {
        const xa=.411+k*.221,xb=.411-k*.221,za=z+k*l;
        b.link(steel,[-s*xa,skin(xa)+.049,za],[-s*xb,skin(xb)+.049,z],.013,.013,6,false);
      }
      p(steel,.411,.047,z,.544,.011,.026,.004,.009);
      p(steel,.411,.051,z,.17,.021,.104,.006,.023);
      p(voidBlack,.411,.062,z,.116,.01,.061,.003,.012);
      p(copper,.411,.068,z,.082,.009,.018,.003,.005);
    }
    for(const x of [.167,.65])p(tin,x,.045,z,.017,.024,d-.087,.005,.005);
  }
  for(const z of [-1.3,.06,1.35]){
    p(steel,.668,-.041,z,.138,.015,.116,.004,.019);
    p(voidBlack,.668,-.049,z,.105,.008,.075,.003,.017);
    p(amber,.668,-.054,z,.061,.006,.03,.002,.008);
  }
  return b;
}

function bayInterior(){
  const b=new Batch();
  b.plate(voidBlack,0,-1.029,.59,1.637,.052,3.921,.018,.072);
  b.plate(steel,0,-1.091,.59,.106,.094,3.80,.011,.037);
  for(let k=-5;k<=5;k++) {
    b.plate(k%3?dark:tin,0,-1.14,.59+k*.325,.119,.022,.157,.006,.016);
    b.bolt(0,-1.152,.59+k*.325,.017);
  }
  for(const s of both){
    for(let i=-3;i<=3;i++){
      const z=.59+i*.522;
      b.plate(voidBlack,s*.42,-1.071,z,.755,.028,.476,.006,.044);
      for(let k=-1;k<=1;k++)b.plate(dark,s*.129,-1.086,z+k*.062,.110,.017,.027,.006,.008);
      for(const dz of [-.13,.13])b.plate(steel,s*.4,-1.09,z+dz,.718,.019,.036,.006,.008);
      b.plate(i===-2?amber:tin,s*.695,-1.136,z,.068,.080,.14,.008,.018);
    }
    for(let j=0;j<3;j++)b.link([copper,tin,darkBlue][j],[s*(.635+.039*j),-1.122,-1.265],[s*(.635+.039*j),-1.122,2.461],.014,.014,7);
    // Finned, banded darts. These are captive visual props at the bay centre,
    // independent of projectiles created by Film and trails created by VFX.
    const x=s*.33,y=-1.213;
    const band=(col,z1,z2,r1,r2=r1)=>b.link(col,[x,y,.59+z1],[x,y,.59+z2],r1,r2,16);
    band(voidBlack,-1.796,-1.605,.017,.079);
    band(steel,-1.605,-1.48,.079,.104);
    band(amber,-1.48,-1.438,.104,.109);
    band(ivory,-1.438,-.91,.109,.115);
    band(darkBlue,-.91,-.73,.119);
    band(pale,-.73,.65,.115);
    band(steel,.65,.713,.12);
    for(const z of [-1.192,-.97,-.618,.207,1.296])band(steel,z,z+.016,.116);
    for(const z of [-1.24,-.636,1.23])band(darkBlue,z,z+.029,.117);
    band(ivory,.713,1.46,.115);
    band(blue,1.46,1.612,.117);
    band(dark,1.612,1.706,.109,.082);
    band(copper,1.706,1.782,.078,.099);
    band(voidBlack,1.78,1.79,.081);
    for(const t of both){
      b.plate(darkBlue,x+t*.137,y,1.761,.106,.036,.658,.009,.048);
      b.plate(steel,x+t*.167,y-.013,1.831,.055,.013,.435,.004,.024);
      b.link(steel,[x+t*.099,y-.048,-.134],[x+t*.099,y-.048,1.17],.012);
    }
  }
  return b;
}

function gearDoor(s){
  const b=new Batch();
  b.plate(dark,-s*.152,0,0,.292,.034,1.636,.006,.041);
  for(const [z,d,c] of [[-.615,.386,pale],[-.052,.72,ivory],[.4,.154,blue],[.645,.302,ivory]]){
    b.plate(c,-s*.157,-.021,z,.264,.016,d,.004,.027);
    b.plate(steel,-s*.15,.02,z,.21,.013,d*.77,.004,.019);
    for(const x of [.063,.251])b.bolt(-s*x,-.03,z-.5*d+.029,.009);
  }
  return b;
}

function undercarriage(parent,mat,x,y,z){
  const nose=x===0,stem=nose?'Fore':x>0?'Starboard':'Port';
  const socket=new T.Group();
  socket.position.set(x,y,z);socket.rotation.x=nose?.073:0;
  parent.add(socket);
  const b=new Batch();
  b.plate(dark,0,.01,0,.832,.114,1.932,.024,.137);
  b.plate(voidBlack,0,-.052,0,.674,.04,1.79,.015,.062);
  const covers=[];
  for(const s of both){
    b.plate(steel,s*.356,-.059,0,.087,.085,1.743,.014,.034);
    b.plate(s===1?pale:steel,0,-.067,s*.866,.728,.063,.073,.013,.027);
    b.plate(amber,0,-.098,s*.862,.115,.008,.051,.002,.008);
    for(const k of [-1,0,1]){
      const z=k*.55;
      b.link(tin,[s*.302,-.109,z-.138],[s*.302,-.109,z+.138],.024);
      for(const dz of [-.165,.165])b.plate(steel,s*.326,-.096,z+dz,.09,.062,.048,.009,.01);
    }
    covers.push(gearDoor(s).mesh(stem+' / landing hatch',mat,socket,[s*.302,-.109,0]));
  }
  b.mesh(stem+' / socket',mat,socket);
  const outer=new Batch(),inner=new Batch(),foot=new Batch();
  const length=nose?2.03:1.58;
  outer.link(steel,[-.212,0,0],[.212,0,0],.115,.115,12);
  outer.link(dark,[0,0,0],[0,-.837,0],.117,.09,12);
  outer.link(pale,[0,-.22,0],[0,-.708,0],.122,.104,12);
  for(const h of [.23,.637,.743,.804])outer.link(h===.637?blue:tin,[0,-h,0],[0,-h-.044,0],.116,.116,12);
  for(const s of both){
    outer.link(steel,[s*.177,-.018,0],[s*.112,-.553,0],.043);
    outer.link(tin,[s*.112,-.553,0],[s*.058,-.8,0],.023);
    outer.link(copper,[s*.084,-.019,.091],[s*.084,-.74,.091],.012);
  }
  // Lower shock and shoe share a sliding y transform, then the shoe is
  // counter-rotated to stay level while the truck swings down.
  inner.link(tin,[0,1.38,0],[0,.1,0],.064,.064,12);
  for(const s of both){
    inner.link(steel,[s*.071,.89,-.024],[s*.139,.506,-.057],.024,.029);
    inner.link(tin,[s*.139,.506,-.057],[s*.081,.297,.003],.021);
    inner.link(dark,[s*.099,.506,-.057],[s*.162,.506,-.057],.045);
  }
  inner.link(dark,[0,.43,0],[0,.149,0],.086,.089,12);
  for(const h of [.186,.243,.301,.356,.415])inner.link(steel,[0,h,0],[0,h+.024,0],.096,.096,12);
  inner.link(amber,[0,.477,0],[0,.432,0],.079);
  inner.link(steel,[-.181,0,0],[.181,0,0],.087,.087,12);
  foot.plate(steel,0,-.09,0,.391,.109,.71,.025,.109);
  foot.plate(dark,0,-.15,0,.434,.074,.757,.015,.103);
  for(const s of both){
    foot.link(tin,[s*.151,.009,0],[s*.151,-.067,s*.227],.039,.063);
    foot.link(steel,[s*.138,0,0],[s*.138,-.063,-s*.186],.037);
  }
  for(let j=-2;j<=2;j++)foot.plate(rubber,0,-.19,j*.125,.405-Math.abs(j)*.045,.056,.108,.01,.034);
  const strut=outer.mesh(stem+' / pivot',mat,parent,[x,y+.18,z-.21]);
  const slide=inner.mesh(stem+' / shock',mat,strut);
  const shoe=foot.mesh(stem+' / foot',mat,slide);
  return p=>{
    const hatch=smooth(p/.31);
    covers.forEach((door,i)=>door.rotation.z=both[i]*hatch*1.77);
    strut.visible=p>.26;
    strut.rotation.x=-pi*.5*(1-smooth((p-.26)/.50));
    slide.position.y=-.827-(length-.827)*smooth((p-.62)/.38);
    shoe.rotation.x=-strut.rotation.x;
  };
}

export function gear(){
  const g=new T.Group(),mat=brushedFinish();
  g.name='Warden / ventral service deck';
  const b=new Batch();shroud(b);b.mesh('Lower chine fairing',mat,g);
  const contents=bayInterior().mesh('Twin stowed darts and ceiling rails',mat,g);
  const panels=both.map(s=>bayDoor(s).mesh((s>0?'Starboard':'Port')+' / bay leaf',mat,g,[s*.81,-1.366,.59]));
  const legs=[
    undercarriage(g,mat,0,-.86,-4.2),
    ...both.map(s=>undercarriage(g,mat,s*2.05,-1.31,2.9))
  ];
  let parts=0;
  g.traverse(m=>{parts+=m.userData.parts||0;});
  g.userData={
    parts,
    bayDoors(t){
      const p=saturate(t);
      panels.forEach((door,i)=>door.rotation.z=both[i]*p*2.061);
      contents.visible=p>0;
    },
    gear(t){const p=saturate(t);legs.forEach(fn=>fn(p));},
  };
  g.userData.gear(0);g.userData.bayDoors(0);
  return g;
}



