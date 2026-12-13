import * as THREE from 'three';
import { P, pi, span, mix, sides } from './parts.js';

const forward=P(0,0,-1), up=P(0,1,0);
const pilotHead=P(0,1.759,-3.598);
const pose=[-.048,-.217,.055]; // head cocked up and starboard
const facing = new THREE.Quaternion().setFromEuler(new THREE.Euler(...pose));

function helmet({group,block,oval,link,pipe,disk,ring,grid}) {
  group(pilotHead,pose,()=>{
    oval('padding',P(0,-.013,.009),.177,.198,.188,null,24,17);
    oval('graphite',P(0,.007,.02),.177,.189,.176,null,26,16);
    // Wrap-around faceplate aperture. Under-cut chin and a raised brow crest.
    const face=(a,v,k=0)=>P(
      (.189+k)*Math.sin(a)*Math.cos(v*.85),
      (.197+k)*Math.sin(v)+.016,
      -(.197+k)*Math.cos(a)*Math.cos(v)-.049
    );
    const margin=(a,top)=>top ? .477+.088*Math.cos(1.65*a) :
      -.473+.111*Math.pow(Math.cos(1.3*a),4)+.025*Math.sin(a*2)**2;
    const shield=(u,v,k=0,extension=0)=>{
      const a=(u*2-1)*(1.147+extension);
      return face(a,mix(margin(a,false)-extension,margin(a,true)+extension,v),k);
    };
    grid('seal',32,15,(u,v)=>shield(u,v,-.003,.127),true);
    grid('visor',44,20,(u,v)=>shield(u,v,.003),true);
    for (const e of [0,1]) {
      pipe('graphite',span(32,t=>shield(t,e,.002,.044)),.011,32,7);
      pipe('brass',span(32,t=>shield(t,e,.006,.01)),.003,32,5);
      pipe('seal',span(16,t=>shield(e,t,.003,.023)),.008,16,6);
    }
    // Continuous one-piece crown around the visor, ear yokes and neck roll.
    function cap(a,v,r=0) {
      const side=Math.max(0,Math.min(1,(Math.abs(a)-1.20)/.56));
      const back=Math.max(0,Math.min(1,(Math.abs(a)-1.72)/1.17));
      const base=mix(margin(a,true)+.061,-.31-.57*back,side*side*(3-2*side));
      const k=mix(base,pi*.5,v);
      const y=Math.sin(k), w=Math.cos(k);
      const sweeper=Math.max(0,Math.min(1,(k-.591)/.981));
      return P((.201+r)*Math.sin(a)*w*(1-.031*side),
        .016+(.207+r)*y,
        .025-(.212+r)*Math.cos(a)*w-(1-side)*.075*(1-sweeper*sweeper));
    }
    grid('pearl',64,17,(u,v)=>cap((2*u-1)*pi,v),true);
    // Access plate and countersunk pin line on the occipital shell.
    for(const s of sides) {
      grid('eggshell',9,5,(u,v)=>cap(s*(1.795+u*1.327),.517+v*.303,.003),s>0);
      pipe('gunmetal',span(15,t=>cap(s*(1.795+t*1.327),.517,.004)),.0024,16,5);
      pipe('steel',span(15,t=>cap(s*(1.795+t*1.327),.819,.004)),.0016,16,5);
      for(let i=0;i<6;i++){
        const p=cap(s*(1.97+i*.189),.592,.0045);
        disk('graphite',p,p.clone().normalize(),.0045,.004,6);
      }
    }
    pipe('gunmetal',span(48,t=>cap((2*t-1)*pi,0,.004)),.007,72,7);
    pipe('steel',span(28,t=>shield(t,1,.014,.068)),.003,38,6);
    for (const s of sides) {
      grid('cobalt',26,3,(u,v)=>cap(s*(.576+v*.107),u,.003),s<0);
      pipe('gunmetal',span(16,t=>cap(s*.777,t,.002)),.0022,20,6);
      pipe('seal',span(19,t=>cap(s*1.58,t,.002)),.003,20,5);
      pipe('gunmetal',span(15,t=>cap(s*2.12,.56*t,.002)),.004,15,6);
      for (let i=0;i<5;i++) {
        const angle=.85+.102*i;
        const p=cap(s*angle,.18,.002);
        const n=p.clone().normalize();
        disk('gunmetal',p,n,.006,.004,9);
        disk('steel',p.clone().addScaledVector(n,.002),n,.0035,.002,6);
      }
      const axis=P(s,0,0);
      const at=x=>P(s*x,-.005,.011);
      disk('padding',at(.153),axis,.103,.064,22);
      disk('graphite',at(.185),axis,.098,.027,24,.087);
      ring('seal',at(.185),axis,.092,.007,24,6);
      disk('pearl',at(.199),axis,.078,.017,20,.074);
      ring('steel',at(.208),axis,.068,.006,22);
      disk('cobalt',at(.208),axis,.059,.009,20);
      disk('seal',at(.214),axis,.039,.007,18);
      disk('gunmetal',at(.220),axis,.026,.008,10);
      disk('cyan',at(.225),axis,.011,.004,12);
      for (let i=0;i<6;i++) {
        const a=pi*i/3;
        const b=at(.214).add(P(0,Math.sin(a)*.049,Math.cos(a)*.049));
        disk('steel',b,axis,.005,.003,6);
      }
      pipe('pearl',[P(s*.092,-.155,-.135),P(s*.147,-.123,-.107),
        P(s*.165,-.077,-.07),P(s*.181,-.049,-.052)],.021,14,8);
      pipe('graphite',[P(s*.101,-.142,-.152),P(s*.151,-.11,-.112),
        P(s*.165,-.067,-.082),P(s*.18,-.047,-.073)],.007,12,6);
      block('gunmetal',P(.17*s,-.074,.09),.047,.102,.069,.015,[.41,0,0]);
      block('rescue',P(.192*s,-.072,.09),.011,.064,.046,.005,[.41,0,0]);
    }
    // Composite jaw guard keys into the helmet's side rails.
    oval('graphite',P(0,-.107,-.061),.168,.095,.129,null,22,14);
    for (const s of sides) {
      pipe('seal',[P(s*.176,-.074,-.061),P(s*.152,-.116,-.101),
        P(s*.111,-.151,-.141),P(s*.072,-.160,-.163)],.026,13,9);
      pipe('steel',[P(s*.178,-.087,-.075),P(s*.16,-.129,-.116),
        P(s*.107,-.16,-.155)],.005,14,6);
      block('gunmetal',P(s*.149,-.109,-.099),.058,.049,.073,.014,[.05,-.61*s,-.32*s]);
      disk('brass',P(s*.177,-.113,-.116),P(s,0,-.34),.012,.011,9);
    }
    // Respirator, resonator ribs, mic port and upper valve.
    oval('seal',P(0,-.112,-.142),.126,.086,.081,null,20,12);
    block('graphite',P(0,-.117,-.194),.167,.095,.08,.034,[-.27,0,0],2);
    block('gunmetal',P(0,-.115,-.226),.097,.067,.017,.008,[-.27,0,0]);
    for(let i=-2;i<=2;i++) {
      block('seal',P(0,-.114+i*.011,-.237-i*.003),.064-Math.abs(i)*.008,.005,.004,.002,[-.27,0,0]);
    }
    pipe('pearl',[P(-.11,-.10,-.176),P(-.063,-.075,-.207),P(0,-.058,-.226),
      P(.061,-.075,-.207),P(.11,-.10,-.176)],.012,24,7);
    disk('seal',P(-.083,-.129,-.191),forward,.027,.04,10);
    disk('amber',P(-.083,-.129,-.211),forward,.013,.004,10);
    disk('graphite',P(.082,-.128,-.191),forward,.039,.049,14);
    ring('brass',P(.082,-.128,-.218),forward,.032,.005,14);
  });
}

