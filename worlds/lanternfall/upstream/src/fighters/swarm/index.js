import * as T from 'three';

// Lightweight, silhouette-matched flight models. Each instance batch draws one
// opaque shell and one emissive submesh sharing the same transformation buffer.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const pi=Math.PI, tau=pi*2, both=[-1,1];
const bone=0xd9d9cd, white=0xf5f4e5, blue=0x17448f, cobalt=0x123573;
const coal=0x151d26, iron=0x3c4655, silver=0x98a3b3, copper=0xbc6640;
const gold=0xe8ac50, amber=0xff9c31, glass=0x254351, black=0x0e171f;
const hot=0xff652d, red=0xff2521, ice=0x6ecbff;

class Batch {
  positions=[]; normals=[]; colours=[]; indices=[];
  glints=[];
  glint(pos,r,c,isDrive=false){
    this.glints.push([pos,r,c,isDrive?1:0]);
  }
  // Rows are station, axis offsets, radii and finish of the outgoing strip.
  // Separate strip colours keep narrow painted markings at distant LOD.
  skin(rows,count=8,transform=p=>p,paint=null){
    const rings=rows.map(([z,x,y,a,b])=>Array.from({length:count},(_,i)=>{
      const t=tau*i/count;
      return transform(V(x+a*Math.cos(t),y+b*Math.sin(t),z));
    }));
    const norms=rings.map((ring,j)=>ring.map((p,k)=>{
      const prev=rings[Math.max(0,j-1)], next=rings[Math.min(j+1,rings.length-1)];
      const radial=rows[j][3]?ring:j===0?next:prev;
      return radial[(k+1)%count].clone().sub(radial[(k+count-1)%count])
        .cross(next[k].clone().sub(prev[k])).normalize();
    }));
    for(let j=0;j<rings.length-1;j++)for(let k=0;k<count;k++){
      const c=new T.Color(paint?paint(rows[j][5],k,j,count):rows[j][5]);
      const l=(k+1)%count,start=this.positions.length/3;
      for(const [a,b] of [[j,k],[j,l],[j+1,l],[j+1,k]]){
        const p=rings[a][b],n=norms[a][b];
        this.positions.push(p.x,p.y,p.z);
        this.normals.push(n.x,n.y,n.z);
        this.colours.push(c.r,c.g,c.b);
      }
      if(rows[j][3])this.indices.push(start,start+1,start+2);
      if(rows[j+1][3])this.indices.push(start,start+2,start+3);
    }
  }
  rings(rows,count=8,x=0,y=0,paint=null){
    this.skin(rows.map(([z,r,c])=>[z,x,y,r,r,c]),count,undefined,paint);
  }
  strut(start,end,radius,tint,count=4){
    const d=end.clone().sub(start),rad=new T.Quaternion().setFromUnitVectors(V(0,0,1),d.clone().normalize());
    this.skin([[0,0,0,radius,radius,tint],[d.length(),0,0,radius,radius]],count,p=>p.applyQuaternion(rad).add(start));
  }
  geometry(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3));
    g.setIndex(this.indices);g.computeBoundingSphere();return g;
  }
}

