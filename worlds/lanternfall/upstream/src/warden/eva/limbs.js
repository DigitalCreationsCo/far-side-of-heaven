import * as THREE from 'three';
import {half,lerp,plus,Q} from './tailor.js';

function boot(s,trim){
  // A rounded steel toe over a flared, treaded magnetic sole.
  s.loft([[.006,.09,.146,0,-.05,.26],[.027,.104,.17,0,-.053,.56],[.054,.107,.17,0,-.053],
    [.067,.1,.154,0,-.052]],'charcoal',16,.59);
  s.loft([[.047,.102,.165,0,-.05,.63],[.061,.104,.166,0,-.05],[.108,.101,.158,0,-.046],
    [.125,.093,.145,0,-.044],[.152,.091,.108,0,-.014],[.182,.087,.089,0,0,.81]],'mist',16,.61);
  s.loft([[.053,.096,.072,0,-.154,.64],[.076,.101,.074,0,-.154],[.114,.092,.065,0,-.154],
    [.129,.076,.053,0,-.148],[.138,.046,.035,0,-.135]],'ivory',16,.7);
  for(let i=0;i<8;i++){
    s.chip([0,.016,-.185+i*.039],[.197,.032,.025],'iron');
    if(i<5)s.chip([-.065+i*.032,.033,-.222],[.014,.024,.009],'slate');
  }
  s.box([0,.153,-.11],[.139,.108,.036],'navy',[-.47,0,0]);
  for(let i=0;i<3;i++)s.box([0,.129+.026*i,-.143+.014*i],[.102,.012,.018],i===1?trim:'ti',[-.5,0,0]);
  for(const d of [-1,1]){
    s.box([d*.085,.122,-.046],[.034,.059,.083],'steel');
    s.box([d*.091,.116,-.067],[.035,.033,.035],'navy');
    s.cyl([d*.111,.116,-.067],.011,.008,'ti',[0,half,0]);
    s.tube([[.094*d,.065,-.072],[.094*d,.073,-.159],[.066*d,.072,-.218],[0,.072,-.229]],.006,'iron',7,5);
  }
  s.cyl([0,.188,0],.092,.045,'charcoal',[half,0,0]);
  s.cyl([0,.216,0],.097,.021,trim,[half,0,0]);
}

