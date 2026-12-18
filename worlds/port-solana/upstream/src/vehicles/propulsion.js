import {surface,paint,black,shadow,trim,steel,chrome,ivory,mix,TAU,PI} from './geometry.js';
import {marking} from './markings.js';

export const carbon=surface(0x263139,.368,.353,0,-11),titanium=surface(0x646971,.33,.82),heat=surface(0x91745e,.325,.75),
 ion=surface(0x68cce3,.23,.4,0,14),hot=surface(0xe2faff,.23,.2,0,15),signal=surface(0xffb369,.18,.45,0,16),
 running=surface(0xd9e5e5,.15,.56,0,17),tail=surface(0xb51a17,.19,.43,0,18),flash=surface(0xeef9ff,.13,.33,0,13),
 stencil=surface(0xfafaf8,.38,.25),glassDark=surface(0x162c37,.112,.48),nav=[surface(0x36ce89,.21,.37,0,12),surface(0xff331c,.21,.37,0,11)];
export const palette={skimmer:0xffb657,family_pod:0xe8e8d7,cruiser:0xb39572,air_taxi:0x222a2e,hauler:0xe7bd63,air_bus:0x137a79,
 medevac:0x07677a,interceptor:0xd2e9de,hover_pod:0x162a32,bike:0xb7c8c7,courier:0xe9ae38,observer:0x123936,heavy_lift:0xfbae31,maglev:0xbf522c};
export const accent=s=>surface(palette[s.type],.238,.47);
const sin=Math.sin,cos=Math.cos;
const rotorSkin=surface(0x465563,.294,.803),pitchEdge=surface(0x9babb7,.251,.83);
const motionDisc=surface(0x475665,.411,.53,0,-9);
const guard=surface(0x7c8689,.333,.77,0,-10),hotFilm=surface(0xffffff,.26,.85,0,-12);
const axial=(x,y,z,R)=>(r,h,t)=>[x+sin(t)*r*R,y+h*R,z+cos(t)*r*R];