// Edge curvatures matter more than small hardware at five to sixty pixels.
function kestrel(m,l){
  m.skin([
    [-9.65,0,-.19,0,0,coal],[-9.28,0,-.18,.31,.29,iron],[-8.65,0,-.15,.58,.44,blue],
    [-8.19,0,-.09,.73,.51,bone],[-6.1,0,.04,1.22,.8,bone],[-4,0,.05,1.63,.93,bone],
    [-2.48,0,0,2.12,.99,white],[-.36,0,0,3.21,1.05,bone],[1.93,0,0,3.96,1.12,bone],
    [3.28,0,0,3.94,1.07,white],[4.7,0,0,3.44,.96,blue],[5.98,0,0,2.71,.87,cobalt],
    [6.48,0,0,1.65,.75,amber],[6.83,0,0,1.14,.59,blue],[7.5,0,0,.44,.22,iron],[7.52,0,0,0,0]
  ],12,undefined,(c,k,j)=>k===11||k===6?coal:k>=7&&k<=10?iron:(k===0||k===5)&&j>2?blue:c);
  m.skin([
    [-6.08,0,.88,0,0,iron],[-5.65,0,.99,.59,.53,glass],[-4.61,0,1.04,.87,1.12,glass],
    [-3.28,0,1.07,.93,1.16,silver],[-3.09,0,1.04,.9,1.11,glass],[-2.55,0,1,.69,.67,bone],[-1.92,0,.94,0,0]
  ],10);
  m.skin([[.43,0,1,0,0,iron],[1.07,0,1.09,.68,.22,copper],[3.25,0,1.12,.62,.43,copper],[4.89,0,1.02,.67,.28,iron],[5.91,0,.84,0,0]],8);
  for(const s of both){
    const turn=p=>V(s*p.z,p.y,-s*p.x);
    m.skin([
      [2.75,-1.26*s,0,3.1,.36,bone],[4,-1.83*s,.18,2.52,.29,bone],
      [5.58,-2.36*s,.27,1.82,.24,amber],[5.97,-2.52*s,.28,1.61,.19,blue],
      [6.65,-2.65*s,.3,1.35,.16,white],[7.62,-2.89*s,.34,.96,.12,cobalt],
      [7.97,-2.94*s,.37,.67,.081,iron],[8.05,-2.94*s,.37,0,0]
    ],10,turn,(c,k,j)=>k>4?j===3?blue:iron:j<2&&(k===0&&s===1||k===4&&s===-1)?blue:c);
    m.skin([
      [-3.46,1.36*s,.15,.13,.12,bone],[-1.76,1.69*s,.09,.81,.71,bone],
      [.38,1.87*s,0,1.18,1.09,bone],[2.25,2.04*s,0,1.3,1.31,gold],
      [2.56,2.05*s,0,1.31,1.31,bone],[4.06,2.05*s,0,1.29,1.29,bone],
      [5.35,2.05*s,0,1.32,1.28,blue],[5.67,2.05*s,0,1.32,1.28,bone],
      [6.37,2.05*s,0,1.29,1.3,iron],[7.1,2.05*s,0,1.03,1.03,copper],
      [7.66,2.05*s,0,1.09,1.09,iron],[8.4,2.05*s,0,1.18,1.18,silver],
      [8.72,2.05*s,0,1.29,1.29,copper],[9.21,2.05*s,0,1.29,1.29,coal],[9.45,2.05*s,0,1.21,1.21,iron],[9.45,2.05*s,0,0,0]
    ],12,undefined,(c,k,j)=>j<3&&(k===1||k===4)?blue:j>=3&&j<6&&k===2?iron:c);
    l.rings([[9.46,.99,0x3172dc],[9.47,.62,0xb4edff],[9.47,0]],12,2.05*s);
    l.glint(V(2.05*s,0,9.55),.85,0x479aff,true);
    for(const y of [-1,1]){
      for(const x of [-1,1]){
        const px=2.05*s+.795*x;
        m.strut(V(px,.77*y,6.29),V(px,.83*y,9.34),.123,iron,5);
      }
    }
    for(const z of [-.38,.03,.44,.85]){
      m.strut(V(s*2.09,1.047,z),V(s*2.51,.803,z+.26),.112,coal,5);
    }
    m.strut(V(s*.73,1.24,1.16),V(s*.73,1.21,4.73),.109,iron,5);
    for(let k=0;k<8;k++){
      const z=1.3+k*.454;
      m.strut(V(s*.067,1.32+.21*Math.sin(k*pi/7),z),V(s*.5,1.29+.21*Math.sin(k*pi/7),z),.117,coal,4);
    }
    for(const [x,y,z,w] of [[7.92,.42,2.41,.82],[3.44,3.47,5.33,.51],[1.263,.487,-4.54,.63]]){
      l.strut(V(s*x,y,z),V(s*x,y,z+w),.102,ice,6);
      l.glint(V(s*x,y,z+w*.5),.38,0x4d9cff);
    }
    m.skin([
      [0,4.17,0,1.721,.19,bone],[.95,4.77,0,1.25,.141,white],
      [1.82,5.18,0,.87,.102,amber],[2.03,5.29,0,.76,.098,blue],
      [2.62,5.67,0,.51,.076,cobalt],[2.84,5.78,0,0,0]
    ],8,p=>V(s*(2.48+.36*p.z)+p.y,1.06+.93*p.z,p.x));
  }
}

