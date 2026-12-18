import {surface,black,rubber,PI} from './geometry.js';
import {carbon,glassDark} from './propulsion.js';

const hide=surface(0x7c3521,.553,.015,0,-15),bolster=surface(0x46281d,.552,.02,0,-15);
const thread=surface(0xf3bf82,.59,.019,0,-16),polymer=surface(0x202831,.592,.026);
const machined=surface(0xad9c82,.281,.773,0,-14),satin=surface(0x657075,.342,.702,0,-14);
const heel=surface(0x505c63,.422,.615,0,26);
const seamLight=surface(0xb4efe5,.28,.17,0,25),footwell=surface(0x22323a,.82,.01,0,24);
const scales=surface(0xffffff,.5,0,0,21),units=surface(0xffffff,.5,0,0,22),digits=surface(0xffffff,.5,0,0,23);
const sides=[-1,1],{sin,cos}=Math;
const curve=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const uv=[-2,0,-1,1];

// The projection layers are spaced in depth. Their artwork lives in the
// shared flight atlas. No per-aircraft texture or extra draw is needed.
function project(g,x){
  const optical=(w,y,h,z,material,offset=0,rect=uv)=>{
    g.grid(16,1,material,(u,v)=>{
      const a=(.5-u)*w+offset;
      return [x+a,y+(v-.5)*h,z+.019*v-.44*a*a];
    },false,rect);
  };
  optical(.389,1.068,.069,.953,scales);
  optical(.409,.985,.071,.862,units);
  optical(.086,.987,.046,.847,digits,.088);
  optical(.093,.987,.044,.847,digits,-.088,[-2,2,-1,3]);
}

function grip(b,x){
  const at=(a,z=.545)=>[x+a,.774,z];
  b.rod([x,.662,.792],at(0,.558),.049,carbon,16,.065);
  b.move(43,x,.774,.545);
  b.rod(at(0,.574),at(0,.53),.064,machined,24,.056);
  b.rod(at(0,.542),at(0,.536),.06,polymer,28);
  b.rod(at(0,.533),at(0,.53),.058,satin,28);
  b.rod(at(0,.528),at(0,.522),.052,rubber,24);
  b.rod(at(0,.52),at(0,.519),.037,glassDark,24);
  for(const k of sides){
    b.line([[x,.795,.517],[x+.018*k,.771,.517],[x+k*.011,.771,.517],[x,.757,.517]],.0016,seamLight);
    const path=(u,d=0)=>[x+k*(.16+.019*sin(PI*u)+.007*u+d),.697+.169*u,.53+.044*u-.012*cos(PI*u)];
    b.line(curve(10,u=>path(u)),.022,bolster,10);
    b.line(curve(10,u=>path(u,-.021)),.002,hide);
    b.grid(14,1,thread,(u,t)=>{
      const p=path(u,k<0?-.006:.006);p[0]+=.0019*t;p[2]-=.0218;return p;
    },false,[-1.25,0,-1,1]);
    for(const m of [0,1]){
      const p=path(m);
      b.rod(p,[p[0],p[1]+(m?.012:-.012),p[2]],.022,machined,16,.019);
      if(m){
        b.rod([p[0],p[1]+.012,p[2]],[p[0],p[1]+.014,p[2]],.016,rubber,14);
        b.rod([p[0],p[1]+.014,p[2]],[p[0],p[1]+.016,p[2]],.012,satin,14);
        b.box(p[0],p[1]+.017,p[2],.009,.001,.002,seamLight);
      }
    }
    b.line([[x+k*.032,.771,.555],[x+k*.097,.729,.537],[x+k*.127,.712,.528],path(.09)],.019,carbon,8);
    b.line([[x+k*.038,.765,.531],[x+k*.078,.744,.515],[x+k*.124,.718,.507],[x+k*.153,.711,.513]],.0029,machined);
    b.box(x+k*.114,.789,.608,.055,.131,.016,satin,.25,0,k*-.2,.007);
    b.box(x+k*.115,.787,.542,.089,.064,.04,polymer,.24,0,k*.126,.012);
    b.rod([x+k*.125,.795,.523],[x+k*.125,.798,.517],.017,machined,14);
    b.rod([x+k*.125,.798,.517],[x+k*.125,.799,.512],.012,black,14);
    b.box(x+k*.125,.801,.511,.012,.0018,.002,seamLight);
    for(let j=0;j<2;j++){
      b.box(x+k*.091,.776+.021*j,.521+.004*j,.018,.012,.011,rubber,.21);
      b.box(x+k*.091,.776+.021*j,.515+.004*j,.009,.0018,.002,seamLight);
    }
  }
  b.move();
}

