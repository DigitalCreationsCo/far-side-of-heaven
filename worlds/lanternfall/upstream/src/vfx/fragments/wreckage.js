import * as THREE from 'three';

// Unitary fragments. The final deformation is continuous across every layer,
// so bolts, sheets of insulation and cable runs stay fastened to the torn hull.
// Finish is base sRGB, roughness, metalness, relative heat retention.
const steel   = [0x9398a2, .36, .76, .04];
const lip     = [0xb9bcbc, .29, .82, .08];
const ceramic = [0x565958, .59, .14, .05];
const carbon  = [0x322f30, .81, .27, .12];
const foil    = [0xc67f3a, .46, .73, .31];
const copper  = [0xb36642, .32, .84, .18];
const resin   = [0x524038, .65, .34, .56];
const rupture = [0x502e23, .72, .48, .99];
const V = THREE.Vector3;

function mould(bend, twist) {
  const position = [], color = [], finish = [];
  const baked = new THREE.Color();
  function vertex([x, y, z], f) {
    const stress = Math.max(0, x - .21);
    position.push(x, y + bend*stress*stress + twist*x*z, z + .17*stress*stress);
    baked.setHex(f[0]);
    color.push(baked.r, baked.g, baked.b);
    finish.push(f[1], f[2], f[3]);
  }
  function tri(a, b, c, f) {
    vertex(a, f); vertex(b, f); vertex(c, f);
  }
  function quad(a, b, c, d, f) {
    tri(a, b, c, f); tri(a, c, d, f);
  }
  // The rings wind anticlockwise in XZ. The narrow outer lip catches the key
  // light independently of the face and the freshly broken edge.
  function plate(path, y, h, face, side, bevel=.003, hotFrom=Infinity) {
    const n = path.length;
    const centre = path.reduce(([u,v],[x,z]) => [u+x/n,v+z/n], [0,0]);
    const inset = (p,k) => p.map((a,i)=>a+(centre[i]-a)*k);
    const b = Math.min(h*.33,bevel);
    const ring = (d,s) => path.map(p => {
      const [x,z] = inset(p,s); return [x,d,z];
    });
    const bot = ring(y,0), mid = ring(y+h-b,0), top = ring(y+h,Math.min(.11,b*4));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(path.map(p => new THREE.Vector2(...p)), [])) {
      tri(top[a],top[c],top[b],face);
      tri(bot[a],bot[b],bot[c],side);
    }
    for (let i=0; i<n; ++i) {
      const j = (i+1)%n, torn = (path[i][0]+path[j][0])*.5 > hotFrom;
      quad(bot[i],mid[i],mid[j],bot[j], torn ? rupture : side);
      quad(mid[i],top[i],top[j],mid[j], torn ? rupture : lip);
    }
  }
  function bar(x0,x1,z,w,y,h,mat=steel) {
    const c=Math.min(w*.24, .018, (x1-x0)*.14), a=z-w*.5, b=z+w*.5;
    plate([[x0+c,a],[x1-c,a],[x1,a+c],[x1,b-c],[x1-c,b],[x0+c,b],[x0,b-c],[x0,a+c]],
      y,h,mat,carbon,Math.min(.003,w*.09));
  }
  function pipe(points,r,mat,segments=6,hot=false) {
    const pts = points.map(p => new V(...p));
    const end = pts.length-1;
    let prev;
    const frame = new V(0,1,0);
    if (Math.abs(pts[1].clone().sub(pts[0]).normalize().y)>.95) frame.set(1,0,0);
    for (let i=0;i<=end;++i) {
      const axis = pts[Math.min(i+1,end)].clone().sub(pts[Math.max(0,i-1)]).normalize();
      const radial = new V().crossVectors(axis,frame).normalize();
      frame.crossVectors(radial,axis).normalize();
      const ring = [];
      for (let j=0;j<segments;++j) {
        const a=j*2*Math.PI/segments;
        ring.push(pts[i].clone().addScaledVector(frame,r*Math.cos(a)).addScaledVector(radial,r*Math.sin(a)).toArray());
      }
      for (let j=0;j<segments;++j) {
        const k=(j+1)%segments;
        if (prev) quad(prev[j],prev[k],ring[k],ring[j],mat);
        else tri(points[0], ring[k], ring[j],carbon);
        if (i===end) tri(points[i],ring[j],ring[k],hot?rupture:mat);
      }
      prev=ring;
    }
  }
  function bolt(x,y,z,r=.011) {
    pipe([[x,y,z],[x,y+.006,z]],r*1.36,carbon,8);
    pipe([[x,y+.006,z],[x,y+.013,z]],r,lip);
  }
  function build() {
    const g = new THREE.BufferGeometry();
    for (const [key,values] of Object.entries({position,color,finish})) {
      g.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  return {bar,plate,bolt,pipe,build};
}

export function whipple() {
  const {bar,plate,bolt,pipe,build}=mould(.81,.28);
  // The sheared front, spacer and backskin split along different paths.
  plate([[-.54,-.215],[-.39,-.285],[.46,-.26],[.36,-.17],[.52,-.14],
    [.33,-.074],[.42,-.03],[.275,.09],[.312,.147],[.22,.169],[.297,.26],
    [-.47,.26],[-.54,.2]],-.049,.034,steel,carbon,.005,.19);
  plate([[-.53,-.175],[-.43,-.264],[.33,-.25],[.31,-.21],[.506,-.13],
    [.28,-.102],[.33,.08],[.39,.1],[.242,.135],[.43,.228],[.196,.232],
    [-.46,.256],[-.516,.144]],-.015,.011,foil,resin,.002,.22);
  for (const z of [-.215,-.13,-.045,.05,.13,.21]) bar(-.466,.19-Math.sin(32*z)*.09,z,.021,-.004,.042,steel);
  plate([[-.53,-.174],[-.42,-.255],[.24,-.249],[.41,-.186],[.24,-.15],
    [.32,-.11],[.11,-.042],[.21,-.016],[.163,.017],[.27,.063],[.18,.105],
    [.31,.147],[.17,.18],[.295,.242],[-.475,.23],[-.54,.166]],.036,.027,ceramic,carbon,.005,.13);
  plate([[-.48,-.131],[-.38,-.208],[.07,-.2],[.093,-.132],[.046,-.03],
    [-.451,-.027],[-.48,-.066]],.063,.011,steel,carbon,.003);
  bar(-.47,.068,.102,.166,.063,.012,carbon);
  for(let i=0;i<6;i++) bar(-.389,.026,.044+.022*i,.012,.074,.014,steel);
  bar(-.369,-.318,-.117,.13,.074,.003,foil);
  for (const x of [-.435,-.162,.064]) for(const z of [-.209,.206]) bolt(x,.063,z,.009);
  for (const z of [-.119,.064]) {
    pipe([[-.428,-.069,z],[.18,-.069,z],[.39,-.09,z+.015],[.474,-.138,z+.06]],.016,copper,7,true);
    for (const x of [-.27,.08]) pipe([[x,-.068,z],[x+.041,-.068,z]],.023,lip);
  }
  return build();
}

export function girder() {
  const {plate,pipe,build}=mould(-.91,-.25);
  for(const z of [-.09,.09]) {
    for(const y of [-.078,.059]) {
      plate([[-.50,z-.028],[.498+y,z-.028],[.433+y,z],[.51+y,z+.03],
        [-.57,z+.029],[-.47,z]],y,.017,steel,carbon,.003,.4);
    }
    // Torn box-section webs and a clipped lifting eye.
    plate([[-.498,z-.008],[.436,z-.008],[.505,z+.008],[-.474,z+.008]],-.061,.12,ceramic,carbon,.003,.43);
    for (const x of [-.361,-.179,.021,.221,.38]) {
      pipe([[x-.036,-.065,z*1.13],[x+.024,.066,z*1.13]],.012,lip,5);
    }
  }
  for (const y of [-.043,.036]) {
    for(let i=0;i<5;i++) {
      const x=-.45+i*.171,z=i%2===0? .088:-.088;
      pipe([[x,y,z],[x+.171,y,-z]],.016,copper,6);
    }
  }
  for (let i=0;i<4;i++) {
    const z=-.048+i*.028, y=.026*(i-2);
    pipe([[-.52,y*.5,z],[.35,y*.5,z],[.48,y*1.7,z+.007],[.62+i*.04,y*3,z+i*.023]],
      i===1?.014:.009,i===3?carbon:foil,6,true);
  }
  return build();
}

export function radiator() {
  const {bar,pipe,plate,bolt,build}=mould(.64,-.53);
  plate([[-.44,-.12],[-.28,-.256],[.26,-.227],[.401,-.18],[.29,-.10],[.445,-.09],
    [.218,-.031],[.3,.018],[.109,.08],[.168,.234],[-.36,.232],[-.471,.1]],
    -.021,.032,carbon,resin,.004,.18);
  // The fin tips buckle away from the still-hot collector pipe.
  for (let j=0;j<10;j++) {
    const z=-.165+.039*j, x=.32-.025*j+.068*Math.cos(5*j);
    const h=.064+.031*Math.cos(1.26*j);
    plate([[-.31,z-.009],[x+.029,z-.009],[x-.002,z],[x+.03,z+.009],[-.31,z+.009]],
      .01,h,j%2 ? copper : resin, carbon,.003,x);
  }
  bar(-.414,-.303,.01,.371,.004,.112,steel);
  for (const z of [-.128,.123]) bolt(-.351,.116,z,.019);
  pipe([[-.342,-.05,-.222],[-.342,-.05,.172],[-.271,-.05,.26],[.12,-.06,.327],[.31,-.07,.438]],
    .028,copper,9,true);
  pipe([[-.345,-.055,-.015],[-.13,-.055,-.045],[.37,-.055,-.045],[.445,-.18,-.185]],
    .031,carbon,7,true);
  for (const x of [-.28,-.171,.111]) pipe([[x,-.055,-.045],[x+.043,-.055,-.045]],.038,lip,6);
  return build();
}