function thorn(m,l){
  m.skin([
    [-11,0,-.18,0,0,iron],[-10.65,0,-.18,.15,.15,silver],[-10.15,0,-.18,.31,.28,iron],
    [-8.26,0,-.13,.74,.62,coal],[-6.37,0,-.03,1.12,.94,iron],[-4.27,0,.09,1.37,1.18,copper],
    [-2.23,0,-.03,1.23,1.2,iron],[-.91,0,-.12,1.02,1.09,coal],[2.67,0,0,1.07,1.12,copper],
    [4.29,0,.09,1.8,1.27,copper],[5.39,0,.21,2.2,1.34,iron],[7.54,0,.28,1.5,1.03,copper],
    [9.23,0,.39,.43,.36,iron],[9.37,0,.39,0,0]
  ],10,undefined,(c,k,j)=>k===2?iron:j<=7&&k===9?copper:c);
  m.skin([
    [-6.97,0,.58,0,0,copper],[-6.21,0,.63,.66,.79,glass],[-5.02,0,.88,.808,1.04,copper],
    [-4.88,0,.88,.815,1.07,glass],[-3.67,0,1,.79,1.09,glass],[-3.17,0,.99,.75,.94,iron],[-2.3,0,.87,0,0]
  ]);
  m.skin([
    [1.16,4.42,0,2.85,.37,copper],[2.24,4.84,.11,1.94,.25,iron],
    [3.66,5.66,.29,1.22,.16,copper],[4.24,6,.42,0,0]
  ],8,p=>V(p.y,p.z,p.x));
  for(const s of both){
    m.skin([
      [-9.68,4.15*s,2.03,0,0,copper],[-9.04,4.46*s,1.85,.18,.31,iron],
      [-7.3,5.28*s,1.29,.37,.59,copper],[-5.37,5.92*s,.5,.54,.87,iron],
      [-3.29,6.33*s,-.24,.665,.97,copper],[-1.08,6.45*s,-.7,.69,.99,copper],
      [.52,6.22*s,-.9,.75,.861,0x92432a],[2.27,5.79*s,-.79,.98,.86,copper],
      [4,5*s,-.3,1.17,.91,copper],[5.33,4.25*s,.18,1.31,1.13,iron],
      [6.79,3.71*s,.45,1.07,1.06,copper],[7.84,3.8*s,.58,.57,.65,iron],[8.81,4.04*s,.86,0,0]
    ],10,undefined,(c,k,j)=>k>=6&&k<=9?coal:k===2&&j===3?iron:(j<4&&s===-1&&k!==1)?coal:c);
    l.strut(V(4.47*s,2.14,-9.04),V(5.23*s,1.84,-7.48),.122,red,6);
    l.glint(V(4.85*s,1.99,-8.26),.53,red);
    l.glint(V(6.98*s,-.42,-2.54),.52,red);
    l.glint(V(.72*s,.314,-7.71),.38,red);
    for(let k=0;k<5;k++){
      const z=-4.86+.423*k;
      m.strut(V((6.2+k*.125)*s,1.153-.142*k,z),V((5.8+k*.128)*s,1.21-.145*k,z),.104,coal,4);
    }
    l.strut(V(6.92*s,-.28,-3.4),V(7.04*s,-.68,-1.57),.114,red);
    m.skin([
      [1.99,2.55*s,0,.81,.84,iron],[2.95,2.58*s,0,1.16,1.17,copper],
      [4.32,2.59*s,0,1.31,1.36,iron],[5.51,2.6*s,0,1.43,1.51,copper],
      [7.19,2.6*s,0,1.36,1.31,iron],[8.39,2.6*s,0,1.16,1.18,copper],
      [8.67,2.6*s,0,1,1,coal],[9.29,2.6*s,0,.83,.87,copper],
      [10.43,2.6*s,0,1,1,iron],[10.96,2.6*s,0,.94,.94,coal],[10.96,2.6*s,0,0,0]
    ],10,undefined,(c,k)=>k===2?coal:c);
    l.rings([[10.97,.78,0xed4c1a],[10.98,.46,0xffc481],[10.98,0]],10,2.6*s);
    l.glint(V(2.6*s,0,11.08),.79,hot,true);
    for(let k=0;k<8;k++){
      const dx=Math.cos(tau*k/8),dy=Math.sin(tau*k/8);
      m.strut(V(2.6*s+1.03*dx,1.03*dy,8.76),V(2.6*s+.98*dx,.98*dy,10.73),.093,iron,5);
      if(k%2===0)l.strut(V(2.6*s+1.01*dx,1.01*dy,9.41),V(2.6*s+1.01*dx,1.01*dy,10.54),.082,hot,5);
    }
    const x=2.43*s;
    m.rings([[-4.26,0,iron],[-3.76,.69,gold],[-3.05,.91,iron],[-2.81,.963,gold],[.46,.982,iron],[.67,.974,gold],[1.86,.88,copper],[2.41,.64,iron],[2.51,0]],8,x,0);
    m.strut(V(x,.7,-3.87),V(x,1.25,3.06),.096,iron);
    m.strut(V(3.38*s,-.27,-3.67),V(3.59*s,-.35,3.04),.12,copper);
    for(const z of [-3.46,-1.47,.53]){
      m.strut(V(x,.96,z),V(3.4*s,-.29,z+.99),.067,iron);
      m.strut(V(3.4*s,-.29,z+.99),V(x,1.06,z+2),.069,iron);
      m.strut(V(x,1.04,z),V(.51*s,.86,z+.31),.096,silver);
    }
    l.strut(V(.55*s,.26,-8.55),V(.89*s,.38,-7.09),.106,red);
  }
}