export function flightDeck(b,g,s){
  const {seatX:X,seatY:Y,seatZ:Z,hip:H}=s;
  b.box(0,.323,.177,1.445,.068,1.354,footwell);
  b.box(0,H-.04,-.328,1.435,.784,.124,carbon);
  for(const k of sides){
    const x=X*k;
    b.box(x,Y+.216,Z-.232,.504,.66,.131,bolster,-.18,0,0,.062);
    b.box(x,Y-.054,Z,.491,.123,.49,hide,0,0,0,.048);
    b.box(x,Y+.586,Z-.271,.281,.213,.162,hide,-.14,0,0,.052);
    for(const sign of sides){
      b.box(x+sign*.214,Y+.223,Z-.161,.084,.548,.156,hide,-.214,0,0,.039);
      b.line([[x+sign*.173,.514,.143],[x+sign*.173,.757,.098],[x+sign*.173,1.003,.045]],.0027,machined);
    }
    for(let j=0;j<6;j++)b.box(x,Y+.032+.076*j,Z-.139-j*.015,.308,.069,.071,hide,-.21,0,0,.027);
    b.box(k*.701,H-.161,.277,.108,.269,.904,polymer,0,0,0,.041);
    b.box(k*.684,H-.069,.29,.092,.127,.841,bolster,0,0,0,.035);
    b.line([[k*.654,.666,.69],[k*.633,.668,.402],[k*.639,.658,-.093]],.0034,seamLight);
    b.box(k*.371,.489,.833,.61,.326,.173,footwell,.27,0,0,.022);
    b.box(k*.371,.629,.702,.394,.011,.009,seamLight);
    // Fixed toe braces against the sloped pressure bulkhead. The two
    // textured contact pads and heel rail sit below the indirect light.
    b.box(k*.379,.387,.644,.482,.036,.067,carbon,.053,0,0,.009);
    for(const i of sides){
      const X=k*.379+i*.106;
      b.box(X,.482,.69,.163,.232,.035,polymer,.36,0,0,.014);
      b.box(X,.481,.672,.147,.212,.011,heel,.36,0,0,.005);
      for(let j=-3;j<4;j++){
        b.box(X,.485+.025*j,.664+.0094*j,.112,.012,.007,rubber,.36);
      }
      for(const j of sides)for(const sign of sides){
        const x=X+j*.055,y=.485+sign*.09,z=.665+sign*.034;
        b.rod([x,y,z],[x,y+.0018,z-.005],.0036,satin,6);
      }
    }
  }
  b.box(0,.56,.316,.224,.254,1.059,polymer,.134,0,0,.045);
  b.box(0,.67,.332,.227,.08,.757,carbon,-.14,0,0,.025);
  b.box(0,.672,.118,.211,.138,.375,hide,-.107,0,0,.05);
  b.rod([0,.716,.421],[0,.751,.413],.052,machined,24,.047);
  b.rod([0,.752,.413],[0,.76,.412],.041,glassDark,24);
  for(let j=0;j<28;j++){
    const a=j*PI/14;
    b.box(.05*sin(a),.733+.006*cos(a),.417+.05*cos(a),.002,.021,.004,rubber,-.19,a);
  }
  for(let j=0;j<5;j++){
    const x=(j-2)*.037;
    b.box(x,.75,.56,.032,.044,.082,j===2?machined:polymer,-.22,0,0,.008);
    b.box(x,.77,.55,.015,.002,.004,seamLight,-.22);
  }
  // A rolled hide eyebrow sits over the continuous vent. The carbon
  // backing is recessed, and its contrasting welt follows the roll.
  const brow=(u,v,depth=0)=>{
    const x=1.353*(u-.5),p=x*x;
    const y=.862-.127*p+.023*cos(7.5*(x-X));
    const z=.788-.273*p;
    const a=(v-.589)*PI;
    return [x,y+(.065+depth)*sin(a),z-(.092+depth)*cos(a)];
  };
  b.box(0,.668,.881,1.327,.23,.351,polymer,0,0,0,.049);
  b.grid(54,13,hide,(u,v)=>brow(u,v));
  b.grid(54,5,carbon,(u,v)=>{
    const [x,y,z]=brow(u,0);
    return [x,y-.038-.112*v,z-.099+.016*v];
  });
  const dash=(u,v,h=0)=>{
    const [x,y,z]=brow(u,1);
    return [x*(1.-v*.57),y-v*.222-.041*v*v+h,z+1.23*v];
  };
  b.grid(54,9,polymer,(u,v)=>dash(u,v));
  // Stepped emitter slot and perforated top vents on the curved deck.
  for(const [a,d,y,m] of [[.674,.962,.002,carbon],[.684,.952,.004,satin],[.688,.948,.006,black],[.692,.944,.008,glassDark]]){
    b.grid(22,3,m,(u,v)=>dash(a+u*(d-a),.044+.045*v+(y-.002)*(1-2*v),y));
  }
  for(let j=0;j<3;j++)b.grid(18,1,seamLight,(u,v)=>dash(.705+.225*u,.064+j*.005+.00093*v,.009));
  for(let j=0;j<6;j++)for(const k of sides){
    const dir=k>0?.583:.108;
    b.grid(18,1,black,(u,v)=>dash(dir+.319*u,.193+j*.022+.01*v,.003));
    b.grid(18,1,satin,(u,v)=>dash(dir+.319*u,.198+j*.022+.003*v,.004));
  }
  for(const j of [.608,.644])b.grid(64,1,thread,(u,v)=>brow(u,j+v*.006,.001),false,[-4,0,-2,1]);
  for(let i=0;i<3;i++){
    b.line(curve(44,u=>{
      const [x,y,z]=brow(u,0);
      return [x,y-.012-.01*i,z-.115];
    }),i===0?.003:.002,i===2?seamLight:satin,6);
  }
  for(const k of sides){
    b.box(k*.535,.749,.924,.193,.094,.315,carbon,.18,0,0,.012);
    b.box(k*.69,.8,.719,.058,.115,.238,bolster,0,0,0,.024);
  }
  grip(b,X);
  project(g,X);
}
