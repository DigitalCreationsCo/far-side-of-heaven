import {facialHair} from './beard.js';
import {auricle} from './auricle.js';
import {cranial} from './synthetic.js';
import {gathered} from './hair.js';
import {tau,sides,mix,smooth,clamp} from './rig.js';
import {anatomy,bell as gauss} from './anatomy.js';
const {sin,cos,abs,PI,pow}=Math, arc=q=>Math.max(0,1-q*q);

// Even the street LOD needs samples at the lid, nostril and lip margins.
// Spend most of the head budget where the profile changes fastest.
const streetY=[1545,1549,1557,1566,1574,1579,1585,1591,1596,1602,1608,1612,1615,1618,1622,1626,1631,1637,1643,1649,1653,1657,1662,1668,1674,1681,1693,1706,1720,1734,1746,1757,1768,1776,1782,1785];
export function portrait(g,b) {
  const {skin,hair,f,age,shape}=b,{patch,tube,oval,rgb}=g;
  const {a:traits,age:aged,eye:half,cant,alar,mouth,brow}=shape;
  if(b.synthetic)return cranial(g,b);
  const {profile,front,eyeX}=anatomy(b);
  const high=g.detail>0, hero=b.hero&&high, n=hero?146:high?104:44,m=hero?137:high?87:streetY.length-1;
  const cheek=rgb(skin).clone().multiply({r:1.08,g:.8,b:.83});
  const lips=rgb(skin).clone().multiply(f?{r:.86,g:.461,b:.592}:{r:.818,g:.576,b:.655});
  const stubble=b.beard;
  const edgeNormal=(x,y,weight)=>weight>0?[front(x-.5,y)-front(x+.5,y),front(x,y-.5)-front(x,y+.5),1,weight]:null;
  const marks=b.landmarks={},mark=(name,x,y,z=front(x,y))=>marks[name]=[x,y,z];
  mark('tr',0,1727);mark('n',0,1667);mark('prn',0,1623.4);mark('sn',0,1612.5);
  mark('pg',0,1560.5);mark('gn',0,1545);
  const crop=!f&&/buzz|fade|bald|receding/.test(b.style);
  function growth(k,x,y){
    const fringe=1594+127*smooth(k,-.31,.75);
    const part=3.4*sin(x*.067)+1.6*cos(x*.13+.27);
    const fade=smooth(y-fringe+part,-2,10);
    if(b.style==='bald')return .36*fade*(1-smooth(y,1682,1734))*(1-smooth(k,-.11,.59));
    if(b.style==='receding')return .32*fade*(1-smooth(k,.12,.65));
    if(b.style==='fade')return fade*(.13+.38*smooth(y,1655,1720));
    return fade*.82;
  }
  // Concentrate samples between the chin and brow. Share the analytic
  // surface with the attaching edges of lips and eyelids.
  const rows=Array.from({length:m+1},(_,i)=>{
    const v=i/m,y=high?1545+240*(v-.111*sin(PI*v)):streetY[i];
    return [y,profile(y)];
  });
  patch(n,m,(u,v,i,j)=>{
    const [y,row]=rows[j],angle=(u-.5)*tau,t=angle*mix(high?.485:.33,1,(angle/PI)**2),k=cos(t);
    const x=row[0]*sin(t),a=abs(x),frontZ=front(x,y,row,k);
    let shade=.695+.305*smooth(y,1554,1593),c=rgb(skin);
    if(k>.05){
      const orbital=gauss((a-eyeX)/21,(y-1658)/12.8);
      const trough=gauss((a-eyeX+3)/18,(y-1646)/5.8);
      const groove=a-alar-(1618-y)*.51+.003*(1618-y)**2;
      shade*=1-.328*orbital-.148*trough-.471*gauss(x/16,(y-1615)/4.45)
        -.142*gauss(x/15,(y-1577.5)/4.1)-.278*gauss((a-mouth)/4.1,(y-1592)/3.9)
        -((f?.079:.146)+.214*aged)*gauss(groove/2.21,(y-1607)/13);
      shade*=1-.27*gauss((a-alar*.53)/3.81,(y-1617)/2.88)-.29*gauss((a-alar)/2.13,(y-1621)/5.48);
      c=c.clone();c.r*=1-.081*trough;c.g*=1-.131*trough;c.b*=1+.098*trough;
      const lid=gauss((a-eyeX)/18,(y-1661)/5.7);
      c.g*=1-.146*lid;c.b*=1-.082*lid;
      if(stubble&&y<1636){
        const shadow=smooth(1587+a*.51-y,-4,8)*smooth(71-a,0,11),moustache=gauss((a-10)/12,(y-1604)/4.54);
        c.lerp(rgb(hair),(stubble==='stubble'?.247:.53)*Math.max(shadow,moustache));
      }
    }
    if(crop&&y>1592) {
      const weight=growth(k,x,y);
      c=c.clone().lerp(rgb(hair),weight);
      shade*=1-weight*(.14+.08*cos(18*t+v*6));
    }
    const detailNormal=!high&&k>.46&&y>1551&&y<1686?edgeNormal(x,y,.86):null;
    return [x*.001,y*.001,frontZ*.001,c,'head','head',0,0,shade,2+aged,v,detailNormal];
  },true);

  if(high){
    // Short, down-growing guard hairs on the malar arch and side of jaw.
    // Use a local sequence so adding fibres never changes the haircut.
    const count=hero?397:225;
    for(let i=0;i<count;i++){
      const s=i%2?1:-1,t=s*(.645+(.5+.49*sin(i*21.586))*.69);
      const y=1601+52*((i*.618033)%1),x=profile(y)[0]*sin(t),z=front(x,y);
      const len=.61+.29*cos(i*13.64);
      patch(1,1,(u,v)=>{
        const out=.098+len*.63*v;
        return [(x+sin(t)*out+.128*(u-.5)*cos(t))*.001,(y-v*len)*.001,
          (z+cos(t)*out-.128*(u-.5)*sin(t))*.001,skin,'head','head',0,15,.97+.53*v,u,v];
      });
    }
  }
  for(const s of sides){
    const tag=s<0?'L':'R';
    mark('zy'+tag,s*shape.zy,1645,0);mark('go'+tag,s*profile(1580)[0],1580,profile(1580)[3]);
    mark('al'+tag,s*alar,1620+1.5*traits.alarHeight);
    const base=1655+.36*s,aperture=(f?1.025:.875)+.063*traits.aperture-.132*aged+.021*s;
    // Nontangent corneal cap in a recessed orbital bed. The rim is shared
    // exactly between the sclera, lid margin and lower tear reservoir.
    function eye(q,v){
      const x=(eyeX+half*q)*s,h=base+cant*q;
      const y=h+pow(arc(q),.823)*aperture*mix(-3.97-1.19*q,4.9-(f?1.53:1.04)*q-.38*q*q,v);
      const dx=x-eyeX*s,dy=y-base;
      const cornea=.89*arc(Math.hypot(dx,dy)/6.49)**2;
      const z=front(x,h)+.64+arc(q)*((f?5.41:6.26)-.052*dy*dy)+cornea;
      return [x,y,Math.max(z,front(x,y)+.56)];
    }
    mark('en'+tag,...eye(-1,.5));mark('ex'+tag,...eye(1,.5));
    const l=hero?39:high?24:12;
    patch(l,high?12:4,(u,v)=>{
      const [x,y,z]=eye(u*2-1,v);
      const occlusion=.169+.416*sin(u*PI)*(.42+.58*sin(v*PI))-.142*v*v;
      const tint=rgb(0xe0d3c9).clone().lerp(cheek,.25*(1-sin(PI*u))+.068*v);
      return [x*.001,y*.001,z*.001,tint,'lids','lids',(b.seed%79)/79,5,occlusion,x-s*(eyeX-.32),y-base-(f?.74:1.21)];
    },false,s<0);
    function lid(q,v,top){
      let [x,y,z]=eye(q,top);
      const length=(top?10.56:-8.9)*(1-.43*q*q);
      const roll=sin(smooth(v,0,.27)*PI);
      const fold=gauss((v-.586)/.089);
      y+=length*(v-.063*roll);
      x+=q*2.9*v*s;
      const bridge=front(x,y);
      const lift=(top?1.24:.91)*roll+(top?1.28:.69)*sin(v*PI)*(1-v*v)-(top?1.12:.32)*fold;
      z=mix(z,bridge-.06,smooth(v,.052,1))+lift*arc(q)+.04;
      const tone=(top?.736:.89)+.089*roll-.185*fold-.19*q*q;
      const c=rgb(skin).clone().lerp(cheek,.54*(1-v)).multiplyScalar(mix(tone,.93-.24*gauss(q*.8,(y-1658)/12.8),v*v));
      if(!top&&v<.16)c.lerp(lips,.58);
      c.multiply(top?{r:1.008,g:.89+.091*v,b:.941+.044*v}:{r:.971,g:.927+.05*v,b:1.024});
      return [x*.001,y*.001,z*.001,c,'lids','head',smooth(v,.046,.93),0,1,undefined,undefined,high?edgeNormal(x,y,Math.max(smooth(v,.65,.963),smooth(abs(q),.85,1))):null];
    }
    for(const top of [0,1])patch(l,high?14:4,(u,v)=>lid(2*u-1,v,top),false,(s<0)===!!top);
    const lashes=[],water=[];
    for(let j=0;j<=l;j++){
      const q=j/l*2-1,[x,y,z]=lid(q,.106,1);
      lashes.push([x,y,z+.000013,.000078+(f?.00053:.00039)*arc(q)*(.95+.47*q)]);
      const [X,Y,Z]=eye(q,0);
      water.push([X*.001,Y*.001+.00012,Z*.001+.00048,.000053+.000274*arc(q)]);
    }
    tube(lashes,.00051,hair,'lids',3,high?5:3);
    if(high){
      tube(water,.00027,0xcf9581,'lids',10,5);
      const [tx,ty,tz]=eye(-.92,.44);
      oval(tx*.001,ty*.001,tz*.001+.00055,.00151,.00094,.00081,0xb65f55,'lids',10,10,6);
      for(const top of [0,1]){
        const count=top?72:32;
        for(let j=0;j<count;j++){
          const q=-.86+1.84*(j+.26*sin(j*47))/count;
          const [x,y,z]=lid(q,.108,top),reach=(top?1:.61)*(.74+.23*q+.18*sin(j*27));
          patch(1,4,(u,v)=>{
            const dx=s*(.00146+.00167*q+.00054*sin(9*j))*v+.00038*sin(j*11.1)*v*v;
            const width=(top?.00048:.00032)*(1-.9*v*v)*(u-.5);
            return [x+dx+width,y+reach*(top?.00561:-.00356)*(v*v-.15*v),
              z+.00013+reach*(.0066*v-.0028*v*v),hair,'lids','lids',0,15,.59,u,v];
          });
        }
      }
    }
    const browY=u=>brow+(f?4.91:3.29)*sin(PI*u)-2.06*u+1.16*sin(2.7*u)+s*(.29+.83*u)-(f?0:2.2);
    if(high){
      const count=hero?215:f?169:207;
      for(let i=0;i<count;i++){
        const p=(i+.28*cos(i*493))/count,r=.5+.485*sin(i*42.872+sin(i*.22));
        const thick=(f?6.35:8.29)*(1-.88*p*p),length=(4+3*cos(i*39))*(.4+.66*smooth(p,0,.3));
        patch(1,3,(u,v)=>{
          const q=p+v*length/42,x=s*(11+42*q);
          const rise=2.97*(1-p)+1.52*cos(17*i);
          const y=browY(q)+thick*(r-.54)*(.9-.187*cos(i*67))+rise*(v-.33)+.72*sin(v*PI)+(u-.5)*(.92-.59*v);
          const z=front(x,y)+.49+.29*sin(PI*v)+.12*r;
          return [x*.001,y*.001,z*.001,hair,'head','head',0,15,.72+.7*r,u,v];
        },false,s>0);
      }
    }else patch(10,2,(u,v)=>{
      const x=s*(11+42*u),y=browY(u)+(v-.5)*(f?4.85:6.86)*(1-u*u);
      return [x*.001,y*.001,(front(x,y)+1.12)*.001,hair,'head','head',0,3,1.14+v*.69,u,v];
    },false,s<0);
    // Inset alar apertures with the underside of the columella left intact.
    patch(high?16:6,high?5:2,(u,v)=>{
      const q=2*u-1,x=s*(9.52+4*q)*alar/17.6;
      const y=1617.65+1.5*traits.alarHeight+.96*arc(q)+.39*q+1.15*(2*v-1)*arc(q);
      return [x*.001,y*.001,(front(x,y)+.38)*.001,0x472522,'head','head',0,0,.56+.62*(1-arc(q)*sin(v*PI))];
    },false,s<0);
    const ear=shape.zy+.8;
    mark('sa'+tag,s*(ear+3.5),1674,-4);mark('sba'+tag,s*ear,1612,9);
    if(!high)oval(s*(ear-.68)*.001,1.643,.002,.011,.031,.0159,skin,'head',0,7,5,(p,t,j,v)=>{
      p[0]+=s*.0042*(v-.5);p[2]-=.012*(v-.5);p[8]=.72+.25*v;p[3]=rgb(skin).clone().lerp(cheek,.53);
    });
    if(high)auricle(g,b,s,ear);
    if(!b.heritage){
      const trace=[];
      for(let i=0;i<=12;i++){
        const v=i/12,t=s*(.937+.406*v),y=1663-14*v-5.21*sin(v*PI);
        const x=profile(y)[0]*sin(t);
        trace.push([x*.001,y*.001,(front(x,y)+.42)*.001,.00038+.00014*sin(PI*v)]);
      }
      if(b.seed%4!==1&&(high||s>0))tube(trace,.00044,b.signal,'head',20,high?5:3);
      if(high&&b.seed%4!==1){
        const [x,y,z]=trace[12];
        oval(x,y,z,.00184,.00198,.00178,b.trim,'head',6,9,5);
        oval(x+.0016*s,y,z,.00086,.00107,.00104,b.signal,'head',20,7,4);
      }
    }
    if(b.heritage&&(b.hero||f&&b.seed%3===0)){
      const hoop=[];
      for(let j=0;j<=28;j++){
        const a=tau*j/28;
        hoop.push([s*((ear+3.6)*.001+.0055*sin(a)),1.599+.018*cos(a),.008+.017*sin(a)]);
      }
      tube(hoop,.00142,0xdba954,'head',6,high?7:4);
      oval((ear+4)*.001*s,1.617,.009,.003,.003,.003,0xe1af5a,'head',6);
    }
  }
  function lip(q,v,top){
    const x=q*mouth,a=abs(q),opening=arc(q);
    const h=1591.35+.61*cos(q*PI*2)+1.22*q*q-.39*q-.69*gauss((a-.87)/.13);
    const height=(f?.97:.84)*(top?6.36+1.29*gauss((a-.236)/.173)-1.04*gauss(a/.154):-10.14)*shape.lip;
    const y=h+height*v*pow(opening,.79);
    const border=gauss((v-.84)/.089),seam=gauss(v/.16);
    const projection=(2.35*(1-v)+(top?2.41:3.34)*sin(PI*v)*(1-.32*v)+.29*border)*pow(opening,1.39);
    const z=front(x,y)+.17+projection;
    const c=lips.clone().lerp(rgb(skin),.94*smooth(v,.77,1)).multiplyScalar((1-.32*a**4)*(1-.11*border));
    c.lerp(rgb(0x310f16),seam*.76);
    return [x,y,z,c];
  }
  // The commissures remain pinned. The recessed inner strip is exposed
  // only while the lower vermilion follows the jaw during speech.
  const jawWeight=q=>Math.pow(arc(q),1.31);
  patch(high?37:13,2,(u,v)=>{
    const q=u*2-1,[x,y,z]=lip(q,0,true);
    return [x*.001,(y-.18*v)*.001,(z-.35-.052*sin(PI*v))*.001,
      0x36171a,'head','mandible',jawWeight(q)*v,7,.43,u,v];
  },false,true);
  for(const top of [0,1])patch(high?52:14,high?12:4,(u,v)=>{
    const [x,y,z,c]=lip(2*u-1,v,top);
    return [x*.001,y*.001,z*.001,c,'head','mandible',top?0:mix(jawWeight(2*u-1),.72,smooth(v,.54,1)),7,mix(top?.788:.99,.96,v),u,v,high?edgeNormal(x,y,smooth(v,.71,1)):null];
  },false,!top);
  mark('ls',...lip(.21,1,true));mark('sto',...lip(0,0,true));mark('li',...lip(0,1,false));
  mark('chL',...lip(-1,0,false));mark('chR',...lip(1,0,false));
  facialHair(g,b,front,profile);
  if(b.style==='hood')return;
  if(!f&&/short|receding|fade|buzz/.test(b.style))return gathered(g,b,front,profile);
  if(b.hero||b.style!=='curly'&&!crop&&b.style!=='short'){
    gathered(g,b,front,profile);
    if(b.style==='bun')return;
  }
  hairStyle(g,b,front);
}

