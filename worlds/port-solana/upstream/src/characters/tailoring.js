import {mix,smooth,tau,sides} from './rig.js';
import {silk,alloy,hide,rib} from './finishes.js';
const {sin,cos,exp,abs,PI}=Math;
const bell=x=>exp(-x*x);

// The high-detail pattern pieces share the actor's material and bone texture.
// Offset U by whole tiles to distinguish the yoke, sleeve and collar without
// adding attributes to the population or splitting off another draw.
export function stand(g,b,neck){
  const {mantle,trim,pants,synthetic,cut}=b;
  const pipe=g.rgb(trim).clone().lerp(g.rgb(mantle),.27);
  const outer=g.rgb(mantle).clone().lerp(g.rgb(pants),synthetic?.28:.19);
  const lining=g.rgb(pants).clone().multiplyScalar(.45);
  const r=neck+(synthetic?.019:.021),d=synthetic?.062:.066;
  const height=synthetic?1.525:cut===13?1.534:1.528;
  // In profile the stand is flared at its foot, doubled back over a
  // 5 mm cord, then turned inward so even a steep camera sees a lining.
  const section=[
    [1.483,r+.002,d-.003,lining,.44],[1.489,r+.004,d-.002,outer,.67],
    [1.493,r+.008,d+.005,lining,.51],[1.496,r+.008,d+.006,outer,.95],
    [1.499,r+.006,d+.005,outer,.89],[height-.013,r+.001,d,outer,1.11],
    [height-.008,r,d-.001,outer,.74],[height-.006,r+.001,d,pipe,.85],
    [height-.004,r+.001,d,pipe,1.13],[height-.002,r,d-.001,outer,1.16],
    [height,r-.002,d-.003,outer,.89],[height,r-.006,d-.006,lining,.72],
    [height-.003,r-.008,d-.008,lining,.84],[1.489,r-.007,d-.009,lining,.42]
  ];
  const sign=b.cut%2?-1:1;
  g.patch(36,section.length-1,(u,v,i,j)=>{
    const [y,w,h,c,shade]=section[j],t=(u-.5)*tau,front=cos(t),up=smooth(v,0,.63);
    const join=t+sign*.439,notch=bell(join/.168);
    const curve=up*(.003-.009*Math.max(front,0)**3-.003*front-.005*notch);
    const ease=.00145*sin(5*t+.6+v*2.2)*(1-up*.69)-.0015*notch;
    const shadow=1-.52*bell(join/.047);
    return [(w+ease)*sin(t),y+curve,(h+ease)*front-.002,c,
      'chest','neck',.08+.59*up,hide,shade*shadow,12+u,v];
  },true);
}

