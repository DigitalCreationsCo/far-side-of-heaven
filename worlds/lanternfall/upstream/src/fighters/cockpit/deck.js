import * as THREE from 'three';
import { P, pi, TAU, span, sides } from './parts.js';

const up=P(0,1,0), aft=P(0,0,1);
function displays({block,group,ring,pipe,disk,link}) {
  // Angled main instrument board, actual phosphor tracks, no glyphs or text.
  block('graphite',P(0,1.17,-4.556),.97,.26,.43,.081,[.03,0,0],2);
  block('seal',P(0,1.342,-4.61),.854,.128,.398,.053,[-.05,0,0],2);
  block('gunmetal',P(0,1.387,-4.61),.765,.06,.282,.027,[-.05,0,0]);
  for(let i=-4;i<=4;i++) {
    link('seal',P(i*.057,1.427,-4.692),P(i*.057,1.419,-4.531),.010,7);
  }
  group(P(0,1.261,-4.343),[-.614,0,0],()=>{
    block('graphite',P(0,0,0),.995,.364,.101,.039);
    block('seal',P(0,.167,.051),.966,.051,.107,.021);
    for(let j=-1;j<=1;j++) group(P(j*.305,0,.055),[0,-j*.165,0],()=>{
      block('gunmetal',P(0,0,0),.306,.296,.043,.016);
      block('black',P(0,0,.018),.281,.259,.029,.012);
      block('screen',P(0,0,.035),.241,.217,.009,.004);
      for(const s of sides) {
        for(const y of [-.115,.116]){
          disk('steel',P(s*.126,y,.036),aft,.0062,.004,7);
          disk('seal',P(s*.126,y,.039),aft,.0029,.002,6);
        }
      }
      if(j===0){
        for(const r of [.032,.071,.094]) ring(r<.087?'cyan':'blue',P(0,0,.041),aft,r,.002,34,4);
        const dial=(a,r)=>P(r*Math.cos(a),r*Math.sin(a),.042);
        for(let i=0;i<30;i++)
          link(i%4?'blue':'amber',dial(i*TAU/30,.081),dial(i*TAU/30,.091),.0017,4);
        for(const s of sides) {
          link('cyan',P(s*.041,0,.042),P(s*.117,0,.042),.002,5);
          link('blue',P(0,s*.033,.042),P(0,s*.104,.042),.002,5);
        }
        for(let i=0;i<5;i++) {
          const a=2.57+i*1.54;
          const p=dial(a,.046+.007*(i%4));
          disk(i===2?'red':'amber',p,aft,.004,.002,7);
        }
        link('amber',P(0,0,.045),P(.044,.058,.045),.003,4);
      } else if(j>0) {
        // The inboard navigation scope tracks the trajectory in a fine ladder.
        for(let i=-3;i<=3;i++) {
          link('blue',P(-.107,i*.027,.041),P(.108,i*.027,.041),.0013,4);
          link('blue',P(i*.031,-.095,.041),P(i*.031,.095,.041),.0012,4);
        }
        const curve=q=>P(-.099+.196*q,-.076+.129*q+.044*Math.sin(7*q),.045);
        pipe('cyan',span(12,curve),.0037,18,5);
        for (let i=0;i<5;i++) {
          const p=curve(.1+i*.206);
          ring(i===1?'amber':'cyan',p,aft,.009,.0017,9,4);
        }
      } else {
        for(let i=-4;i<=4;i++){
          const y=i*.021;
          link('blue',P(-.102,y,.041),P(.105,y,.041),.002,4);
          link(i===2?'amber':'cyan',P(-.102,y,.042),P(.073*Math.sin(i*7.38+j),y,.042),.004,4);
          disk(i===-2?'red':'blue',P(.095,y,.045),aft,.005,.003,6);
        }
      }
      for(const s of sides) {
        for(let i=-2;i<=2;i++) block(i===2?'amber':'gunmetal',P(s*.132,i*.042,.041),.013,.024,.015,.005);
        disk('steel',P(s*.109,-.123,.04),aft,.014,.024,9);
        disk('seal',P(s*.109,-.123,.054),aft,.009,.005,8);
      }
    });
  });
  for(const s of sides) {
    // Two guarded hand controls, with manual release levers and cable returns.
    block('graphite',P(s*.313,1.089,-4.031),.183,.098,.233,.042);
    for(let j=0;j<4;j++) disk('seal',P(s*.316,1.126+j*.016,-4.001),up,.079-j*.009,.015,10,.071-j*.009);
    block('seal',P(s*.548,1.08,-3.92),.219,.13,1.258,.054);
    group(P(s*.552,1.15,-3.88),[0,0,s*.31],()=>{
      for(let k=-1;k<=1;k++){
        const z=.363*k;
        block('graphite',P(0,0,z),.215,.070,.353,.025);
        block('gunmetal',P(0,.033,z),.182,.026,.322,.012);
        block('seal',P(0,.048,z),.131,.010,.279,.004);
        if(k===0) {
          for(let j=-1;j<=1;j++) {
            const q=z+.101*j;
            disk('steel',P(s*.023,.061,q),up,.039,.021,13);
            disk('black',P(s*.023,.08,q),up,.031,.029,10);
            link('cyan',P(s*.022,.096,q),P(s*.008,.096,q+.022),.003,5);
            link(j===-1?'amber':'blue',P(-s*.056,.057,q-.032),P(-s*.056,.057,q+.032),.006,5);
          }
        } else {
          for(let i=-2;i<=2;i++){
            const q=z+i*.053;
            disk('steel',P(0,.057,q),up,.015,.006,8);
            link('gunmetal',P(0,.059,q),P(i%2?.015:-.017,.089,q),.007,7);
            for(const j of sides) {
              disk((i+j+s+k)%3?'blue':'amber',P(j*.044,.056,q),up,.010,.006,8);
            }
          }
          for(const j of sides)
            pipe(k===1?'orange':'steel',[P(j*.069,.044,z-.125),P(j*.069,.087,z-.099),
              P(j*.069,.087,z+.099),P(j*.069,.044,z+.125)],.006,10,5);
        }
      }
    });
    pipe('copper',[P(s*.53,1.129,-4.493),P(s*.576,1.198,-4.552),
      P(s*.478,1.239,-4.604),P(s*.407,1.226,-4.662)],.018);
    block('amber',P(s*.469,1.365,-4.391),.045,.012,.051,.006,[-.321,0,0]);
  }
}