function hairStyle(g,b,front) {
  const {style,hair,f,hero}=b,{patch,oval,tube}=g,high=g.detail>0;
  if(!f&&/bald|buzz|fade|receding/.test(style))return;
  const h=style==='buzz'?.004:style==='short'?.013:style==='curly'?.019:.008;
  const rng=b.random;
  function strand(t,v,out=0) {
    const front=Math.cos(t);
    const hairline=1.596+.124*smooth(front,-.32,.79)+.0045*Math.sin(t*5+.49)*smooth(front,.3,1)+.0008*cos(31*t);
    const a=mix(Math.asin(clamp((hairline-1.683)/.113,-1,1)),Math.PI/2,v);
    const curl=style==='curly'?(.0054*sin(t*13+v*16)+.0048*cos(t*19-v*26))*(1-v):0;
    const lift=h*(.88+.25*sin(t*7+2*v)+.14*sin(t*19-v*3))+out-(h+.009)*(1-smooth(v,0,.168))+curl;
    // Short cuts need clearance for the widest skull variations and the
    // chords between the coarser angular samples on sidewalk residents.
    const pad=hero?0:(style==='buzz'?.007:.004)*smooth(v,0,.147);
    const x=(.079+lift+pad)*sin(t)*cos(a),z=-.007+(.105+lift+pad)*cos(t)*cos(a);
    return [x,1.683+(.107+lift)*sin(a),z];
  }
  if(style==='curly'||style==='short')patch(high?76:26,high?21:9,(u,v)=>{
    const t=(u-.5)*tau;
    return [...strand(t,v),hair,'head','head',0,3,.72+.24*sin((high?18:9)*t+v*3)+.13*sin((high?31:11)*t-v*4),u,v];
  },true);
  if(style==='short'){
    const locks=high?54:10;
    for(let i=0;i<locks;i++){
      const a=i/locks*tau,sw=.16+.19*rng(),out=.0016+.0048*rng();
      patch(2,high?8:3,(u,v)=>{
        const t=a+sw*v+.236*(u-.5)*(1-v*.6);
        return [...strand(t,.019+.85*v,out*sin(v*PI)),hair,'head','head',0,3,.74+.37*sin(v*PI)+.26*u,u,v];
      });
    }
  }
  if(style==='bun'){
    oval(.006,1.769,-.087,.066,.061,.066,hair,'head',3,high?30:12,high?18:8,(p,t,j,v)=>{
      const q=.004*sin(t*7-v*9)*sin(v*PI);p[0]+=sin(t)*q;p[2]+=cos(t)*q;p[8]=.94+.28*sin(t*6-v*8);
    });
  }
  if(!high&&style==='bun'){
    for(let i=0;i<8;i++){
      const t=i*tau/8;
      oval(.006+.039*sin(t),1.769+.039*cos(t),-.108,.024,.027,.033,hair,'head',3,5,3);
    }
  }
  if(style==='curly'){
    for(let j=0;j<(high?148:47);j++){
      const t=j*2.4,v=(j+.4)/(high?148:47),[x,y,z]=strand(t,.08+.86*v**1.35,-.003);
      const r=(high?.0085:.0147)+rng()*(high?.008:.0092);
      oval(x,y,z,r,r*1.16,r,hair,'head',3,high?7:4,high?5:3,(p,t,j,v)=>{
        p[0]+=.0042*sin(v*7+t*2.1);p[2]+=.0036*cos(v*5-t*2);
        p[8]=.78+.24*sin(t*3+7*v);
      });
    }
  }
  if(style==='curly'){
    const fibers=high?510:32;
    for(let i=0;i<fibers;i++){
      const t=i*2.399,v=(i+.37)/fibers,a=rng()*tau;
      const [x,y,z]=strand(t,.044+.908*v**1.55,.0031);
      const r=.0049+.0089*rng(),height=r*(1.03+.41*sin(a));
      patch(1,high?11:4,(u,w)=>{
        const angle=1.17*tau*w+a,radius=(r+.005*(u-.5))*(.94+.29*sin(PI*w));
        const lateral=cos(angle)*radius,up=sin(angle)*radius;
        const lift=height*sin(w*PI);
        return [x+lateral*cos(t)+lift*sin(t),y+up+lift*v,z-lateral*sin(t)+lift*cos(t),
          hair,'head','head',0,11,.73+.52*sin(a)**2,u,w];
      });
    }
  }
  if(style==='long'){
    // Successive layers sweep off the crown and bend over the shoulders.
    // Blend lower tips toward the chest to leave the head free to turn.
    const fall=(u,v,bias=0)=>{
      const t=(u-.5)*3.44, side=smooth(abs(t),.9,1.72);
      const wave=sin(5*t+v*7)+.41*sin(13*t-v*15);
      const radius=.034+.063*smooth(v,0,.263)+.009*sin(v*PI)+.003*wave+bias;
      const length=.362-.044*side+.009*sin(9*t)+.003*sin(23*t);
      const x=radius*sin(t)+.004*v*sin(v*13+t*4);
      const z=-.009-(radius+.019)*cos(t)-.022*smooth(v,.5,.81)+.099*side*v*v;
      const y=1.765-v*length;
      return [x,y,z,hair,'head','chest',.68*smooth(v,.5,1),3,.78+.18*wave+.16*cos(t*23-v*5),u,v];
    };
    patch(high?70:25,high?20:10,(u,v)=>fall(u,v));
    const n=high?46:10;
    for(let i=0;i<n;i++){
      const u=(i+.45*rng())/n,phase=rng()*tau,length=.84+.17*rng();
      patch(high?3:1,high?14:7,(a,v)=>{
        const p=fall(u+.011*sin(6*v+phase)+(a-.5)*.063*(1-.83*v),length*v,.002+.002*sin(11*v+phase));
        p[7]=11;p[9]=a;p[10]=v;return p;
      });
    }
  }
  if(/pony|braid/.test(style)){
    const count=style==='ponytail'?(high?7:4):(high?19:10);
    for(let i=0;i<count;i++){
      const t=(i/(count-1)-.5)*(style==='ponytail'?.59:2.93);
      const tubePath=[],length=.27+rng()*.08;
      for(let j=0;j<=12;j+=high?1:2) {
        const v=j/12;
        tubePath.push([(.054+.027*smooth(v,0,.28))*sin(t)+.009*sin(v*11+i*.83),1.723-v*length,
          -.013-.081*cos(t)-.043*sin(v*2.7)+.11*v**2*(abs(t)>.99?1:0),(.025-.014*v)*(style==='braids'?.53:1)*(j===12?.12:smooth(v,0,.15))]);
      }
      tube(tubePath,.02,hair,'head',3,high?7:4);
    }
  }
}