// A shaped raglan. The first rows follow the trapezius from the base of
// the neck to the acromion. The next rows wrap the shoulder cap. A separate
// under-sleeve can move under this edge without raising the whole chest.
export function yoke(g,b,neck,depth,chest){
  const {arm,synthetic,mantle,trim,pants,top,f,cut}=b;
  const cape=cut===13&&!synthetic,sign=cut%2?-1:1;
  const width=arm+(cape?.044:.036);
  const high=synthetic?.001:0;
  const rows=[
    [1.496,neck+.025,.063],[1.490,neck+.033,.066],
    [1.479,.088,.071],[1.466,arm*.606,.077],
    [1.455,arm*.734,.082],[1.447,arm*.853,.088],
    [1.441,arm*.946,.092],[1.433,arm+.008,.098],
    [1.419,arm+.023,.105],[1.4,width-.0075,depth+.003],
    [1.378,width-.001,depth+.012],[1.354,width,depth+.018]
  ];
  const n=cape?56:synthetic?48:40,m=22;
  // Each armscye spans eight by eight cells. Round the corners of its
  // parametric grid into an oval. The seam and sleeve will use the same
  // samples for positions, body weights and clavicle rotation.
  function cutout(i,j){
    return j>=6&&j<14&&Math.abs(Math.abs(i+.5-n/2)-n/4)<4;
  }
  const panel=g.rgb(mantle).clone().lerp(g.rgb(top),cape?.36:.35);
  const trimColor=g.rgb(trim).clone().lerp(g.rgb(mantle),.22);
  function pattern(u,v,edge=0){
    if(!cape){
      const sign=u<.5?-1:1,mid=.5+sign*.25;
      const x=(u-mid)*n/4,y=(v*m-10)/4;
      const falloff=1-smooth(Math.max(abs(x),abs(y)),1,1.89);
      const rx=Math.min(1,x*x),ry=Math.min(1,y*y);
      u-=(u-mid)*falloff*.287*ry;
      v-=(v-10/m)*falloff*.287*rx;
    }
    const t=(u-.5)*tau,s=sin(t),k=cos(t),side=s*s,front=Math.max(0,k);
    const a=abs(t),i=v*m,j=Math.min(rows.length-2,Math.floor(i)),w=Math.min(1,i-j);
    const [y0,x0,z0]=rows[j],[y1,x1,z1]=rows[j+1];
    const down=Math.max(0,(i-11)/11);
    const yHem=cape?1.233+.036*side+.028*s-.018*front:synthetic?1.244+.018*s:cut===5?1.228+.084*s:1.194+.072*s;
    const end=yHem-.018*sin(2*t+.22);
    const y=mix(mix(y0,y1,w),end,down)+high*side*sin(PI*v)
      -.0068*front**3*(1-smooth(v,0,.55))+.00145*side*bell((v-.27)/.071);
    const armSide=s<0?-1:1;
    const collarbone=.316-.105*abs(s)+.014*sin(a*8);
    const ridge=.0038*bell((v-collarbone)/.068)*front*smooth(a,.025,.314);
    const ease=sin(PI*v)*(.0013*sin(14*t+4.84*v)+.00134*sin(9*t-3.68*v));
    const dart=.69+.435*smooth(v,0,.59)-.098*down;
    const groove=.00182*bell((a-dart)/.065);
    const pin=bell((a-.97)/.422)*sin(v*PI);
    const drag=.0039*pin*(sin(45*v+6.84*a+armSide*.44)+.47*cos(72*v+sin(9*a)));
    const lift=ridge+ease-groove+edge+drag;
    const rx=mix(mix(x0,x1,w),cape?width+.004:chest+.02,smooth(down));
    const rz=mix(mix(z0,z1,w),depth+.024+.007*front,smooth(down));
    const pit=cape?0:.043*side*side*bell((v-.653)/.174);
    const x=(rx+lift-pit)*s;
    const shaping=f?.027*bell((y-1.302)/.069)*bell((abs(x)-.067)/.078)*front:0;
    const z=(rz+lift)*k+shaping+.002*front*bell((v-.266)/.114)*sin(2.3*a);
    const roll=smooth(a,.68,1.19)*(1-smooth(a,1.92,2.51));
    const follow=roll*smooth(v,.132,.475)*(cape?.87:.69)*(1-(cape?.15:.86)*smooth(v,.54,.94));
    const c=a>dart&&a<PI-dart?panel:mantle;
    const shade=(.58+.45*smooth(v,0,.127))*(1-.218*bell((a-dart)/.062))*(1+ease*30);
    const p=[x,y,z,c,'chest','arm'+armSide,follow,silk,shade,8+u,v];
    if(follow){p[13]='clavicle'+armSide;p[14]=.78-.6*smooth(v,.25,.663);}
    return p;
  }
  g.patch(n,m,(u,v)=>pattern(u,v),true,true,cape?null:cutout);
  if(!cape)for(const side of sides){
    // One quarter turn is eight edges of the rectangular aperture.
    // Place the shoulder end exactly on its boundary. The facing rolls
    // around the lower edge of the sleeve into a short, dark lining.
    const cuff=.053+.009*b.mass+.01*b.muscle;
    const hem=[[1.203,-.007],[1.187,-.006],[1.184,.0005],[1.188,.002],[1.194,.001]];
    const courses=[0,.395,.612,.771,.902,1];
    g.patch(32,10,(u,v,i,j)=>{
      const q=Math.floor((i+4)/8)%4,d=(i+4)%8-4;
      const column=[4,-d,-4,d][q],row=side*[d,4,-d,-4][q];
      const a=.5+side*(.25+column/n),h=(10+row)/m;
      const joint=pattern(a,h),armBone='arm'+side;
      const t=(u-.5)*tau,x=sin(t),z=cos(t),outer=x*side;
      const cy=1.237+.014*outer;
      const r=cuff+(j<5?hem[j][1]:-.002);
      const point=[arm*side+r*x,j<5?hem[j][0]:cy,(r+.005)*z-.003,synthetic?mantle:top,
        'fore'+side,armBone,1,silk,1,10+u,v];
      if(j<5){
        point[6]=smooth(point[1],1.08,1.207);
        if(j<2){point[3]=pants;point[8]=.45;}
        if(j===2||j===3){point[3]=trim;point[8]=.89;}
      }
      if(j<6)return point;
      if(j===10){
        joint[3]=panel;joint[8]*=.68;joint[9]=10+u;joint[10]=1;
        return joint;
      }
      // Space the last courses closer together where the slope flattens.
      // The curve approaches the shoulder tangent from below.
      const k=courses[j-5],head=smooth(outer,-.2,.86),arc=sin(k*PI);
      const ease=.0022*sin(2.8*t+12*k)*arc;
      point[0]=mix(point[0],joint[0],k)+x*((.008+.02*head)*arc+ease);
      point[1]=mix(cy,joint[1],k)+head*(.014+.017*k)*arc;
      point[2]=mix(point[2],joint[2],k)+z*(.011*arc+ease);
      point[4]=armBone;point[5]='clavicle'+side;point[6]=.49*k*k;
      return point;
    },true);
  }
  // Return the edge into the lining. The face and the reverse share their
  // boundary rows and weights, including at the point of the bias hem.
  const turn=[[0,0,1],[.0014,.002,1.08],[.001,.004,.87],[-.004,.006,.51],[-.008,-.005,.44]];
  g.patch(n,turn.length-1,(u,v,i,j)=>{
    const [inset,drop,shade]=turn[j],p=pattern(u,1,inset);
    p[1]-=drop;p[3]=j<=2?trimColor:pants;p[7]=hide;p[8]=shade;p[9]=u;p[10]=v;
    return p;
  },true,true);
  // A folded seam with a brass filament trapped between dark facings.
  // Each row uses the same arm blend as the garment underneath.
  const offsets=[-.0031,-.0025,-.0009,.0009,.0025,.0031];
  const close=(v,k=0)=>cape?(.093-.04*v)*k:sign*(-.071+.209*v);
  function binding(k){
    g.patch(5,m,(u,v,i)=>{
      const a=.5+close(v,k)+offsets[i];
      const p=pattern(a,v,.0013+.0018*sin(PI*u));
      p[3]=i===2||i===3?trimColor:pants;
      p[7]=alloy;p[8]=.58+.54*sin(PI*u);p[9]=u;
      return p;
    },false,true);
  }
  if(cape){binding(-1);binding(1);}
  else{
    binding(0);
    const [x,y,z]=pattern(.5+close(.727),.727,.004);
    g.oval(x,y,z,.012,.017,.007,trim,'chest',alloy,12,6);
    g.oval(x,y,z+.006,.0038,.011,.002,b.signal,'chest',rib,7,4);
  }
}
