import {label} from './atlas.js';
import {PI,mix,paint,trim,black,chrome,shadow,rubber,head,brake,red,amber,blueLED,redLED,steel,screen,ivory,surface} from './geometry.js';

const dark=surface(0x20272a,.18,.36),orange=surface(0xf5a216,.29,.24);
const steps=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));

export function options(b,s,shape){
  const {w,l,height:H,hip,cabin:[tail,back,top,cowl],van,bus,truck,suv,coupe,door,type}=s;
  const {side,pane,roof,x0,wide,deckPt}=shape;
  const police=type==='police',taxi=type==='taxi';
  const print=(name,x,y,z,width,height,k=1,mat=ivory)=>b.grid(1,1,mat,(u,v)=>[x+(u-.5)*width*k,y+(v-.5)*height,z],k<0,label(name));
  for(const k of [-1,1]){
    if(taxi||police){
      const pos=(z,v)=>side(k,z,hip-.516+v*.351,.013);
      for(const [from,to,move] of [[-.851,x0,false],[x0,door,true]]){
        b.move(move?(k>0?5:6):0,k*wide(door),0,door);
        b.grid(9,8,ivory,(u,v)=>pos(mix(from,to,u),v),k>0,[
          ...[from,to].flatMap(z=>{
            const rect=label(police?'police':'taxi');
            return [mix(rect[0],rect[2],k>0?(door-z)/(door+.851):(z+.851)/(door+.851)),z===from?rect[1]:rect[3]];
          })
        ]);
        b.move();
      }
    }
    if(bus){
      b.grid(24,6,ivory,(u,v)=>side(k,(k>0 ? .5-u:u-.5)*4.89,.653+.547*v,.03),false,label('transit'));
      b.grid(14,1,trim,(u,v)=>side(k,mix(-l+.24,l-.24,u),hip-.124+.103*v,.009),k>0);
      if(k<0)for(const z of [4.37,-1.63]){
        b.box(-w-.006,1.247,z,.064,2.164,1.204,black,0,0,0,.026);
        for(const j of [-1,1]){
          b.box(-w-.044,1.327,z+.293*j,.037,1.679,.477,dark,0,0,0,.018);
          b.box(-w-.069,1.24,z+.293*j,.009,.026,.456,steel);
        }
      }
    }
    if(van&&k<0){
      const {slider}=shape;
      b.line(steps(18,t=>side(k,mix(-l+.243,slider,t),1.069,.016)),.019,trim);
      b.line(steps(18,t=>side(k,mix(-l+.243,slider,t),1.079,.032)),.006,steel);
      b.move(17);
      b.box(k*(w+.034),1.014,x0-.137,.043,.059,.217,trim,0,0,0,.016);
      b.box(-w+.132,1.16,(slider+x0)/2,.043,1.658,x0-slider-.027,dark);
      for(const end of [slider+.003,x0-.003]){
        b.grid(2,26,trim,(u,v)=>{
          const y=mix(s.floor,hip,v),q=side(k,end,y);
          q[0]=mix(q[0],-w+.152,u);return q;
        });
      }
      for(const h of [.512,.583])b.line(steps(18,t=>side(k,mix(slider+.01,x0-.01,t),h,.012)),.02,trim);
      b.move();
    }
    if(van&&k>0){
      const panel=(u,v,lift=.012)=>{
        const q=pane(k,mix(.057,.711,u),.104+.753*v);
        q[0]+=k*lift;return q;
      };
      b.grid(14,9,paint,(u,v)=>panel(u,v),k>0);
      if(b.mid){
        for(const u of [0,1])b.line(steps(12,v=>panel(u,v,.017)),.008,trim);
        for(const v of [0,1])b.line(steps(20,u=>panel(u,v,.017)),.008,trim);
        b.grid(10,5,ivory,(u,v)=>panel(.125+.731*(k>0?1-u:u),.236+.54*v,.023),false,label('van'));
        for(const h of [.512,.583,1.09])b.line(steps(30,t=>side(k,mix(h>1?-l+.24:s.rear+.437,.66,t),h,.012)),h>1 ? .012:.024,h>1?steel:trim);
        b.box(k*(w+.037),1.02,.367,.044,.056,.238,trim,0,0,0,.016);
      }
    }
    if(!b.mid)continue;
    if(suv||van||truck){
      const z1=back+.11,z2=top-.106;
      b.move(15);
      for(const z of [z1,z2])b.box(k*w*.704,H-.011,z,.074,.119,.176,trim,0,0,0,.022);
      b.line(steps(18,u=>[k*w*.704,H+.04+.027*Math.sin(u*PI),mix(z1,z2,u)]),.025,steel,8);
      b.move();
    }
    if(truck||suv)b.box(k*(w+.03),.285,0,.125,.062,s.base-.967,steel,0,0,0,.027);
  }
  if(bus){
    b.box(0,H-.327,top-.071,2.21,.441,.188,black,0,0,0,.03);
    print('route',0,H-.326,top+.069,1.831,.321,1,screen);
    b.box(0,H-.677,-l+.071,2.003,.318,.142,trim,0,0,0,.043);
    print('route',0,H-.672,-l-.008,1.74,.289,-1,screen);
    b.box(0,1.817,-l+.042,2.103,.59,.096,trim,0,0,0,.045);
    for(let j=0;j<9;j++)b.box(0,1.582+j*.056,-l-.021,2.017,.031,.044,steel);
    for(const k of [-1,1]){
      for(const z of [-3.732,-1.822,.128,1.946]){
        b.line(steps(8,t=>side(k,z,.318+.899*t,.019)),.005,black,5);
        b.box(...side(k,z+.144,.917,.041),.028,.062,.158,trim);
      }
    }
    b.box(0,H+.053,-.517,1.874,.204,4.656,trim,0,0,0,.095);
    for(let i=0;i<13;i++)b.box(0,H+.159,i*.146-2.37,1.574,.013,.064,steel);
  }
  if(truck){
    // Open 1.8 m box. Painted upper returns wrap a recessed fluted liner.
    const from=-l+.075,to=tail-.035,d=to-from,z=(from+to)*.5;
    const bottom=hip-.521;
    b.box(0,bottom,z,1.772,.053,d,rubber);
    for(const k of [-1,1]){
      b.grid(6,24,paint,(u,v)=>deckPt(k*(.849+.151*u),mix(-l,tail,v)));
      b.grid(1,24,trim,(u,v)=>deckPt(k*(.849+.099*u),mix(-l,tail,v),.006));
      b.grid(1,24,rubber,(u,v)=>{
        const p=deckPt(k*.849,mix(-l,tail,v));return [p[0],mix(p[1]+.005,bottom,u),p[2]];
      });
      b.box(k*.774,bottom+.086,s.rear,.311,.307,1.022,trim,0,0,0,.118);
      b.box(k*.768,bottom+.243,s.rear,.24,.012,.793,rubber);
    }
    for(const end of [-l,tail]){
      b.grid(18,2,paint,(u,v)=>{const p=deckPt((2*u-1)*.873,end);p[2]+=(end===tail?-.083:.088)*v;return p});
      b.grid(18,2,rubber,(u,v)=>{const p=deckPt((2*u-1)*.873,end);p[2]+=end===tail?-.083:.088;p[1]=mix(p[1],bottom,v);return p});
    }
    if(b.high)for(let j=-8;j<=8;j++)b.box(j*.092,bottom+.03,z+.015,.037,.014,d-.286,trim);
  }
  if(van){
    const p=(u,v)=>{
      const a=deckPt(.954*u,tail),r=roof(u,back);
      return [mix(a[0],r[0],v)+.036*u*Math.sin(v*PI),mix(a[1],r[1],v)+.029*(1-u*u)*Math.sin(v*PI),
        mix(a[2],r[2],v)-.062*(1-u*u)*Math.sin(v*PI)-.019];
    };
    for(const k of [-1,1]){
      b.grid(10,9,dark,(u,v)=>p(k*(.055+.775*u),.105+.657*v),k>0);
      if(b.mid){
        b.line(steps(14,t=>p(.887*k,t)),.011,trim);
        b.line(steps(14,t=>p(.887*k*t,.896)),.011,trim);
        for(const v of [.142,.764])b.box(...p(.884*k,v),.106,.078,.047,steel,0,0,0,.012);
        b.line(steps(10,t=>p(.979*k,.046+.373*t)),.035,brake,7);
      }
    }
    b.line(steps(12,t=>p(0,t)),.012,black,5);
    b.box(...p(.151,.059),.226,.054,.028,trim);
  }
  if(b.mid&&coupe){
    for(const k of [-1,1]){
      if(type==='muscle'){
        // Paired recessed ram-air openings and contrasting longitudinal coach lines.
        for(const offset of [.226,.389]){
          b.grid(2,18,trim,(u,v)=>deckPt(k*(offset+.019*u),mix(cowl+.01,l-.033,v),.003));
        }
        b.grid(5,12,black,(u,v)=>deckPt(k*(.233+.143*u),mix(l*.652,l*.786,v),.007));
        for(let i=0;i<6;i++)b.grid(6,1,steel,(u,v)=>deckPt(k*(.244+.121*u),l*(.659+.021*i+.004*v),.009));
      }else{
        const exotic=type==='supercar';
        const intake=(u,v)=>{
          const z=mix(-.92+.15*v,-.482-.158*v,u);
          return side(k,z,.293+.39*v-.119*u,.021);
        };
        if(exotic){
          b.grid(9,6,black,intake,k>0);
          for(let j=0;j<4;j++)b.grid(5,1,trim,(u,v)=>{
            const p=intake(.098+.751*u,.163+j*.172+.042*v);p[0]+=.006*k;return p;
          },k>0);
          b.box(k*.584,hip+.105,-l+.151,.052,.138,.089,trim,-.316);
          for(let j=0;j<5;j++)b.grid(6,1,trim,(u,v)=>deckPt(k*(.476+.233*u),-l+.226+.071*j+.034*v,.011));
        }else{
          for(let j=0;j<3;j++)b.grid(1,3,trim,(u,v)=>side(k,door+.083+j*.068+.034*u-.07*v,.467+.211*v,.012));
        }
      }
    }
    if(type==='supercar')b.box(0,hip+.203,-l+.087,1.761,.043,.222,trim,-.054,0,0,.018);
  }
  if(!b.mid&&!taxi&&!police)return;
  if(police){
    for(const k of [-1,1]){
      b.box(k*.489,H-.014,0,.118,.082,.153,black);
      b.box(k*.337,H+.086,0,.626,.095,.261,k>0?blueLED:redLED,0,0,0,.034);
      for(let i=0;i<6;i++)b.box(k*(.072+i*.106),H+.087,0,.012,.102,.262,trim);
      for(const h of [.425,.719])b.box(k*.365,h,l+.036,.046,.052,.235,trim);
      b.box(k*.365,.567,l+.181,.069,.61,.091,trim,.034,0,0,.021);
      b.box(k*.345,.507,l+.238,.132,.056,.028,k<0?blueLED:redLED);
    }
    for(const y of [.425,.719])b.box(0,y,l+.133,.874,.048,.091,trim);
    b.box(0,H+.032,0,1.346,.024,.281,black,0,0,0,.01);
    b.box(0,H+.146,0,1.317,.022,.269,chrome,0,0,0,.01);
  }else if(taxi){
    b.box(0,H+.077,-.113,.598,.186,.229,orange,0,0,0,.047);
    b.box(0,H-.006,-.113,.679,.042,.264,black,0,0,0,.015);
    for(const k of [-1,1])print('cab',0,H+.078,-.113+k*.119,.474,.143,k,screen);
  }
  if(!bus&&!van){
    const z=back+.185;
    b.blob(0,H-.032,z,.044,.047,.109,paint,10,5);
    b.rod([0,H-.017,z],[0,H+.061,z-.069],.034,paint,8,.009);
    if(police||taxi)b.rod([.049,H-.042,z],[.049,H+.458,z-.069],.009,black,6,.003);
  }
}