// All revolving profiles are in radii. Outside the rounded inlet the cowl
// converges on a 9 mm trailing edge. The pressure side expands into a diffuser.
function duct(b,g,s,k,[z,X,R,y]){
  const x=k*X,point=axial(x,y,z,R),{high,mid}=b;
  const taxi=s.type==='air_taxi',enclosed=s.bus||s.rescue||s.type==='skimmer'||s.type==='interceptor'||s.type==='cruiser';
  const tandem=s.type==='medevac',large=s.type==='hauler',offset=tandem?.128:0;
  const n=high?(large?48:s.type==='family_pod'?96:64):mid?20:9;
  const fixed=s.tilt?30:0;
  const move=(obj,id)=>obj.move(id,x,y,z);
  move(b,fixed);
  const band=(r,h,a,d,mat)=>b.panel(n,1,mat,(u,v)=>point(mix(r,a,v),mix(h,d,v),TAU*u));
  if(!mid){
    if(!taxi&&!enclosed){band(.8,.172,1,.12,paint);band(1,.12,.907,-.243,carbon)}
    band(.915,.04,.01,.065,trim);b.move();return;
  }
  const inner=taxi?1:.813;
  if(!taxi){
    if(!enclosed){
      const skin=large?carbon:paint;
      // Bell-mouth with a common derivative where the nose meets the cowl.
      b.panel(n,high?9:3,skin,(u,v)=>{
        const t=PI*v;
        return point(.908+.092*cos(t),offset+.094+.128*sin(t),TAU*u);
      });
      b.panel(n,high?4:1,skin,(u,v)=>point(1-.061*v*v,offset+.094-(.278+2*offset)*v,TAU*u));
      band(.939,-.184-offset,.916,-.238-offset,titanium);
      band(.916,-.238-offset,.894,-.282-offset,trim);
      band(.894,-.282-offset,.885,-.282-offset,steel);
      if(high){
        for(let i=0;i<10;i++){
          const t=i*TAU/10;
          const lip=(u,v)=>point(.908+.0934*cos(PI*v),offset+.094+.1303*sin(PI*v),t+u);
          const cowl=(u,v)=>point(1.0024-.061*v*v,offset+.094-(.278+2*offset)*v,t+u);
          b.grid(1,9,trim,(u,v)=>lip(.004*u,v));b.grid(1,4,trim,(u,v)=>cowl(.004*u,v));
          for(const a of [.023,.606])b.rod(point(.923,.217+offset,t+a),point(.923,.222+offset,t+a),.0073*R,steel,6);
          if(tandem&&i%5!==0){
            b.grid(8,2,accent(s),(u,v)=>cowl(.018+.588*u,.453+.161*v));
            b.grid(8,1,accent(s),(u,v)=>cowl(.018+.588*u,.654+.031*v));
          }
          if(i%5===1||large){
            b.grid(6,5,accent(s),(u,v)=>lip(.065+.423*u,.124+.501*v));
            b.grid(2,5,accent(s),(u,v)=>lip(.519+.039*u,.124+.501*v));
          }
        }
        const a=PI*k/2;
        b.grid(6,2,stencil,(u,v)=>point(1.003-.061*(.1+v*.242)**2,offset+.094-(.278+2*offset)*(.1+v*.242),
          a+(u-.5)*.388),false,marking('service'));
        b.panel(n,1,carbon,(u,v)=>point(1.001-.061*(.778+.045*v)**2,offset+.094-(.278+2*offset)*(.778+.045*v),u*TAU));
      }
    }else{
      band(.878,.204+offset,.835,.17+offset,titanium);band(.835,.17+offset,.816,.094+offset,steel);
      band(.885,-.282-offset,.961,-.227-offset,carbon);
    }
    band(.816,.094+offset,.813,-.062-offset,black);
    band(.813,-.062-offset,.829,-.136-offset,titanium);
    band(.829,-.136-offset,.885,-.282-offset,carbon);
    if(high){
      band(.813,.078+offset,.812,.065+offset,steel);
      band(.819,-.090-offset,.817,-.086-offset,heat);
    }
    // Stationary cambered guide vanes straighten the rotating wake.
    const vanes=high?11:5;
    for(let i=0;i<vanes;i++){
      const t=TAU*i/vanes;
      b.grid(high?3:1,high?2:1,rotorSkin,(u,v)=>point(.111+.761*u,
        -.117-.116*v-.016*u-offset,t+.291*u+.112*v*v));
    }
  }
  const sign=(z>0?1:-1)*k;
  for(let h=0;h<=(tandem?1:0);h++){
    const rot=sign*(h?-1:1),Y=offset*(h?-1:1)+.015;
    move(b,(fixed?31:20)+(rot<0?1:0));
    const blades=taxi?5:high?16:12;
    const resolution=high?(large?5:7):2;
    for(let i=0;i<blades;i++){
      const t=TAU*i/blades;
      // Sweep varies with radius. The root section carries a much stronger
      // pitch than the tip. Both skins meet at the trailing edge.
      const blade=(u,v,side=1,off=0)=>{
        const c=.414-.176*u;
        const r=.142+(inner-.149)*u-.014*u*(1-u)*v;
        const turn=(taxi?.177:.37)*u*u-.077*sin(PI*u);
        const pitch=(taxi?.147:.125)-.064*u-.021*u*u;
        const chord=taxi?.46-.369*u:c;
        const thickness=(.015-.009*u)*Math.sqrt(v)*(1-v)*2.65;
        const height=Y+.022*u*u+(.5-v)*pitch+.026*sin(PI*v)+side*thickness+off;
        return point(r,height,t+rot*(turn+(v-.5)*chord));
      };
      b.grid(resolution,high?5:1,rotorSkin,(u,v)=>blade(u,v));
      if(high){
        b.grid(resolution,3,titanium,(u,v)=>blade(u,v,-1),true);
        b.grid(1,4,pitchEdge,(u,v)=>blade(1,v,u*2-1));
        b.grid(resolution,1,pitchEdge,(u,v)=>blade(u,v*.069,1,.0018));
        if(!enclosed)b.grid(1,3,taxi?ivory:heat,(u,v)=>blade(.943+.026*u,v,1,.0016));
      }
    }
    move(g,fixed);
    // The UV channel here is a signed radial coordinate, outside the atlas.
    g.grid(n,1,motionDisc,(u,v)=>point(mix(.144,inner,v),Y+.023,TAU*u),false,[-4,0,-3,1]);g.move();
  }
  move(b,fixed);
  if(high&&!taxi&&(!enclosed||s.bus||s.rescue)){
    // Tensioned aperture screen on a shallow ogee. Wire coverage is resolved
    // in the paint pass at close range and filtered away as the grille recedes.
    b.move(fixed,x,y,z);
    b.grid(n,4,guard,(u,v)=>point(.166+.651*v,offset+.148+.03*(1-v*v),TAU*u));
    band(.815,.141+offset,.806,.151+offset,titanium);
    for(let j=0;j<5;j++){
      const t=j*TAU/5+.23;
      b.grid(7,1,carbon,(u,v)=>point(.165+.65*u,.151+offset+.032*(1-u*u),t+.136*u+.012*v));
    }
  }
  band(.093,-.295-offset,.141,-.174-offset,titanium);
  band(.141,-.174-offset,.171,.052+offset,carbon);
  band(.171,.052+offset,.177,.072+offset,steel);
  b.panel(high?28:12,high?6:2,titanium,(u,v)=>point(.177*cos(v*PI*.5),.072+.174*sin(v*PI*.5)+offset,TAU*u));
  if(high){
    band(.168,.13+offset,.158,.152+offset,heat);
    band(.074,.231+offset,.048,.241+offset,carbon);
    for(let i=0;i<6;i++){
      const t=TAU*i/6;
      b.rod(point(.123,.191+offset,t),point(.129,.198+offset,t),.009*R,steel,6);
    }
  }
  if(!enclosed&&!taxi){
    const light=point(.996,.041,k*1.327);
    b.blob(...light,.033*R,.041*R,.109*R,black,10,5);
    b.blob(light[0]+.012*k*R,light[1]+.004,light[2],.03*R,.027*R,.081*R,nav[+(k>0)],10,5);
  }
  b.move();
}
function gear(b,s,k,z){
  const tall=s.type==='hauler'&&z<0;
  const size=Math.min(1.35,s.B),x=tall?k*1.376:k*s.B*.56,y=tall?3.519:s.floor;
  b.box(x,y+.048,z,.211*size,.141,.639*size,black,0,0,0,.032);
  b.move(22,x,y+.093,z);
  b.rod([x,y+.109,z+.146*size],[x*1.18,.096,z],size*.052,steel,8,.038*size);
  b.rod([x*1.18,.085,z],[x,y+.084,z-.275*size],size*.051,trim,9,.066*size);
  b.rod([x*1.17,.122,z],[x*1.104,y*.54,z-.109],size*.056,heat,9);
  b.box(x*1.18,.052,z,.236*size,.104,.481*size,rubberPad,0,0,0,.04);
  b.box(x*1.18,.093,z+.09*size,.194*size,.05,.291*size,titanium,0,0,0,.02);
  b.move();
}
const rubberPad=surface(0x191c20,.76,0);
function engine(b,s,p){
  const [x,y,z,R]=p,L=s.l*.141;
  const fair=(u,v)=>{
    const r=R*(1.232-.533*v*v);
    return [x*(1-.26*v)+r*sin(TAU*u),y+.094*v+r*cos(TAU*u),z+(.04+.668*v)*s.l];
  };
  b.panel(b.high?36:14,b.high?9:2,paint,fair);
  if(b.high){
    b.panel(36,1,carbon,(u,v)=>{const p=fair(u,.101+v*.007);p[1]+=.003*cos(TAU*u);p[0]+=.003*sin(TAU*u);return p});
    b.box(x,y+1.215*R,z+.096,.153,.034,.031,tail);
  }
  const a=(r,t,d)=>[x+r*R*sin(t),y+r*R*cos(t),z-d*L];
  const tube=(r,h,q,d,mat,n=b.high?32:12)=>b.grid(n,1,mat,(u,v)=>a(mix(r,q,v),TAU*u,mix(h,d,v)));
  tube(1.05,-.35,1.23,-.16,trim);
  tube(1.23,-.16,1.137,.124,titanium);
  if(b.high){
    tube(1.147,.119,1.069,.126,heat);
    tube(1.238,-.167,1.211,-.124,chrome);
  }
  // Spherical socket closes the opening at every vector angle.
  b.blob(x,y,z,R*1.098,R*1.098,R*.906,carbon,b.high?32:10,12);
  b.move(23,x,y,z);
  if(b.high){
    tube(1.064,-.017,1.078,.307,heat);
    tube(1.078,.307,.97,.851,black);
    for(let i=0;i<16;i++){
      const t=i*TAU/16;
      const petal=(u,v)=>a(1.124-.157*v,t+u*.361,.233+v*(.755-.042*Math.abs(2*u-1)));
      b.grid(3,9,hotFilm,petal,false,[-2,0,-2,1]);
      b.grid(2,1,titanium,(u,v)=>petal(u,.936+.055*v));
      b.rod(a(1.119,t+.18,.276),a(1.133,t+.18,.276),R*.035,chrome,6);
      b.grid(2,1,heat,(u,v)=>a(.966-.096*v,t+u*.373,.985-.021*v));
    }
    tube(.873,.964,.801,.812,carbon);
    tube(.801,.812,.698,.792,steel);
    tube(.698,.792,.638,.794,ion);
    tube(.638,.794,.24,.765,carbon);
    tube(.24,.765,.14,.817,hot);
    tube(.14,.817,0,.846,chrome);
  }else{
    tube(1,.074,.949,.951,titanium);tube(.949,.951,.34,.73,black);tube(.34,.73,0,.71,ion);
  }
  b.move();
}
function field(b,p){
  const [x,y,z,r]=p,n=b.high?36:14;
  b.rod([x,y,z],[x,y+.18,z],r,carbon,n,r*.83);
  for(const [R,Y,m] of [[.92,-.009,titanium],[.84,-.012,ion],[.74,-.017,black],[.46,-.019,steel],[.32,-.021,ion]])
    b.rod([x,y+Y,z],[x,y+.014,z],r*R,m,n);
}
export function propulsion(b,g,s){
  for(const item of s.fans)for(const k of [-1,1])duct(b,g,s,k,item);
  if(!b.mid)return;
  for(const p of s.engines)engine(b,s,p);
  if(!s.fans.length)for(const p of s.fx)field(b,p);
  if(!s.drone&&!s.groundPod&&!s.bike)for(const k of [-1,1])for(const f of [-.584,.493])gear(b,s,k,f*s.l);
}