function seat({block,link,oval,pipe,disk,ring}) {
  // Locate retainers on each bent feed, with their axes following the tangent.
  function sheathed(wire,clamp,points,r,spacing) {
    const path=new THREE.CatmullRomCurve3(points);
    pipe(wire,points,r,22,8);
    for(const t of spacing) {
      disk(clamp,path.getPointAt(t),path.getTangentAt(t),r*1.22,.012,10);
    }
  }
  block('graphite',P(0,1.41,-3.282),.689,.861,.223,.078,[.157,0,0],2);
  block('leather',P(0,1.42,-3.362),.557,.691,.168,.073,[.157,0,0],2);
  block('seal',P(0,1.755,-3.271),.507,.443,.187,.079,[.09,0,0],2);
  block('leather',P(0,1.777,-3.348),.374,.321,.117,.058,[.08,0,0],2);
  block('graphite',P(0,1.928,-3.236),.541,.144,.19,.054);
  block('gunmetal',P(0,1.973,-3.245),.391,.067,.171,.032);
  block('seal',P(0,1.95,-3.335),.266,.062,.049,.021);
  for(let i=-2;i<=2;i++) {
    block(i===2?'amber':'blue',P(i*.041,1.95,-3.362),.026,.012,.009,.004);
  }
  for(const s of sides) {
    // Cockpit sill pads and head restraint rails.
    const axis=P(s,0,0);
    block('leather',P(s*.295,1.343,-3.382),.174,.539,.222,.078,[.168,0,-s*.04],2);
    block('graphite',P(s*.258,1.767,-3.333),.111,.368,.236,.048,[.105,0,s*.065],2);
    block('cobalt',P(s*.309,1.763,-3.339),.044,.285,.191,.021,[.125,0,s*.065]);
    block('padding',P(s*.314,1.788,-3.309),.042,.302,.201,.018,[.08,0,s*.035]);
    block('gunmetal',P(s*.333,1.789,-3.313),.018,.279,.182,.008,[.08,0,s*.035]);
    block('graphite',P(s*.348,1.789,-3.313),.015,.25,.152,.007,[.08,0,s*.035]);
    for(const h of [-1,1]) {
      for (let j=0;j<4;j++) {
        const y=1.792+h*(.069+j*.014);
        link('seal',P(s*.359,y,-3.375),P(s*.359,y-.007,-3.261),.005,6);
      }
      for (const z of [-3.39,-3.226]) {
        disk('steel',P(s*.348,1.782+.12*h,z),axis,.009,.013,7);
        disk('seal',P(s*.354,1.782+.12*h,z),axis,.005,.004,6);
      }
    }
    block('glove',P(s*.267,1.753,-3.432),.069,.287,.067,.033,[.125,0,s*.054],2);
    pipe('piping',[P(s*.273,1.632,-3.473),P(s*.273,1.737,-3.464),P(s*.257,1.856,-3.443)],.003,12,5);
    sheathed('copper','brass',[P(s*.356,1.785,-3.268),P(s*.381,1.763,-3.192),
      P(s*.394,1.545,-3.172),P(s*.352,1.516,-3.279)],.011,[.22,.39,.53,.7]);
    sheathed('seal','graphite',[P(s*.358,1.779,-3.274),P(s*.367,1.741,-3.189),
      P(s*.376,1.568,-3.179),P(s*.352,1.479,-3.246)],.014,[.26,.48,.73]);
    disk('steel',P(s*.357,1.792,-3.346),axis,.051,.02,16);
    disk('graphite',P(s*.368,1.792,-3.346),axis,.034,.01,12);
    disk('brass',P(s*.376,1.792,-3.346),axis,.018,.009,6);
    link('gunmetal',P(s*.333,1.075,-3.204),P(s*.321,1.701,-3.106),.038,12);
    link('steel',P(s*.321,1.67,-3.111),P(s*.243,1.934,-3.165),.024,10);
    pipe('rescue',[P(s*.202,1.927,-3.245),P(s*.187,1.997,-3.241),
      P(s*.129,2.037,-3.241),P(s*.071,1.994,-3.244),P(s*.063,1.959,-3.244)],.015);
    for(let i=0;i<5;i++) {
      const a=(i+.5)*pi/5;
      const p=P(s*(.129+.061*Math.cos(a)),1.978+.06*Math.sin(a),-3.242);
      disk('padding',p,P(-s*Math.sin(a),Math.cos(a),0),.015,.016,9);
    }
    sheathed('seal','graphite',[P(s*.346,1.156,-3.023),P(s*.458,1.261,-3.228),
      P(s*.437,1.453,-3.284),P(s*.329,1.598,-3.291)],.026,[.37,.47,.57,.67,.77,.87]);
    // Thighs in the recessed footwell.
    oval('pressure',P(s*.143,1.108,-3.912),.119,.124,.332,[-.137,0,0]);
    oval('graphite',P(s*.145,1.155,-4.108),.113,.097,.119);
  }
}

