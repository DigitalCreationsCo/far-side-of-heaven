import * as THREE from 'three';
import {tau,half} from './tailor.js';

export function helmet(s,bay,trim,radio){
  // The helmet rotates inside the pressure bearing. Use one optical surface with
  // a stepped perimeter seal, avoiding intersecting spheres through the glass.
  const n=s.local([.087,1.476,-.081],[0,0,-.092]);
  for(const [dy,r,h,c] of [[-.017,.171,.049,'navy'],[.009,.166,.027,'ti'],[.024,.16,.008,'black'],
    [.036,.169,.016,trim],[.048,.16,.009,'silver'],[.066,.15,.03,'iron']])
    n.cyl([0,dy,0],r,h,c,[half,0,0]);
  for(let i=0;i<12;i++){
    const a=tau*i/12;
    n.box([.168*Math.sin(a),.004,-.168*Math.cos(a)],[.028,.031,.012],i%3?'steel':'silver',[0,-a,0]);
  }
  n.loft([[-.109,.172,.152],[-.086,.19,.174],[-.054,.187,.177],[-.041,.17,.166]],'mist',22,.8);
  n.cyl([0,-.035,0],.176,.012,'steel',[half,0,0]);
  for(let i=-4;i<=4;i++){
    const a=i*.162;
    n.box([.175*Math.sin(a),-.064,-.176*Math.cos(a)],[.018,.027,.014],i===-3?trim:'navy',[0,-a,0]);
  }
  const h=s.local([.104,1.665,-.105],radio?[-.07,-.53,.03]:[bay?-.25:-.055,bay?-.57:-.175,-.122]);
  // Smooth injection-moulded helmet with a flattened base and rear battery.
  h.loft([[-.167,.095,.106,0,.007,.45],[-.132,.144,.142,0,.009,.65],[-.07,.171,.167,0,.014,.87],
    [-.012,.18,.178,0,.01],[.045,.176,.174,0,.006],[.087,.166,.158],[.128,.139,.133],
    [.16,.098,.099],[.176,.063,.071],[.185,.026,.031],[.186,.001,.003]],'ivory',32);
  h.box([0,-.005,.166],[.19,.124,.063],'navy',[.104,0,0]);
  h.box([0,.015,.187],[.153,.079,.034],'mist');
  function bubble(u,v,expansion=0,depth=0) {
    const k=v*2-1;
    const limit=1.21+.05*k-.23*Math.pow(Math.abs(k),5)+expansion;
    const angle=(u*2-1)*limit;
    const y=k*(.112+expansion*.14)-.004+.016*angle*angle;
    const w=Math.sqrt(Math.max(.15,1-(y/.191)**2));
    const x=(.189+depth)*w*Math.sin(angle);
    const z=-(.217+depth)*w*Math.cos(angle)-.012;
    return [x,y,z];
  }
  h.skin('visor',33,17,(u,v)=>bubble(u,v),false);
  // The glass terminates against a continuous rubber pressure seal under a
  // chamfered bronze retaining lip. Each ring shares its edge with the next.
  for(const [c,a,b,d0,d1] of [['gold',0,.022,0,.005],['black',.022,.076,.005,.011],
    ['ti',.076,.121,.011,.007],['navy',.121,.145,.007,-.025]]){
    for(let edge=0;edge<4;edge++){
      h.skin(c,edge%2?17:33,1,(t,q)=>{
        const [u,v]=[[t,0],[1,t],[1-t,1],[0,1-t]][edge];
        return bubble(u,v,a+(b-a)*q,d0+(d1-d0)*q);
      },false);
    }
  }
  // Side pivots, split comms pods and a paired bank of work lights.
  for(const side of [-1,1]){
    const rot=[0,half,0];
    for(const [x,r,w,c] of [[.166,.069,.042,'black'],[.185,.061,.023,'silver'],[.194,.052,.018,trim],
      [.204,.035,.008,'slate'],[.209,.018,.004,'ti']])h.cyl([x*side,-.018,.02],r,w,c,rot);
    for(let i=0;i<5;i++) {
      const a=tau*i/5;
      h.cyl([side*.206,.045*Math.cos(a)-.018,.02+.045*Math.sin(a)],.004,.003,'iron',rot);
    }
    h.box([.165*side,.059,.018],[.05,.068,.108],'navy',[.07,0,side*.32]);
    h.box([.173*side,.066,.016],[.054,.058,.084],'ivory',[.07,0,side*.32]);
    h.box([.171*side,.065,-.036],[.038,.031,.031],'steel');
    h.cyl([.173*side,.065,-.055],.014,.009,'black');
    h.cyl([.173*side,.065,-.061],.009,.005,side===1?'lamp':'ice',null,.68);
    h.box([.158*side,-.085,.019],[.033,.054,.086],'cobalt',[0,.05,-side*.53]);
    h.tube([[.136*side,.107,-.042],[.096*side,.135,-.092],[.072*side,.168,-.05],
      [.063*side,.178,.02],[.054*side,.139,.108]],.0035,'steel',9,5);
    h.box([.148*side,-.095,-.048],[.033,.031,.096],'mist',[.34,.16*side,-.34*side]);
  }
  h.tube([[-.207,-.025,.032],[-.215,-.069,.028],[-.213,-.127,.041],[-.184,-.182,.095],[-.171,-.248,.118]],.011,'iron',12);
  h.box([0,.137,-.104],[.089,.026,.041],'cobalt',[-.57,0,0]);
  h.box([0,.143,-.119],[.055,.021,.027],'navy',[-.57,0,0]);
  for(const t of [-1,1])h.cyl([t*.014,.141,-.132],.006,.005,t>0?'glass':'blue',[-.57,0,0],.45);
  return h;
}