function torso({group,block,oval,pipe,disk,ring,link,grid}) {
  group(P(0,1.305,-3.591),[.147,0,0],()=>{
    oval('pressure',P(0,.01,.015),.281,.276,.175);
    block('pressure',P(0,-.048,.013),.478,.352,.304,.115,null,2);
    oval('padding',P(0,.185,.025),.213,.102,.153);
    oval('rescue',P(0,.178,-.006),.265,.082,.205);
    disk('graphite',P(0,.221,0),up,.18,.055,24);
    disk('steel',P(0,.245,0),up,.175,.018,24,.164);
    ring('seal',P(0,.258,0),up,.144,.019);
    ring('brass',P(0,.250,0),up,.172,.006);
    for(let i=0;i<3;i++) {
      pipe(i===1?'piping':'leather',span(18,t=>P(.265*Math.sin(pi*(t-.5)),.167+i*.012,
        -.006-.206*Math.cos(pi*(t-.5)))),.0037,22,5);
    }
    block('graphite',P(0,.036,-.160),.232,.196,.064,.024);
    block('gunmetal',P(0,.034,-.194),.182,.143,.025,.012);
    block('seal',P(0,.057,-.212),.156,.076,.014,.006);
    for(let i=-2;i<=2;i++) {
      block(i===1?'amber':'cyan',P(i*.026,.06,-.222),.017,.022,.008,.003);
    }
    for (const s of sides) {
      // Two-point pressure suit harness, textile edge welts and adjusters.
      const line=new THREE.CatmullRomCurve3([
        P(s*.183,.151,.117),P(s*.177,.239,-.032),P(s*.157,.216,-.138),
        P(s*.144,.109,-.190),P(s*.15,-.028,-.186),P(s*.119,-.146,-.175),P(s*.057,-.231,-.17)
      ]);
      const strap=(u,v)=>line.getPoint(u).add(P(v*.061,Math.max(.0,.2-u)*.008,0));
      grid('webbing',24,4,(u,v)=>strap(u,v-.5));
      for(const j of sides) pipe('leather',span(20,t=>strap(t,j*.47)),.0035,24,5);
      for(let j=0;j<11;j++) {
        const t=.30+.039*j;
        const a=strap(t,.29).add(P(0,0,-.003));
        const b=strap(t+.019,.29).add(P(0,0,-.003));
        link('piping',a,b,.0019,4);
      }
      block('gunmetal',P(s*.146,.063,-.177),.081,.081,.029,.008);
      block('steel',P(s*.146,.063,-.194),.074,.067,.012,.005);
      block('webbing',P(s*.146,.063,-.202),.053,.044,.009,.003);
      block('padding',P(s*.146,.063,-.21),.062,.010,.008,.003);
      // Roll collar and relief pull tabs.
      pipe('rescue',[P(s*.22,.138,.108),P(s*.237,.172,-.052),
        P(s*.219,.132,-.122),P(s*.21,.013,-.143)],.046,15,8);
      ring('brass',P(s*.213,.012,-.192),forward,.022,.005,12);
      block('padding',P(s*.213,-.039,-.169),.041,.072,.036,.014);
      block('orange',P(s*.213,-.036,-.192),.028,.043,.013,.006);
      disk('seal',P(s*.041,-.014,-.209),forward,.024,.014,12);
      disk('brass',P(s*.041,-.014,-.218),forward,.018,.009,10);
    }
    ring('steel',P(0,-.185,-.185),forward,.053,.009,18);
    disk('graphite',P(0,-.185,-.188),forward,.045,.014);
    block('orange',P(0,-.185,-.198),.058,.016,.014,.006);
  });

  disk('padding',P(0,1.566,-3.567),up,.134,.125,22,.157);
  for(let i=0;i<5;i++) {
    ring(i===4?'gunmetal':'seal',P(0,1.533+i*.015,-3.579),up,.144+i*.003,.009,22,6);
  }

  // Breathing feed follows the mask pivot and loops over the restraint.
  const start=P(.082,-.128,-.221).applyQuaternion(facing).add(pilotHead);
  const points=[start,start.clone().add(P(.012,-.032,-.061)),P(.204,1.517,-3.907),
    P(.232,1.375,-3.89),P(.188,1.271,-3.842),P(.073,1.255,-3.789)];
  const hose=new THREE.CatmullRomCurve3(points);
  pipe('seal',points,.026,36,9);
  for(let i=0;i<=38;i++) {
    const u=i/38;
    disk(i===0||i===37?'brass':'graphite',hose.getPointAt(u),hose.getTangentAt(u),.029,.006,9);
  }
}