function drone(m,l){
  // Small relay skiffs have a suspended lens and two shield hoops.
  m.skin([
    [-2.68,0,0,0,0,coal],[-2.3,0,0,.37,.28,silver],[-1.57,0,.11,.67,.48,blue],
    [-.33,0,.08,.89,.76,bone],[.93,0,0,.81,.59,blue],[1.84,0,.02,.41,.35,iron],[2.29,0,0,0,0]
  ],10);
  m.rings([[-2.658,0,iron],[-2.649,.24,silver],[-2.55,.32,iron],[-2.26,.38,coal],[-2.13,.409,iron],[-2.12,0]],14);
  l.rings([[-2.697,0,0xbceeff],[-2.649,.132,ice],[-2.62,.171]],12);
  l.glint(V(0,0,-2.72),.32,ice);
  m.rings([[-.41,.741,coal],[-.346,.778,silver],[-.25,.77,iron],[-.236,.752,coal],[-.157,.723,bone],[-.131,.698]],14,0,.07);
  m.skin([[-1.46,0,.42,0,0,iron],[-.97,0,.681,.32,.19,glass],[.31,0,.734,.39,.29,blue],[.84,0,.54,.26,.14,iron],[1.08,0,.338,0,0]],12);
  for(const y of both){
    for(let j=0;j<8;j++){
      const z=-.61+j*.144,h=y>0?.845+.169*Math.sin(j*pi/8):.577+.047*Math.sin(j*pi/8);
      m.strut(V(-.202,h*y,z),V(.202,h*y,z),.042,iron,5);
    }
  }
  for(const s of both){
    m.skin([
      [-2,1.32*s,.06,0,0,iron],[-1.54,1.49*s,.01,.22,.19,bone],
      [-.78,1.79*s,-.13,.32,.39,amber],[.35,1.82*s,-.14,.38,.43,bone],
      [1.21,1.38*s,0,.4,.46,cobalt],[1.87,1.14*s,.21,.38,.41,silver],
      [2.47,1.09*s,.26,.32,.32,iron],[2.47,1.09*s,.26,0,0]
    ]);
    l.rings([[2.49,.25,ice],[2.51,0]],10,1.09*s,.26);
    l.glint(V(1.09*s,.26,2.57),.31,ice,true);
    m.rings([[2.05,.309,iron],[2.07,.394,silver],[2.14,.388,copper],[2.32,.347,coal],[2.38,.346,iron],[2.44,.326]],12,1.09*s,.26);
    m.rings([[-1.04,.316,iron],[-.97,.398,gold],[-.85,.402,iron],[-.78,.393,amber],[-.71,.361]],12,1.78*s,-.12);
    l.strut(V(2.185*s,-.137,-.49),V(2.19*s,-.132,.139),.063,ice,6);
    l.glint(V(2.19*s,-.135,-.241),.218,ice);
    for(const z of [-.21,.09,.39]){
      m.strut(V(1.64*s,.269,z),V(1.93*s,.282,z),.044,iron,5);
    }
    for(const y of both){
      m.strut(V(.38*s,.48*y,-.791),V(1.46*s,.11,.831),.058,iron,6);
      m.strut(V(.37*s,.48*y,.79),V(1.58*s,.06,-.828),.055,copper,6);
    }
    for(const u of both){
      m.strut(V(.43*s,.44*u,-.81),V(1.7*s,-.11,-.83),.102,iron);
      m.strut(V(.37*s,.48*u,.77),V(1.51*s,-.11,.83),.091,silver);
      m.skin([
        [0,0,-s*u*1.12,.117,.7,bone],[.71,.27,-s*u*1.45,.087,.45,blue],[1.03,.57,-s*u*1.69,0,0]
      ],6,p=>V(s*(1.51+p.x),u*p.z,-s*u*p.y));
    }
  }
}