function bulkheads({block,pipe,disk,ring,link}) {
  // Avionics behind the seat cushion with exposed plumbing, separators and
  // headrest pyrotechnic feedthroughs. Enclosed by the last canopy hoop.
  block('graphite',P(0,1.311,-2.882),.853,.469,.644,.089,[.091,0,0],2);
  block('seal',P(0,1.56,-2.897),.603,.176,.583,.069,[.141,0,0]);
  for(let i=-4;i<=4;i++) {
    block('gunmetal',P(i*.057,1.646,-2.924),.039,.054,.36,.017,[.156,0,0]);
  }
  for(const s of sides) {
    for(let i=0;i<3;i++) {
      const x=s*(.29+.049*i);
      pipe(i===1?'brass':'gunmetal',[P(s*.206,1.827,-3.188),P(x,1.759,-2.981),
        P(x,1.61,-2.716),P(x,1.277,-2.58)],.018,16);
      disk('seal',P(x,1.302,-2.594),up,.035,.046,10);
    }
    for(let i=0;i<2;i++) {
      const y=1.193+.163*i;
      disk('gunmetal',P(s*.448,y,-2.936),aft,.082,.512,14);
      for(const z of [-3.139,-2.746]) ring('brass',P(s*.448,y,z),aft,.082,.009,14);
      disk('graphite',P(s*.448,y,-2.68),aft,.081,.045,14,.053);
      disk('copper',P(s*.448,y,-2.645),aft,.043,.041,10,.026);
      pipe('seal',[P(s*.448,y,-2.63),P(s*.409,y,-2.542),
        P(s*.194,y,-2.541),P(s*.112,y,-2.612)],.018,12);
    }
    for(let i=0;i<4;i++) {
      const x=s*(.204+i*.052);
      link(i===0?'brass':'seal',P(x,1.09,-4.726),P(x*.75,1.111,-5.47),.021,8);
    }
    pipe('gunmetal',[P(s*.447,1.103,-4.736),P(s*.383,1.202,-4.969),
      P(s*.23,1.202,-5.338),P(s*.204,1.103,-5.486)],.029,16);
  }
  block('seal',P(0,1.097,-5.138),.398,.153,.865,.068);
  block('graphite',P(0,1.181,-5.132),.334,.078,.664,.036);
  for(let i=-4;i<=4;i++)
    block('gunmetal',P(0,1.222,-5.118+.056*i),.291,.023,.027,.009);
}

export function deck(api) {
  bulkheads(api);
  seat(api);
  displays(api);
}