function arm(api,s) {
  const {block,oval,link,ring,disk,pipe,group,grid}=api;
  const shoulder=P(s*.267,1.414,-3.589);
  const elbow=P(s*.342,1.16,-3.716);
  const wrist=P(s*.308,1.271,-4.013);
  const grip=P(s*.304,1.311,-4.099);
  const forearm=wrist.clone().sub(elbow).normalize();
  const upper=elbow.clone().sub(shoulder).normalize();
  // Bias-cut pressure sleeves. Folds become narrower on the inside of each elbow.
  function sleeve(a,b,r0,r1,f) {
    const axis=b.clone().sub(a).normalize();
    const right=axis.clone().cross(P(0,0,1)).normalize(), up=axis.clone().cross(right);
    const clothPoint=(u,v,dr=0)=>{
      const angle=v*pi*2;
      const w=Math.sin(31*u+1.5*Math.cos(3*angle+f)+.5*Math.cos(angle-.8+u*6));
      const q=Math.sin(61*u+2.7*Math.sin(angle*4.0-.7*u)+f);
      const wrinkle=Math.exp(-Math.pow((u-.464)/.177,2));
      const r=mix(r0,r1,u)+w*.006+q*.0025+dr+wrinkle*(.004+.0085*Math.sin(81*u+3*Math.cos(angle*2.1)));
      return a.clone().lerp(b,u).addScaledVector(right,r*Math.cos(angle)).addScaledVector(up,r*Math.sin(angle));
    };
    grid('pressure',48,22,(u,v)=>clothPoint(u,v),true);
    if(a===shoulder){
      for(let j=0;j<3;j++)pipe('pressure',span(24,t=>clothPoint(.458+.038*j+.037*Math.cos(6.283*t+.9*j),t,.001)),.0036,26,6);
    }
    for (const phase of [.235,.252]) {
      pipe(phase<.24?'padding':'piping',span(22,t=>clothPoint(t,phase,.0025)),.003,24,5);
    }
  }
  sleeve(shoulder,elbow,.109,.088,s);
  oval('pressure',shoulder,.116,.123,.118);
  const plate=shoulder.clone().add(P(.035*s,.018,0));
  block('pearl',plate,.197,.189,.239,.077,[.25,0,-s*.29],4);
  // Separate segmented guard over the compressed pressure sleeve.
  const capEdge=(t,j)=>P(s*(.304+.097*Math.sin(t)),1.389+.033*j-.023*Math.sin(t),-3.59-.116*Math.cos(t));
  for(const j of [0,1]){
    const arc=span(18,u=>capEdge(mix(-.8,2.48,u),j));
    pipe(j?'gunmetal':'padding',arc,j?.009:.011,22,7);
  }
  const patch=P(s,.12,-.06).normalize();
  const base=shoulder.clone().add(P(s*.131,.015,-.009));
  disk('seal',base,patch,.069,.025,20,.066);
  disk('cobalt',base.clone().addScaledVector(patch,.018),patch,.067,.018,20,.059);
  ring('steel',base.clone().addScaledVector(patch,.028),patch,.058,.003,20);
  disk('padding',base.clone().addScaledVector(patch,.029),patch,.042,.01,18);
  disk('gunmetal',base.clone().addScaledVector(patch,.035),patch,.032,.006,12);
  block('webbing',base.clone().addScaledVector(patch,.043),.014,.051,.026,.006,[.48,0,0]);
  for(let j=0;j<4;j++) {
    const t=j*pi/2;
    disk('steel',base.clone().addScaledVector(patch,.032).add(P(0,.05*Math.sin(t),.05*Math.cos(t))),
      patch,.005,.006,6);
  }
  for(let j=0;j<2;j++) {
    const pts=span(18,t=>{
      const a=mix(-1.13,1.3,t);
      return P(s*(.307+.101*Math.sin(a)),1.467+.011*j+.014*Math.cos(a),-3.589-.12*Math.cos(a));
    });
    pipe(j?'graphite':'gunmetal',pts,.004,20,5);
  }
  // Shoulder release valve is proud of the circular mounting plate.
  for(let j=0;j<5;j++) {
    const m=base.clone().addScaledVector(patch,.035);
    const a=1.23+j*.24;
    const p=m.add(P(0,.052*Math.cos(a),.052*Math.sin(a)));
    disk(j===0?'brass':'gunmetal',p,patch,.0045,.004,6);
  }
  ring('graphite',shoulder.clone().lerp(elbow,.36),upper,.10,.01,16);
  ring('rescue',shoulder.clone().lerp(elbow,.41),upper,.102,.009,16);
  oval('padding',elbow,.097,.094,.095);
  sleeve(elbow,wrist,.095,.071,-s);
  const mid=elbow.clone().lerp(wrist,.661);
  disk('glove',mid,forearm,.089,.120,18,.075);
  const wristPad=mid.clone().add(P(s*.068,.024,.009));
  block('graphite',wristPad,.044,.085,.113,.018,[.365,0,-.14*s]);
  block('gunmetal',wristPad.clone().add(P(s*.019,.003,0)),.022,.068,.09,.009,[.365,0,-.14*s]);
  for(let j=-1;j<=1;j++) {
    block(j===0?'rescue':'seal',wristPad.clone().add(P(s*.032,.003+j*.016,j*.006)),.009,.009,.061,.004,[.365,0,-.14*s]);
  }
  ring('leather',mid.clone().addScaledVector(forearm,-.025),forearm,.084,.005,16);
  ring('piping',mid.clone().addScaledVector(forearm,.023),forearm,.078,.004,16);
  ring('graphite',mid.clone().addScaledVector(forearm,-.054),forearm,.086,.009,16);
  ring('brass',mid.clone().addScaledVector(forearm,.058),forearm,.073,.006,16);
  ring('seal',wrist.clone().addScaledVector(forearm,-.017),forearm,.064,.013,16);
  oval('padding',wrist,.065,.068,.071);
  // Finger joints curl around a real grip, with the thumb on the hat switch.
  group(grip,[.221,0,s*.099],()=>{
    link('graphite',P(0,-.211,.057),P(0,.073,0),.026,10,.033);
    oval('seal',P(0,.07,0),.043,.035,.044);
    disk('red',P(0,.103,0),up,.02,.011,10);
    oval('glove',P(s*.039,0,.026),.038,.071,.053,null,16,12);
    block('nubuck',P(s*.07,.002,.034),.018,.089,.067,.009,[0,-.18*s,0]);
    // Each pressure digit overlaps the lever, with the more mobile index
    // separated from the three fingers supporting the weight of the grip.
    const curl=[
      [.0141,.041,.057,-.012,.049,.03,-.036,-.041],
      [.0152,.012,.062,-.017,.012,.023,-.045,-.049],
      [.0143,-.016,.059,-.011,-.012,.022,-.041,-.045],
      [.0121,-.043,.046,-.004,-.038,.02,-.031,-.031]
    ];
    for(const [i,[r,y,x,z,y2,dx,dz,tx]] of curl.entries()){
      const start=P(s*.043,y,.018);
      const root=P(s*x,y,z),knuckle=P(s*dx,y2,dz);
      const middle=P(s*(i===0?-.008:-.011),y2+.002,dz-.003);
      const tip=P(s*tx,y2+.006-.002*i,i===3?-.018:i===0?-.019:-.021);
      const point=P(s*(tx+.006),tip.y-.003,i===3?-.002:.005);
      pipe('glove',[start,root,knuckle,middle,tip],r,16,9);
      link('nubuck',middle,tip,r*.903,9,r*.84);
      link('nubuck',tip,point,r*.86,9,r*.79);
      oval('nubuck',point,r*.764,r*.774,r*.795,null,10,7);
      oval('glove',tip,r*.91,r*.9,r*1.134,[0,s*-.44,.12],10,7);
      oval('glove',knuckle,r*1.015,r*1.017,r*1.051,null,10,7);
      oval('piping',root.clone().add(P(s*r*.33,.001,-.002)),r*.89,r*.825,r*1.19,[.34,s*.48,0],10,6);
      const joint=knuckle.clone().lerp(root,.28);
      const axis=knuckle.clone().sub(root).normalize();
      ring('padding',joint,axis,r*.934,.0019,9,4);
      ring('nubuck',middle,middle.clone().sub(knuckle),r*.982,.0022,9,4);
      link('piping',root.clone().add(P(s*.011,.005,-.004)),knuckle.clone().add(P(s*.006,.005,-.01)),.00155,5);
      const hand=P(s*(.081-.002*i),y-.003,.024);
      const wristEnd=P(s*(.074-.001*i),y*.722-.006,.067-i*.004);
      pipe('glove',[hand.clone().add(P(-s*.01,-.003,-.017)),hand,wristEnd],r*.55,7,8);
    }
    const thumb=P(-s*.016,.108,.013);
    pipe('glove',[P(s*.041,.013,.055),P(0,.045,.061),P(-s*.029,.074,.047),thumb],.021,12,10);
    oval('glove',P(-s*.028,.078,.04),.022,.025,.023,[.52,s*.1,0],14,8);
    oval('nubuck',thumb,.022,.016,.023,[-.44,-s*.22,.21],12,8);
    ring('padding',P(-s*.024,.092,.03),P(s*.012,.045,-.024),.0205,.002,10,5);
    pipe('piping',[P(s*.067,.046,.032),P(s*.073,.022,.049),P(s*.074,-.018,.053),P(s*.061,-.04,.04)],.003,10,5);
  });
}

export function pilot(api) {
  torso(api);
  helmet(api);
  for(const s of sides) arm(api,s);
}