// Distant and close variants share the stowed dart's proportions and livery.
function dart(m,l,detail=false,hostile=false){
  const band=hostile?0x9a3421:cobalt, base=hostile?0x8c939b:bone;
  const rows=[
    [-1.8,0,black],[-1.604,.08,silver],[-1.487,.104,gold],[-1.437,.11,base],
    [-.905,.118,band],[-.72,.119,base],[.625,.12,iron],[.682,.12,base],
    [1.232,.118,band],[1.454,.118,iron],[1.582,.088,copper],[1.796,.114,iron],[1.796,0]
  ];
  const N=detail?40:8,light=hostile?hot:ice;
  m.rings(rows,N,0,0,(c,k,j)=>c===base&&j===5&&k%N===0?silver:c);
  l.rings([[1.798,.088,light],[1.8,0]],N);
  for(let j=0;j<4;j++){
    const angle=.25*pi+j*pi*.5;
    const radial=p=>V(p.z*Math.cos(angle)-p.y*Math.sin(angle),p.z*Math.sin(angle)+p.y*Math.cos(angle),-p.x);
    m.skin([
      [.105,-1.09,0,.465,.017,band],[.207,-1.241,0,.284,.015,base],
      [.303,-1.37,0,.163,.013,gold],[.334,-1.398,0,0,0]
    ],detail?10:4,radial);
    if(!detail)continue;
    const pt=(r,z)=>V(r*Math.cos(angle),r*Math.sin(angle),z);
    m.skin([
      [.116,-.28,0,.752,.021,silver],[.125,-.29,0,.694,.017,iron],
      [.133,-.36,0,.461,.011,band],[.137,-.38,0,0,0]
    ],8,radial);
    m.skin([
      [.119,-1.064,0,.474,.028,iron],[.131,-1.094,0,.454,.024,silver],[.138,-1.109,0,0,0]
    ],8,radial);
    m.strut(pt(.138,1.484),pt(.293,1.494),.006,iron,6);
    m.strut(pt(.124,-.624),pt(.124,-.021),.006,silver,7);
    l.strut(pt(.128,-.394),pt(.128,-.327),.005,light,6);
    for(const z of [-.587,-.481,.083,.246,.486,1.069,1.245,1.382]){
      const r=z>.6?.134:z>0?.129:.126;
      m.strut(pt(r-.001,z),pt(r+.004,z),.006,coal,6);
    }
  }
  if(!detail)return;
  // Fine circumferential joints, asymmetric clips and nested luminous rim.
  for(const [z,r,w,c] of [
    [-1.619,.079,.006,iron],[-1.57,.091,.011,coal],[-1.484,.106,.01,amber],
    [-1.408,.111,.006,iron],[-1.265,.114,.005,silver],[-1.122,.116,.006,silver],
    [-.928,.12,.012,iron],[-.864,.121,.013,blue],[-.753,.121,.009,silver],
    [-.689,.122,.006,iron],[-.29,.121,.006,silver],[.112,.121,.004,silver],
    [.598,.123,.013,silver],[.629,.124,.011,bone],[.659,.122,.012,silver],
    [.734,.121,.006,iron],[1.187,.121,.011,iron],[1.279,.121,.007,silver],
    [1.469,.118,.023,iron],[1.51,.115,.023,silver],[1.592,.094,.019,coal],
    [1.632,.101,.016,0x6c5974],[1.678,.107,.009,0x58517b],[1.764,.115,.019,silver]
  ])m.rings([[z-w,r*.965,coal],[z-w*.58,r,c],[z+w*.58,r,c],[z+w,r*.965]],N);
  const radialPoint=(a,r,z)=>V(r*Math.cos(a),r*Math.sin(a),z);
  for(let j=0;j<16;j++){
    const a=j*tau/16;
    const at=(r,z)=>radialPoint(a,r,z);
    m.strut(at(.091,1.569),at(.109,1.728),.007,j%2?iron:0xb67845,6);
    for(const z of [-.826,.638,1.455]){
      m.strut(at(.117,z),at(.124,z),.005,iron,6);
      m.strut(at(.124,z),at(.126,z),.003,silver,6);
    }
    if(j%4===0){
      m.strut(at(.12,-.716),at(.12,.411),.009,band,8);
      for(const z of [-.512,-.462,-.412]){
        m.strut(at(.125,z),at(.125,z+.021),.006,amber,6);
      }
      m.strut(at(.108,-1.446),at(.116,-1.037),.007,copper,6);
      l.strut(at(.122,1.276),at(.122,1.366),.005,light,6);
    }
  }
  l.rings([[1.7985,.069,white],[1.799,.053,light],[1.8,0]],N);
}

