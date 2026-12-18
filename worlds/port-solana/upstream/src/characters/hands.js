import {contour} from './contour.js';
import {mix,smooth,clamp,fingerLengths} from './rig.js';
const {sin,cos,abs,sqrt,exp,PI}=Math;
const bell=x=>exp(-x*x);
// Profiles along the three phalanges. Width falls off toward the distal pad,
// with small ridges over the interphalangeal joints and a rounded fingertip.
const profiles=[
  [1,.03],[.993,.29],[.975,.52],[.945,.69],[.893,.76],[.817,.74],[.73,.72],
  [.678,.8],[.645,.84],[.612,.795],[.555,.776],[.46,.82],[.39,.9],[.344,.983],
  [.303,.95],[.253,.905],[.142,.93],[.05,.99],[-.02,1.08],[-.094,1.04],[-.177,.7]
];
const palm=[
  [.79,.003,.031],[.795,.009,.038],[.802,.0135,.041],[.809,.0144,.041],
  [.819,.015,.041],[.831,.0159,.04],[.844,.0172,.038],[.856,.019,.036],
  [.867,.022,.034],[.877,.024,.033],[.89,.026,.032],[.9,.024,.031]
];
const merge=(a,b,k)=>Math.min(a,b)-Math.max(0,k-abs(a-b))**2/(4*k);
const digits=Array.from({length:5},(_,i)=>({
  y:i===4?861:i===3?809:805,z:i===4?31:30-i*19.5,
  length:i===4?60:fingerLengths[i]*1000,r:[8.88,9.21,8.93,7.84,11.85][i]
}));
function handField(x,y,z){
  const joint=bell((y-811)/12)*(.5+.5*cos((z-10.5)*(PI*2/19.5)));
  const rx=14.1+11.6*smooth(y,811,895)+1.82*joint+3*smooth(y,887,920),rz=41-10*smooth(y,821,893)+3*smooth(y,889,920);
  const shaft=Math.hypot(x-1.5*(1-smooth(y,817,871)),z*rx/rz)-rx;
  let d=-merge(-shaft,Math.min(y-793,922-y),7);
  const thenar=16*(Math.hypot((x+9)/16,(y-848)/27,(z-21)/20)-1);
  const heel=12*(Math.hypot((x+7)/13,(y-839)/32,(z+20)/16)-1);
  d=merge(merge(d,thenar,7),heel,6);
  for(let i=0;i<5;i++){
    const digit=digits[i],v=(digit.y-y)/digit.length;
    if(v<-.36||v>1.04)continue;
    let j=1;
    while(profiles[j][0]>v&&j<profiles.length-1)j++;
    const a=profiles[j-1],b=profiles[j];
    const radius=digit.r*mix(a[1],b[1],(v-a[0])/(b[0]-a[0]))*smooth(v,-.36,-.163);
    const base=i===4?1-smooth(v,.08,.41):0;
    const dx=x-(i===4?-12-6*v:2.1+.8*bell((v-.01)/.125))+.63*smooth(v,.7,.8)*smooth(x,i===4?-16:2,i===4?-11:7);
    const dz=z-digit.z-(i===4?22*v:0);
    const finger=Math.hypot(dx/(1+.25*base),dz/(.94+.23*base))-radius;
    d=merge(d,finger,i===4?9:.18+6*smooth(y,784,807));
  }
  return d;
}
let shell;
function sculpt(g,b,s,ax,flush){
  shell??=contour(handField,[-38,714,-48],35,93,52,2.32);
  const skin=g.rgb(b.skin),hand='hand'+s;
  g.append(shell.points,shell.triangles,(x,y,z)=>{
    const thumb=z>29&&x<0&&y>787;
    const i=thumb?4:clamp(Math.round((30-z)/19.5),0,3),digit=digits[i];
    const v=(digit.y-y)/digit.length;
    let a=hand,c='fore'+s,w=smooth(y,860,916);
    const bone='digit'+s+'_'+i;
    const root=thumb?smooth(z,29,45)*(1-smooth(x,-14,0)):1;
    if(v>-.07){
      const q=smooth(v,.206,.447)+smooth(v,.54,.75);
      if(v<.12||root<.98){c=bone+0;w=smooth(v,-.07,.12)*root;}
      else {a=bone+Math.floor(q);c=bone+Math.ceil(q);w=q%1;}
    }
    const joint=bell((v-.322)/.06)+bell((v-.655)/.05)+.55*bell((v+.04)/.14);
    const color=skin.clone().lerp(flush,.28*joint+.29*smooth(v,.7,1));
    const shade=.98-.097*joint+.085*smooth(-x,0,15)-.13*bell((y-795)/6)*bell((x-1)/8);
    return [ax+s*x*.001,y*.001,z*.001,color,a,c,w,12,shade,clamp(x/12,-1,1),y*.001];
  },s<0);
}
export function handGeometry(g,b,s,ax) {
  const {skin}=b,{detail,patch,loft,rgb}=g;
  const hand='hand'+s,high=!!detail;
  const flush=rgb(skin).clone().multiply({r:1.05,g:.76,b:.82});
  const nail=rgb(skin).clone().lerp(rgb(0xf0c5ab),.57);
  const tip=nail.clone().lerp(rgb(0xe8cdbc),.48);
  const rim=rgb(skin).clone().lerp(rgb(0xcb7e67),.32);
  const shape=high?palm:palm.filter((_,j)=>!(j%2)||j===11);
  if(b.hero&&high)sculpt(g,b,s,ax,flush);
  else loft(shape,high?40:10,skin,hand,12,(p,t)=>{
    const z=p[2],y=p[1],side=sin(t)*s,outer=Math.max(0,side),inner=Math.max(0,-side);
    const distal=1-smooth(y,.81,.844),base=smooth(y,.832,.886);
    const pads=.011*bell((z-.023)/.017)*bell((y-.851)/.024)+
      .0067*bell((z+.024)/.013)*bell((y-.838)/.029);
    const knuckle=bell((y-.811)/.012);
    const ridge=.5+.5*cos((z-.0105)*(PI*2/.0195));
    const swell=.0019*knuckle*ridge+.00063*bell((y-.84)/.025)*ridge;
    p[0]+=ax+s*(swell*outer-inner*pads-.0018*inner*distal+.0011*outer+.0037*distal*outer*Math.abs(cos(t)));
    p[1]+=(.0036*bell((z+.027)/.013)-.0027*ridge)*distal;
    p[2]+=.0062*bell((y-.851)/.021)*Math.max(0,cos(t));
    p[3]=high?rgb(skin).clone().lerp(flush,.26*knuckle+.12*inner):skin;
    p[8]*=1-.074*knuckle*(1-ridge)-.079*distal+.11*inner;
    p[5]='fore'+s;p[6]=.39*base;
    p[9]=side;p[10]=p[1];
  });
  for(let i=0;i<5;i++){
    const thumb=i===4,length=thumb?.06:fingerLengths[i];
    const y0=thumb?.861:.805+(i===3?.004:0);
    const r=digits[i].r*.001;
    const z0=thumb?.031:.03-.0195*i,bone='digit'+s+'_'+i;
    const rows=[];
    for(const [j,[v,radius]] of profiles.entries()){
      if(!high&&![0,3,8,13,17,20].includes(j))continue;
      const base=thumb?1-smooth(v,.08,.41):0;
      const x=ax+s*(thumb?-.012-.006*v+.00023*base:.0021+.00083*bell((v-.01)/.125)-.004*(1-smooth(v,-.08,.16)));
      const z=z0+(thumb?.022*v:0),wide=radius*r;
      rows.push([y0-v*length,wide*(1+.28*base),wide*(.941+.32*base),x,z]);
    }
    if(!b.hero||!high)loft(rows,high?14:5,skin,hand,0,p=>{
      const v=(y0-p[1])/length;
      const joint=bell((v-.322)/.065)+bell((v-.655)/.049);
      const flexion=s*(p[0]-ax);
      const q=smooth(v,.206,.447)+smooth(v,.54,.75);
      p[4]=bone+Math.floor(q);p[5]=bone+Math.ceil(q);p[6]=q%1;
      if(v<.11){p[4]=hand;p[5]=bone+0;p[6]=smooth(v,-.066,.109);}
      if(!high)return;
      p[3]=rgb(skin).clone().lerp(flush,.31*joint+.29*smooth(v,.7,1));
      p[8]*=1-.105*joint-.073*bell((v-.1)/.052);
      if(!thumb&&flexion>.003){
        p[0]+=s*(.00072*joint-.00067*smooth(v,.685,.816));
      }
    });
    if(!high)continue;
    // Wrap the nail bed round the last joint, recess the side walls, and
    // turn the pale free edge down into the distal pad.
    patch(10,9,(u,v,i,j)=>{
      const a=u*2-1,w=.554*(.87+.13*sin(PI*v)),z=a*w;
      const t=mix(.753+.031*a*a,.948-.015*a*a,v);
      const fall=1-smooth(t,.896,.983);
      const inset=.00052*abs(a)**3+.00029*(1-sin(v*PI));
      const dx=thumb?-.0117-.006*t:.0016;
      const x=ax+s*(dx+r*(.689+.077*fall-.671*z*z)+.00041-inset);
      const color=j<2||abs(a)>.93?rim:j===9?tip:nail;
      return [x,y0-length*t,z0+(thumb?.022*t:0)+r*z,color,bone+2,bone+2,0,7,.91+.11*v];
    },false,s<0);
  }
}