export function legs(s,trim,radio){
  for(const d of [-1,1]){
    const foot=radio?[d*.236,0,-d*.106]:[d*.19,0,d*.079],ankle=plus(foot,[0,.162,0]);
    const hip=[d*.116+.012,.898,.022],knee=radio?[d*.165-.011,d>0?.463:.47,d>0?-.152:-.013]:[d*.146+.018,d>0?.477:.462,d>0?-.039:-.139];
    const op=d>0?1:0;
    s.bellows(hip,knee,.117,.093,'ivory',2.1*d,17,25,.089,[[.222,.338,.117],[.60,.75,.107],[.91,1,.086]]);
    s.bellows(knee,ankle,.095,.078,'mist',d*.7,16,24,.075,[[0,.11,.083],[.217,.398,.098],[.79,1,.079]]);
    const band=(a,b,t,w,r,c)=>s.band(lerp(a,b,t-w),lerp(a,b,t+w),r,c);
    band(hip,knee,.277,.038,.124,'navy');
    band(hip,knee,.662,.044,.117,'iron');
    band(hip,knee,.719,.012,.114,trim);
    band(knee,ankle,.29,.052,.106,'navy');
    band(knee,ankle,.354,.017,.104,'silver');
    // Flexible pocket on the outer thigh with hook strap, binding and zip.
    const pouch=s.local(plus(lerp(hip,knee,.469),[d*.071,.009,-.086]),[.131,-d*.51,-.059*d]);
    pouch.box([0,0,0],[.127,.177,.074],d<0?'mist':'slate');
    pouch.box([0,.056,-.043],[.128,.055,.022],'ivory');
    pouch.chip([.032,.005,-.049],[.025,.131,.011],'navy');
    pouch.chip([.032,-.006,-.058],[.035,.029,.01],'ti');
    for(let j=0;j<6;j++)pouch.chip([-.043+.007*j,.048,-.056],[.004,.027,.005],j===4?trim:'steel');
    // Stacked pressure shell, elastomer knee joint and separate stabilising pad.
    const joint=s.local(knee,[.06,-d*.106,.082*d]);
    joint.ball([0,0,0],[.226,.207,.219],'charcoal');
    joint.loft([[-.099,.062,.028,0,-.076,.44],[-.065,.097,.054,0,-.082],
      [.034,.101,.059,0,-.083],[.081,.082,.039,0,-.084],[.095,.045,.026,0,-.081]],'navy',14,.69);
    joint.loft([[-.072,.052,.018,0,-.126,.67],[-.041,.078,.023,0,-.136],
      [.033,.078,.027,0,-.135],[.063,.069,.022,0,-.128],[.069,.044,.013,0,-.127]],'ivory',12,.68);
    for(let i=0;i<3;i++)joint.chip([0,.012-i*.016,-.161],[.101-i*.009,.006,.009],i===op?'cobalt':'steel');
    for(const side of [-1,1])joint.cyl([.108*side,.004,0],.04,.016,'ti',[0,half,0]);
    const panel=s.local(plus(lerp(knee,ankle,.531),[0,0,-.077]),[-.29,-.119*d,-.108*d]);
    panel.box([0,0,0],[.096,.139,.047],'ivory');
    panel.chip([0,0,-.024],[.078,.114,.007],d>0?trim:'slate');
    panel.chip([0,-.034,-.032],[.078,.017,.008],'ivory');
    boot(s.local(foot,[0,radio?-.31*d+.118:-d*.213,0]),trim);
  }
}
function glove(s,press){
  // Hand along local X, thumb high. Pads articulate around the finger curls.
  s.ball([.045,0,0],[.136,.102,.084],'iron');
  s.box([.046,.006,-.032],[.093,.087,.034],'ivory',[0,.065,.053]);
  for(let j=0;j<4;j++){
    const y=.036-j*.024,x=.075-(j===3?.008:0);
    const dz=.028+j*.006;
    const extended=press&&j===0;
    const a=[x,y,-.011],b=[x+.033,y-.001,.006],c=[x+.051-(j===3?.009:0),y-.003,dz],tip=[x+(extended?.071:.044),y-.007,extended?.08:dz+.021];
    s.pipe(a,b,.014,'mist');
    s.pipe(b,c,.013,'steel');
    s.pipe(c,tip,.011,'charcoal');
    s.chip([.073,y,-.049],[.029,.017,.012],j===0?'ochre':'slate');
    if(!extended)s.ball(tip,[.024,.023,.022],'iron');
  }
  s.tube([[.023,.035,.001],[.051,.067,.016],[.086,.059,.037],[.093,.041,.051]],.017,'slate',8,6);
  s.chip([.039,.005,-.051],[.037,.057,.005],'navy');
  s.pipe([.022,.042,-.044],[.089,.042,-.044],.004,'steel');
  s.pipe([.022,-.029,-.044],[.089,-.029,-.044],.004,'steel');
  s.chip([.038,.017,-.055],[.024,.009,.007],'ice',null,.38);
}
export function arms(s,bay,trim,radioHead){
  for(const d of [-1,1]){
    const active=bay&&d>0,calling=radioHead&&d<0;
    // In helmet space the palm curls inward over the pressure-rated comms
    // button. The same frame determines the cuff and radio fingertip contact.
    const cuff=[-.328,-.07,-.026];
    const hand=calling?radioHead.local(cuff,Q([0,0,-.61]).multiply(new THREE.Quaternion(.5,.5,.5,.5))):null;
    const shoulder=d>0?[.282,1.339,-.017]:[-.159,1.374,-.081];
    const elbow=calling?[-.376,1.374,-.298]:radioHead?[.405,1.061,-.047]:active?[.483,1.113,-.207]:d>0?[.349,1.073,-.142]:[-.287,1.121,-.174];
    const wrist=calling?hand.P([0,0,0]).sub(s.P([0,0,0])).applyQuaternion(s.R().invert()).toArray():
      radioHead?[.418,.826,-.133]:active?[.656,1.124,-.224]:d>0?[.266,1.041,-.371]:[-.199,.987,-.343];
    const a=t=>lerp(shoulder,elbow,t),b=t=>lerp(elbow,wrist,t);
    s.bellows(shoulder,elbow,.092,.076,'ivory',d*1.43,16,24,.079,[[.31,.545,.096],[.685,.782,.085],[.79,1,.068]]);
    s.bellows(elbow,wrist,.075,.057,'mist',d*.84,15,23,.079,[[0,.22,.068],[.61,.836,.063],[.84,1,.055]]);
    s.ball(elbow,[.183,.178,.182],'charcoal');
    const pad=s.local(elbow,[-.1,-d*.28,.1*d]);
    for(const [a,r,h,c] of [[.072,.059,.026,'navy'],[.088,.046,.016,'ti'],[.098,.031,.01,'iron']])
      pad.cyl([d*a,0,.012],r,h,c,[0,half,0]);
    pad.cyl([d*.105,0,.012],.012,.004,trim,[0,half,0]);
    s.band(a(.35),a(.495),.104,'navy');
    s.band(a(.474),a(.517),.106,trim);
    s.band(a(.71),a(.757),.093,'charcoal');
    s.band(b(.23),b(.278),.086,'navy');
    s.band(b(.651),b(.959),.069,'ivory');
    s.band(b(.699),b(.82),.072,trim);
    s.band(b(.842),b(1.076),.063,'charcoal');
    s.band(b(.895),b(.961),.066,'silver');
    s.ball(wrist,[.119,.115,.111],'iron');
    const shell=s.local(shoulder,calling?[.03,.62,-.94]:[.03,-.25*d,d*(active?.69:.36)]);
    shell.loft([[-.109,.091,.084,0,0,.67],[-.066,.117,.111],[-.009,.124,.123],
      [.044,.107,.102],[.074,.081,.079],[.086,.036,.054],[.087,.005,.007]],'ivory',17,.84);
    shell.box([d*.028,-.012,-.114],[.112,.082,.028],'navy',[.054,-d*.219,0]);
    shell.chip([d*.029,.008,-.13],[.089,.025,.012],trim,[.054,-d*.219,0]);
    shell.chip([d*.029,-.018,-.132],[.089,.006,.01],'ivory',[.054,-d*.219,0]);
    for(const a of [-1,1])shell.chip([d*.031+.011*a,-.031,-.134],[.009,.006,.009],'ice',null,.51);
    glove(hand||s.local(wrist,radioHead?[.08,-.05,-1.39]:active?[.11,-.51,-.188]:d>0?[-.11,2.73,.24]:[.02,.34,-.73]),active);
  }
}