function shellMaterial(kind,detail=false){
  const metal=kind==='hollow';
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.39:.44,metalness:metal?.55:.24});
  if(!detail){
    if(kind==='missile')return m;
    m.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 craftSpace;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncraftSpace=position;');
      s.fragmentShader='varying vec3 craftSpace;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 metre=vec2(craftSpace.x+.55*craftSpace.y,craftSpace.z+.21*craftSpace.y);
        vec2 section=metre*vec2(1.97,1.22);
        section.y+=.07*floor(section.x);
        vec2 q=fract(section);
        vec2 width=min(q,1.-q)/vec2(1.97,1.22);
        float dist=min(width.x,width.y);
        float fade=1.-smoothstep(.049,.42,length(fwidth(metre)));
        float variation=fract(sin(dot(floor(section),vec2(17.41,21.88)))*4871.28);
        float scuff=fract(sin(dot(floor(metre*vec2(71.,18.)),vec2(43.17,12.46)))*1874.93);
        float seam=1.-smoothstep(.002,.015+scuff*.007,dist);
        float fastener=1.-smoothstep(.012,.027,length(width-.056));
        float stain=smoothstep(.81,1.,scuff);
        float wear=.91+.16*variation-.1*stain-.44*fastener-.57*seam;
        diffuseColor.rgb*=mix(.921,max(.207,wear),fade);
      `);
    };
    return m;
  }
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 dartPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ndartPoint=position;');
    shader.fragmentShader='varying vec3 dartPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 dartUv=vec2(dot(dartPoint.xy,vec2(1.0,0.835)),dartPoint.z);
      vec2 cell=floor(dartUv*vec2(460.,93.));
      float brush=fract(sin(dot(cell,vec2(12.9,73.54)))*32185.11);
      float coarse=.6+.4*cos(dartPoint.z*23.+sin(34.*dartPoint.y));
      float pit=smoothstep(.968,.996,brush);
      float fade=1.-smoothstep(.003,.014,length(fwidth(dartPoint)));
      diffuseColor.rgb*=.92+.08*coarse+.17*(brush-.5)*fade-.66*pit*fade;
      diffuseColor.rgb*=1.-.28*smoothstep(1.31,1.73,dartPoint.z);
    `);
  };
  return m;
}
// The actual plumes belong to VFX. This small, depth-tested light spill
// preserves the direction and hue of each aperture at a few pixels across.
function lightSpill(glints){
  const pos=[],rgb=[],attr=[],indices=[];
  for(const [p,r,c,burn] of glints){
    const color=new T.Color(c),i=pos.length/3;
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pos.push(p.x+x*r,p.y+y*r,p.z);
      rgb.push(color.r,color.g,color.b);
      attr.push(x,y,r,burn);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(pos.map((_,i)=>i%3===2?1:0),3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setAttribute('spill',new T.Float32BufferAttribute(attr,4));
  geo.setIndex(indices);
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  mat.onBeforeCompile=s=>{
    s.vertexShader='attribute vec4 spill; varying vec3 aperture;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.xy-=spill.xy*spill.z;
    `).replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 axis=mat3(modelViewMatrix)*mat3(instanceMatrix)*vec3(0.,0.,1.);
      float radius=spill.z;
      aperture=vec3(spill.xy,spill.w);
      mvPosition.xy+=spill.xy*radius*2.23+axis.xy*(radius*spill.w*.55);
      gl_Position=projectionMatrix*mvPosition;
    `);
    s.fragmentShader='varying vec3 aperture;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float r2=dot(aperture.xy,aperture.xy);
      float profile=.72*exp(-4.25*r2)+1.3*exp(-18.*r2);
      diffuseColor.a*=profile*(1.-smoothstep(.63,1.,r2))*mix(.83,.71,aperture.z);
    `);
  };
  return [geo,mat];
}
const templates=new Map();
function meshes(kind,detail=false,hostile=false){
  const id=kind+(detail?'_detail':'')+(hostile?'_copper':'');
  if(templates.has(id))return templates.get(id);
  const m=new Batch(),l=new Batch();
  const build={warden:kestrel,hollow:thorn,drone,missile:dart}[kind];
  if(!build)throw new RangeError('Unknown fighter batch '+kind);
  build(m,l,detail,hostile);
  const template=[
    [m.geometry(),shellMaterial(kind,detail)],
    [l.geometry(),new T.MeshBasicMaterial({vertexColors:true,color:new T.Color().setScalar(kind==='missile'?4.4:3.7)})]
  ];
  if(l.glints.length)template.push(lightSpill(l.glints));
  templates.set(id,template);return template;
}

export function missile(opts={}){
  const group=new T.Group();
  group.name='Dart / foreground';
  group.userData.anchors={nozzle:V(0,0,1.8)};
  const shapes=meshes('missile',true,opts.team==='hollow');
  for(const [geometry,material] of shapes){
    const skin=new T.Mesh(geometry,material);
    skin.name=material.isMeshBasicMaterial?'Luminous trim':'Ceramic casing';
    skin.receiveShadow=skin.castShadow=!material.isMeshBasicMaterial;
    group.add(skin);
  }
  return group;
}

export function fleet(kind,count){
  if(!Number.isSafeInteger(count)||count<0)throw new RangeError('Expected a non-negative instance count');
  const [[geometry,material],[glow,emit],spill]=meshes(kind);
  const object=new T.InstancedMesh(geometry,material,count);
  const lights=new T.InstancedMesh(glow,emit,count);
  lights.instanceMatrix=object.instanceMatrix;
  object.instanceMatrix.setUsage(T.DynamicDrawUsage);
  object.name='Formation / '+kind;lights.name=kind+' / running lights';
  object.frustumCulled=lights.frustumCulled=false;
  object.add(lights);
  if(spill){
    const halo=new T.InstancedMesh(spill[0],spill[1],count);
    halo.instanceMatrix=object.instanceMatrix;
    halo.name=kind+' / aperture glow';halo.frustumCulled=false;
    object.add(halo);
  }
  const mat=new T.Matrix4().makeTranslation(0,-9e8,0),scale=V(1,1,1);
  for(let i=0;i<count;i++){
    object.setMatrixAt(i,mat);
    const tint=1-.11*((31*i+13)%67)/66;
    object.setColorAt(i,new T.Color(tint,tint,tint*(.983+.033*((7*i)%13)/12)));
  }
  object.instanceMatrix.needsUpdate=true;
  return {
    object,
    setPose(i,pos,quat){
      if(i<0||i>=count||!Number.isInteger(i))throw new RangeError('Formation slot out of range');
      object.setMatrixAt(i,mat.compose(pos,quat,scale));
      object.instanceMatrix.needsUpdate=true;
    }
  };
}
