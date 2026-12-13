import * as THREE from 'three';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const sin=Math.sin, cos=Math.cos, sides=[-1,1], tau=2*Math.PI;
const ash=0x353842, soot=0x171a20, metal=0x76838a, steel=0xb3b6ad;
const brass=0xe7ad72, bronze=0xbc633d, red=0x862e29, vein=0xe02822;
const expo=(u,b)=>Math.sign(u)*Math.pow(Math.abs(u),b);

// Relative to the head stations. Both seats, including the restraint webbing
// and cable looms, bake down into the existing fixed carapace draw groups.
export function tandem({anchors,orb,piece,beam,hoop}){
  // Sampled strips run from the left to right temple, then chin to crown.
  // Preserving the vertex colours lets the curved optics reflect a distant
  // blue horizon and the amber instrument deck even without an environment.
  function skin(width,height,point,colour,finish='skin',tint){
    const p=[],tri=[];
    for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
      p.push(point(i/width,j/height));
      const k=j*(width+1)+i;
      if(i&&j)tri.push(k-width-2,k-1,k,k-width-2,k,k-width-1);
    }
    const g=new THREE.BufferGeometry().setFromPoints(p);
    g.setIndex(tri);
    piece(g,colour,finish);
    if(tint){
      const c=g.attributes.color;
      for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
        const k=j*(width+1)+i;
        const t=tint(i/width,j/height);
        c.setXYZ(k,c.getX(k)*t[0],c.getY(k)*t[1],c.getZ(k)*t[2]);
      }
    }
  }
  function loft(P,rows,c,n=16,power=.8){
    skin(n,rows.length-1,(u,v)=>{
      const [y,w,d,z=0]=rows[Math.round(v*(rows.length-1))],a=tau*(u-.5);
      return P(w*expo(sin(a),power),y,z-d*expo(cos(a),power));
    },c,'skin',(u,t)=>{
      const a=.46+.54*Math.min(1,.06+2*t);
      return [a,a,a];
    });
  }
  // Chamfered, closed instrument casings, restraint latches and bolsters.
  function pad(p,w,h,d,c,roll=0,pitch=0,material='skin'){
    const x=w*.5,y=h*.5,z=d*.5,r=Math.min(x,y)*.33;
    const b=Math.min(r*.47,z*.43),g=new THREE.BufferGeometry(),pts=[],ix=[];
    for(const [dep,e] of [[-z,b],[-z+b,0],[z-b,0],[z,b]]){
      const X=x-e,Y=y-e;
      for(const [a,f] of [[-X+r,-Y],[X-r,-Y],[X,-Y+r],[X,Y-r],[X-r,Y],[-X+r,Y],[-X,Y-r],[-X,-Y+r]])pts.push(V(a,f,dep));
    }
    for(let j=0;j<3;j++)for(let i=0;i<8;i++){
      const a=j*8+i,b=j*8+(i+1)%8;
      ix.push(a,b,b+8,a,b+8,a+8);
    }
    for(let j=1;j<7;j++)ix.push(0,j+1,j,24,24+j,24+j+1);
    g.setFromPoints(pts);g.setIndex(ix);
    g.rotateZ(roll).rotateX(pitch).translate(...p.toArray());
    piece(g,c,material,true);
  }
  const line=(points,r,c,n=12,k=5,m='skin')=>{
    piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),n,r,k,false),c,m);
  };
  for(const [i,anchor] of anchors.crew.entries()){
    const rear=i===1;
    const S=(x,y,z)=>V(x,y,z).add(anchor);
    const yaw=rear?.41:-.22;
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rear?.053:-.066,yaw,rear?-.069:.044,'YXZ'));
    const base=S(rear?-.019:.014,.055,rear?-.022:-.047);
    const H=(x,y,z)=>V(x,y,z).applyQuaternion(q).add(base);
    const shell=rear?0x9faeb2:0xe2c995;
    // Pressure liner, tapered jaw, flared occipital rim, flattened crown.
    loft(H,[[-.205,.083,.107,.028],[-.18,.151,.159,.023],[-.082,.191,.198,.012],
      [.046,.192,.207,.015],[.12,.164,.178,.015],[.16,.132,.155,.015],
      [.193,.084,.103,.012],[.206,.028,.047,.013],[.207,.0003,.0005,.012]],shell,24,.88);
    loft(H,[[-.188,.137,.159],[-.173,.161,.183],[-.146,.175,.195],[-.132,.169,.191]],ash,18,.79);
    const pane=(u,t,gap=0)=>{
      const a=(u-.5)*2.73, k=1-.192*Math.abs(a)**2;
      const height=(t-.49)*.177*k+.026+.008*cos(3*a);
      const span=.212+gap-.027*(t-.5)**2;
      return H(span*sin(a),height,.002-(span+.045)*cos(a));
    };
    skin(36,18,(u,t)=>pane(u,t),0xffffff,'lacquer',(u,t)=>{
      const l=.30+.70*sin(Math.PI*u);
      const sky=Math.exp(-((t-.68+.08*cos(6*u))**2)*104),dim=Math.exp(-((t-.236)**2)*100);
      const flare=Math.exp(-((u-(rear?.35:.646))**2)*352-((t-.681)**2)*431);
      const slit=.65*Math.exp(-((t-.36-.15*sin(4*u))**2)*1630)*Math.exp(-((u-.38)**2)*41);
      return [l*(.014+.091*sky+.112*dim+.66*flare+slit),l*(.026+.16*sky+.04*dim+.58*flare+.52*slit),
              l*(.04+.235*sky+.009*dim+.43*flare+.28*slit)];
    });
    for(const u of [.31,.34,.36,.705,.73]){
      orb(pane(u,.181+u*.059,.003),.0039,.0023,.0032,0x931113,'red',6,3);
    }
    for(const t of [0,1]){
      const arc=Array.from({length:9},(_,j)=>pane(j/8,t,.001));
      line(arc,t?.016:.012,soot,18,6);
      line(Array.from({length:9},(_,j)=>pane(j/8,t,t?.014:.011)),.0044,t?brass:steel,16,4);
    }
    skin(18,2,(u,t)=>{
      const a=(u-.5)*2.73;
      const arc=pane(u,1);
      const top=H(.148*sin(a),.155-.042*a*a,.016-.147*cos(a));
      return arc.lerp(top,t);
    },rear?bronze:0x973830);
    for(const s of sides){
      const axis=V(s,0,0).applyQuaternion(q);
      const E=(x,y=0,z=.001)=>H(x*s,y,z);
      beam(E(.164),E(.212),.106,ash,.098,14);
      beam(E(.209),E(.232),.083,bronze,.074,14);
      hoop(E(.229),.062,.009,brass,axis,'skin',12);
      beam(E(.231),E(.244),.046,soot,.042,10);
      beam(E(.243),E(.25),.026,steel,.023,6);
      for(let h=0;h<5;h++){
        const a=h*tau/5;
        beam(E(.231,.051*sin(a),.051*cos(a)),E(.237,.051*sin(a),.051*cos(a)),.0068,steel,.0068,5);
      }
      line([E(.185,-.02,-.051),E(.173,-.08,-.116),E(.124,-.121,-.176),E(.062,-.124,-.197)],.016,bronze,8);
      line([E(.16,.073,-.094),E(.136,.144,-.085),E(.073,.193,-.043),E(.056,.202,.025),
            E(.075,.161,.121),E(.121,.101,.154)],.008,ash,10);
      beam(E(.147,.116,-.112),E(.157,.119,-.122),.011,brass,.01,5);
    }
    // Equipment plate at the mouth and ribbed breathing tube. Both crew
    // have independent masks and their hoses leave on opposite sides.
    beam(H(0,-.111,-.128),H(0,-.096,-.233),.115,ash,.086,9);
    beam(H(0,-.096,-.224),H(0,-.096,-.241),.076,metal,.065,9);
    for(let k=0;k<3;k++)beam(H(-.037,-.103+.014*k,-.242),H(.037,-.103+.014*k,-.242),.0048,soot,.0048,5);
    const a=rear?-1:1;
    const hose=new THREE.CatmullRomCurve3([H(a*.058,-.127,-.19),H(a*.079,-.157,-.272),
      S(a*.185,-.194,-.32),S(a*.192,-.31,-.254),S(a*.131,-.402,-.164)]);
    piece(new THREE.TubeGeometry(hose,22,.027,7,false),soot);
    for(let n=0;n<16;n++){
      const u=(n+.5)/16;
      beam(hose.getPoint(u-.02),hose.getPoint(u+.02),.032,n===0||n===15?brass:0x50515a,.032,8);
    }
    // Side-bolstered seats, shoulders and pressure collar.
    pad(S(0,-.239,.245),.696,.996,.155,ash,0,-.095);
    pad(S(0,.025,.209),.47,.438,.145,0x46322d);
    pad(S(0,.225,.201),.499,.056,.116,metal);
    loft(S,[[-.688,.19,.122,.007],[-.458,.248,.152],[-.286,.275,.176],
      [-.2,.285,.15,.01],[-.135,.224,.113],[-.111,.12,.1]],0x53373a,12,.63);
    for(const [k,c] of [ash,brass,metal].entries()){
      hoop(S(0,-.157+.019*k,0),.174-.004*k,.017,c,V(0,1,0),'skin',16);
    }
    for(const s of sides){
      const P=(x,y,z)=>S(s*x,y,z);
      pad(P(.299,.031,.166),.116,.405,.169,soot,-s*.048);
      pad(P(.309,.047,.102),.088,.328,.067,red);
      beam(P(.363,-.265,.251),P(.363,.196,.246),.037,metal,.034,9);
      beam(P(.363,.161,.246),P(.363,.198,.246),.043,bronze,.043,8);
      line([P(.36,-.21,.284),P(.381,.17,.259),P(.323,.237,.218),P(.25,.23,.205)],.013,brass,9);
      for(let l=0;l<3;l++)beam(P(.282,.115-l*.039,.064),P(.326,.115-l*.039,.064),.0066,metal,.0066,5);
      // Upper straps bend over the padded shoulders into a common latch.
      const path=[P(.17,-.152,.077),P(.177,-.137,-.055),P(.16,-.183,-.149),
        P(.144,-.314,-.181),P(.071,-.479,-.176),P(.038,-.511,-.17)];
      const strap=new THREE.CatmullRomCurve3(path);
      skin(3,11,(u,t)=>strap.getPoint(1-t).add(V((u-.5)*.075,0,-.006*sin(u*Math.PI))),0xb89561);
      for(const r of [-.032,.031])line(path.map(k=>k.clone().add(V(r,0,-.004))),.004,0x624939,10,4);
      pad(P(.149,-.277,-.187),.088,.066,.025,metal,-s*.12);
      pad(P(.149,-.277,-.202),.064,.034,.017,0x614332,-s*.12);
      pad(P(.149,-.28,-.213),.061,.009,.007,brass,-s*.12);
      orb(P(.26,-.238,.004),.111,.119,.121,red,'skin',10,6);
      beam(P(.285,-.221,.005),P(.345,-.19,0),.114,ash,.097,14);
      beam(P(.342,-.191,0),P(.363,-.18,0),.094,bronze,.084,14);
      beam(P(.36,-.18,0),P(.368,-.176,0),.073,metal,.07,12);
      beam(P(.367,-.175,0),P(.372,-.172,0),.056,red,.055,12);
      for(const k of [-1,1]){
        beam(P(.373,-.174,.031*k),P(.376,-.171,.031*k),.008,brass,.008,6);
      }
      // Forearms are separately posed. The aft starboard hand reaches a
      // higher instrument grip, the other three stay on the control columns.
      const raised=rear&&s===1;
      const shoulder=P(.255,-.232,-.024),elbow=P(.344,raised?-.391:-.446,-.125);
      const wrist=P(raised?.367:.27,raised?-.234:-.364,-.384);
      const hand=P(raised?.371:.238,raised?-.187:-.307,-.443);
      beam(shoulder,elbow,.092,red,.082,9);
      orb(elbow,.089,.089,.09,ash,'skin',8,5);
      beam(elbow,wrist,.086,0x522d2a,.063,9);
      for(const k of [.10,.23,.38,.7,.82,.93]){
        const at=t=>elbow.clone().lerp(wrist,t);
        beam(at(k),at(k+.066),.091-.024*k,k<.6?ash:k<.8?steel:bronze,.093-.024*k,8);
      }
      beam(wrist,hand,.062,ash,.051,8);
      const G=(x,y,z)=>hand.clone().add(V(x*s,y,z));
      beam(P(raised?.366:.224,-.485,-.442),G(0,.085,-.016),.024,soot,.032,8);
      beam(G(0,.077,-.016),G(0,.093,-.016),.023,bronze,.018,6);
      orb(G(0,.097,-.016),.012,.006,.012,vein,'red',6,3);
      pad(G(.027,.001,.004),.075,.122,.087,ash,0,.18);
      for(let j=0;j<4;j++){
        const h=.043-.028*j;
        beam(G(.052,h,.017),G(.047,h,-.046),.015,metal,.013,6);
        beam(G(.048,h,-.043),G(-.01,h,-.056),.014,0x54433f,.011,6);
        beam(G(-.01,h,-.056),G(-.039,h,-.033),.012,ash,.01,5);
      }
      beam(G(.018,.014,.038),G(-.032,.05,.01),.018,metal,.016,6);
      // Angled side trays carry spaced switch groups and guarded cables.
      pad(P(.472,-.44,-.135),.228,.226,.972,soot);
      pad(P(.479,-.364,-.153),.158,.156,.703,ash);
      beam(P(.57,-.338,.253),P(.57,-.338,-.469),.033,metal,.028,10);
      for(const z of [.163,-.07,-.301]){
        beam(P(.57,-.338,z),P(.57,-.338,z-.033),.038,bronze,.038,8);
      }
      pad(P(.479,-.281,-.155),.128,.024,.633,metal);
      for(let j=0;j<6;j++){
        const z=-.412+j*.083;
        beam(P(.473,-.278,z),P(.473,-.253,z+.009),.027,soot,.02,7);
        beam(P(.473,-.252,z+.009),P(.473,-.243,z+.013),.015,j===1||j===4?vein:steel,.012,6,j===1||j===4?'red':'skin');
      }
      line([P(.524,-.291,-.398),P(.528,-.232,-.357),P(.528,-.229,-.112),P(.524,-.287,-.051)],.008,bronze,7);
    }
    beam(S(0,-.49,-.157),S(0,-.49,-.207),.065,metal,.056,10);
    beam(S(0,-.49,-.204),S(0,-.49,-.214),.04,red,.04,8);
    // Bevelled glare shield on the camera-facing side, recessed instruments
    // toward the pilot and a braided bus disappearing under the upper lip.
    pad(S(0,-.402,-.623),.882,.365,.199,soot);
    pad(S(0,-.357,-.641),.859,.312,.173,ash);
    pad(S(0,-.194,-.624),.884,.054,.249,soot);
    pad(S(0,-.184,-.624),.836,.049,.205,metal);
    for(let j=0;j<3;j++){
      const x=(j-1)*.253;
      pad(S(x,-.315,-.555),.216,.167,.044,metal);
      pad(S(x,-.315,-.531),.197,.142,.013,0x231c23,0,0,'lacquer');
      for(let k=-1;k<=1;k++)orb(S(x+k*.047,-.268,-.523),.008,.008,.006,k?vein:0xfb9649,'red',6,3);
      pad(S(x,-.16,-.63),.192,.02,.119,ash);
      for(let k=-2;k<=2;k++)beam(S(x+k*.028,-.146,-.666),S(x+k*.028,-.146,-.588),.006,soot,.006,5);
    }
    for(const s of sides){
      line([S(.114*s,-.208,-.707),S(.147*s,-.24,-.773),S(.356*s,-.28,-.758),
        S(.381*s,-.439,-.71)],.018,bronze,9);
      for(let j=0;j<3;j++){
        beam(S(s*(.163+.074*j),-.25-j*.01,-.772),S(s*(.189+.074*j),-.253-j*.01,-.772),.022,ash,.022,7);
      }
      beam(S(s*.417,-.204,-.638),S(s*.466,-.43,-.56),.029,metal,.043,8);
      beam(S(s*.434,-.261,-.617),S(s*.451,-.317,-.598),.038,bronze,.041,8);
      pad(S(s*.413,-.217,-.711),.087,.068,.074,ash);
      beam(S(s*.41,-.217,-.751),S(s*.41,-.217,-.757),.014,steel,.012,6);
      for(let k=0;k<4;k++){
        const xx=s*(.14+.054*k);
        beam(S(xx,-.163,-.555),S(xx,-.149,-.555),.012,ash,.012,6);
        beam(S(xx,-.148,-.555),S(xx,-.144,-.555),.0086,k===2?vein:brass,.0086,6,k===2?'red':'skin');
      }
    }
    pad(S(0,-.35,-.734),.238,.183,.044,soot);
    for(let k=0;k<(rear?7:5);k++){
      const x=(k-(rear?3:2))*.027;
      beam(S(x,-.292,-.759),S(x,-.402,-.759),.007,metal,.007,5);
    }
    for(const s of sides){
      beam(S(.104*s,-.278,-.754),S(.104*s,-.278,-.761),.01,bronze,.01,6);
      beam(S(.104*s,-.424,-.754),S(.104*s,-.424,-.761),.01,bronze,.01,6);
    }
  }
}

