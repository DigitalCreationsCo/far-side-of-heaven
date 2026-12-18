import {sides,tau,smooth,mix,fingerLengths} from './rig.js';
import {handGeometry} from './hands.js';
import {silk,hide,veil,shell,alloy,light,glass,rib,porcelain} from './finishes.js';
import {stand,yoke} from './tailoring.js';
import {vertebrae} from './synthetic.js';
import {armour} from './warden.js';
import {choices,overgarment} from './streetwear.js';
const {sin,cos,abs,PI,pow,exp}=Math;
const graphite=0x233034,carbon=0x121d23,silver=0x879698;
export function styleForEra(b,o){
  b.heritage=o.heritage===true||o.role==='reenactor';
  if(b.heritage)return;
  const role=String(o.role||'').toLowerCase();
  const variant=String(o.variant||o.android||role).toLowerCase();
  b.warden=/warden|police|arbiter|enforcer/.test(role)||variant==='warden'||b.outfit==='warden';
  b.synthetic=b.warden||role==='android'||!!o.android||o.type==='android'||/^(service|companion)$/.test(role);
  b.worker=!b.synthetic&&(role==='worker'||o.exo===true||b.outfit==='construction'||o.cut==null&&!b.hero&&b.seed%13===2);
  b.variant=!b.synthetic?'citizen':b.warden?'warden':variant==='companion'?'companion':'service';
  const palette=choices(b,o);
  if(!b.synthetic&&b.cut===8)b.style='hood';
  const tones=b.warden?[0x202d36,0x53656d,0x152028,0xbe915b,0xffca79]:
    b.synthetic?b.variant==='companion'?[0x443844,0x955f59,0x2d2938,0xd0a27a,0xffc69e]:
    [0x1e393d,0x3a6061,0x1a2b30,0xb78c60,0x83fff2]:b.hero?[0x647d7c,0xcbd9cb,0x223039,0xd0ab71,0x79f5e9]:palette;
  [b.top,b.mantle,b.pants,b.trim,b.signal]=tones;
  b.shorts=b.skirt=b.cap=b.shades=b.uniform=false;
  if(b.synthetic){
    b.skin=b.warden?0x45515a:b.variant==='companion'?0xd3b4a1:0xe4e0d3;
    b.hair=graphite;b.beard=false;b.style='ceramic';
    b.arm=b.warden?.194:.184;b.hip=b.warden?.083:.093;
    b.height=b.warden?Math.min(2.4,Math.max(2.2,o.height??2.332)):(o.height??(b.variant==='service'?1.879:1.795));
    b.mass=b.warden?.13:.24;
    if(b.warden){b.muscle=.31;b.skin=0x364048;b.trim=0x6a7777;b.signal=0xffc575;}
  }
}
function mechanicalHand(g,b,s,x){
  const material=b.warden?shell:porcelain;
  const {loft,oval,detail}=g,hand='hand'+s,n=detail?12:5;
  loft([[.798,.018,.033],[.809,.023,.042],[.843,.027,.044],[.865,.023,.034],[.877,.021,.028]],n,b.skin,hand,material,p=>p[0]+=x);
  for(let i=0;i<5;i++){
    const thumb=i===4,len=(thumb?.06:fingerLengths[i])/3;
    const radius=thumb?.0116:i===3?.0084:.0093;
    for(let j=0;j<3;j++){
      const digit='digit'+s+'_'+i+j,X=x-(thumb?.011*s:0),y=(thumb?.86:.802)-j*len,z=thumb?.033+j*.014:.03-i*.0195;
      const r=radius*(1-j*.058);
      if(detail)oval(X,y,z,r*.89,r*.92,r*.89,carbon,digit,alloy,8,5);
      const rows=detail?[[y-len,.52],[y-len+.003,.87],[y-.007,1],[y-.004,.79]]:[[y-len,.76],[y-.001,1]];
      loft(rows.map(([h,w])=>[h,r*w,r*w,X,z+(thumb?(y-h)*.7:0)]),detail?8:4,j===1?b.trim:b.skin,digit,j===1?alloy:material);
    }
  }
}
export function smartWardrobe(g,b) {
  if(b.warden)return armour(g,b,mechanicalHand);
  const {loft,patch,oval,tube,detail}=g,{top,pants,mantle,trim,signal,arm,hip,skin,cut,synthetic,worker,mass,f}=b;
  const n=detail?32:12,limb=detail?19:8;
  const bulk=smooth(mass,.47,1),waist=(f?.11:.133)+.054*mass+.044*bulk;
  const depth=.1+.038*mass+.031*bulk,seat=hip+.093+.014*mass+.012*bulk;
  const chest=(f?.147:.16)+.044*mass+.029*bulk;
  const coat=!synthetic&&!worker&&(cut===1||cut===6||cut===14),sash=!synthetic&&!worker&&(cut===0||cut===5);
  const fabric=b.weave;
  const fitted=detail&&!worker&&(synthetic||sash||cut===13);
  const tailored=detail&&!worker;
  const knit=(p,t)=>{
    const y=p[1],x=abs(p[0]),k=cos(t);
    p[4]=y<1.142?'hips':'spine';p[5]=y<1.142?'spine':'chest';
    p[6]=y<1.142?smooth(y,.971,1.139):smooth(y,1.142,1.362);
    const fold=.0026*sin(t*13+sin(y*22))+.0048*exp(-((y-1.108)**2)*106)*sin(y*86+sin(t*4)*1.96);
    const dart=f?.031*exp(-(((y-1.304)*15)**2+((x-.064)*15)**2)):0;
    p[0]+=fold*sin(t);
    p[2]+=fold*k+Math.max(0,k)*dart;
    p[1]-=.015*smooth(x,.089,arm+.012)*smooth(y,1.367,1.485);
    if(y<1.068)p[3]=pants;
    if(fitted){
      const inset=smooth(y,1.321,1.456);
      p[1]-=.016*inset;
      p[0]*=1-.108*inset;p[2]*=1-.139*inset;
    }
    if(y>1.455&&(coat||sash||synthetic||worker)&&p[3]===top){
      const tuck=1-.21*smooth(y,1.455,1.504);p[0]*=tuck;p[2]*=tuck;p[3]=mantle;
    }
    p[8]*=1+fold*14;
  };
  const torso=[[.895,seat-.014,depth+.012],[.944,seat+.003,depth+.021],[.974,seat+.003,depth+.018],
    [1.015,waist+.021,depth+.009],[1.063,waist+.008,depth+.004],[1.097,waist+.006,depth+.002],
    [1.129,waist+.009,depth+.005],[1.175,mix(waist,chest,.46)+.007,depth+.006],
    [1.239,chest,depth+.009],[1.298,chest+.006,depth+.012],[1.344,chest+.01,depth+.007],
    [1.386,arm,depth],[1.422,arm+.01,.096],[1.449,arm-.011,.087],
    [1.471,arm-.048,.074],[1.492,.091,.067],[1.503,.054,.053],[1.5,.04,.043]];
  // Opaque yokes conceal the vest above the chest. Keep a continuous
  // backing for large poses but spend the samples on the exposed seams.
  const backing=fitted?torso.filter((_,i)=>i!==11&&i!==12&&i!==13&&i!==15&&i!==16):torso;
  loft(backing,fitted?16:n,top,'chest',fabric,knit);
  // Interlocking high collar. The rib and the outer fold roll back toward
  // the throat. Dark lining remains visible when the chin is raised.
  if(synthetic)vertebrae(g,b);
  else{
    const r=(f?.038:.045)+.008*bulk;
    loft([[1.458,.09,.065],[1.485,r+.025,.061],[1.507,r+.006,.053],[1.527,r,.048],[1.544,r,.047],[1.562,r+.004,.049],[1.595,r+.007,.054]],n,skin,'neck',0,(p,t)=>{
      const y=p[1],cord=exp(-((abs(t)-.46-7*(y-1.484))**2)*19);
      p[4]='chest';p[5]='neck';p[6]=smooth(y,1.465,1.54);p[2]+=.0039*cord;p[8]=.91+.08*cord-.29*smooth(y,1.534,1.576);
    });
  }
  const neck=synthetic?.042:f?.033+.008*bulk:.041+.008*bulk;
  if(fitted){
    stand(g,b,neck);
    yoke(g,b,neck,depth,chest);
  }else loft([[1.453,.109,.078],[1.477,.097,.072],[1.493,neck+.029,.067],[1.51,neck+.024,.064],[1.517,neck+.019,.062],[1.517,neck+.007,.049],[1.505,neck+.002,.044]],n,mantle,'chest',silk,(p,t,j)=>{
    p[1]-=.006*pow(Math.max(0,cos(t+.31)),3)*smooth(j,0,4);
    p[5]='neck';p[6]=smooth(j,1,6)*.52;if(j>3)p[3]=trim;
  });
  // Broad diagonal mantle fitted around the raised shoulders.
  const drape=(u,v,edge=0)=>{
    const t=(u-.5)*tau,k=cos(t),q=sin(t);
    const end=synthetic?1.244:cut===6?1.126:cut===3?1.328:cut===5?1.228:1.194;
    const reach=synthetic||worker?.018:cut===3?.042:cut===0?.072:.084;
    const y=mix(1.502-.003*cos(t),end+reach*q-.026*sin(2*t+.22),v);
    let i=1;
    while(i<torso.length-2&&torso[i][0]<y)i++;
    const a=torso[i-1],c=torso[i],w=smooth(y,a[0],c[0]);
    const fit=smooth(v,.03,.229)*(1-smooth(v,.47,.89));
    const ease=.011+.009*v+(.025+.043*(cut===0&&!synthetic))*fit*q*q+edge;
    const neckJoin=smooth(v,0,.049);
    const width=mix(neck+.022+edge,mix(a[1],c[1],w)+ease,neckJoin);
    const thick=mix(.059+edge,mix(a[2],c[2],w)+.013+.018*v+edge,neckJoin);
    const fold=(.0033*sin(t*10+v*4.6)+.0022*sin(t*21-v*2.3))*v;
    const p=[q*(width+fold),y,k*(thick+fold),mantle,'chest','chest',0,fabric,1,u,v];
    knit(p,t);return p;
  };
  if(!fitted&&(synthetic||worker||sash||coat)){
    // Match the drape vertex for vertex. Interleaved depth from two
    // slightly different fold profiles produces false occlusion in the
    // screen-space lighting pass. The finer welts remain portrait-only.
    const width=coat||sash?36:detail?48:24,rows=coat||sash?15:detail?22:11;
    patch(width,rows,drapeAt,true,true);
    function drapeAt(u,v){return drape(u,v);}
    patch(width,2,(u,v)=>{
      const p=drape(u,.969+.034*v,.0014);
      p[3]=trim;p[7]=alloy;p[8]=.71+.29*sin(v*PI);return p;
    },true,true);
  }
  if(!detail&&(synthetic||coat||sash)){
    // Preserve the closure at street distance. It is part of the garment's
    // silhouette against the brighter yoke, even without the layered piping.
    const sign=cut%2?-1:1;
    patch(1,12,(u,v)=>{
      const p=drape(.5+sign*(-.075+.209*v+.011*u),.008+.939*v,.005);
      p[3]=trim;p[7]=alloy;return p;
    });
    const [x,y,z]=drape(.5+sign*.078,.705,.004);
    oval(x,y,z,.013,.019,.01,trim,'chest',alloy,6,4);
  }
  if(detail&&!fitted&&(synthetic||coat||sash)){
    // Gather the collar with a metallic welt. Low-angle sunlight picks out
    // the ribs along the bias cut and the clasp where the panels overlap.
    const sign=cut%2?-1:1;
    for(let j=0;j<3;j++){
      const path=[];
      for(let i=0;i<=26;i++){
        const v=i/26;
        const p=drape(.5+sign*(-.075+.209*v+.005*j),.008+.939*v,.0022);
        path.push([...p.slice(0,3),(.00213-j*.00042)*(.66+.34*sin(PI*v))]);
      }
      tube(path,.0018,j===1?top:trim,'chest',j===1?silk:alloy,6);
    }
    const [x,y,z]=drape(.5+sign*.078,.705,.0031);
    oval(x,y,z,.013,.019,.009,trim,'chest',alloy,14,7);
    oval(x,y,z+.008,.004,.011,.003,signal,'chest',light,9,5);
  }
  if(!synthetic&&!worker&&cut!==0)overgarment(g,b,waist,depth,seat,chest);
  if(sash&&cut===0){
    // Translucent, knife-pleated overskirt with one open bias seam.
    const panel=(u,v)=>{
      const sweep=3.68,t=(u-.5)*sweep+PI+.96+.18*v;
      const wave=sin(t*17+v*2.4)+.37*sin(t*29-3*v);
      const length=.313;
      const y=1.083-v*(length+.119*sin(t+.8)+.065*cos(2*t));
      const radius=mix(waist+.018,seat+.026,smooth(v,0,.36))+.036*v+.008*wave*smooth(v,.05,.56);
      const d=depth+.012+.12*v+.01*wave*smooth(v,.05,.56);
      const p=[radius*sin(t),y,d*cos(t)-.03*v,mantle,'hips','hips',0,veil,.86+.094*wave,u,v];
      p[12]=hip;
      if(y<.946){p[5]=sin(t)<0?'thigh-1':'thigh1';p[6]=.34*(1-smooth(y,.55,.946))*smooth(abs(sin(t)),0,.32);}
      return p;
    };
    patch(detail?49:14,detail?14:5,panel,false,true);
    patch(detail?49:14,1,(u,v)=>{
      const p=panel(u,.982+.018*v);p[3]=trim;return p;
    },false,true);
  }
  const belt=synthetic?1.107:1.092;
  loft([[belt-.036,waist+.018,depth+.013],[belt-.03,waist+.025,depth+.017],[belt+.006,waist+.02,depth+.016],[belt+.009,waist+.013,depth+.008]],n,synthetic?mantle:pants,'spine',synthetic?shell:alloy,(p,t)=>{p[1]+=.013*sin(t+.49);});
  oval(-.047,belt-.017,depth+.014,.028,.019,.008,trim,'spine',alloy,limb,5);
  oval(-.047,belt-.017,depth+.023,.019,.0019,.0017,signal,'spine',light,8,4);
  if(worker){
    // A shield assembled from two shells around a recessed service port.
    // The shield follows the collar, so its rim cannot pierce the neckline.
    const plate=(u,v,bias=0)=>{
      const a=(u-.5)*1.99,q=sin(a);
      const t=.181+.676*v-.113*q*q*v+.041*q*q;
      const p=drape(.5+a/tau,t,.004+bias);
      p[2]+=.004+.012*(1-q*q)*sin(v*PI);p[3]=mantle;
      p[7]=shell;p[9]=u;p[10]=v;
      return p;
    };
    patch(n,detail?16:5,(u,v)=>plate(u,v),false,true);
    for(const s of sides){
      patch(n,2,(u,v)=>{
        const p=plate(u,(s>0?.965:.002)+v*.033,.0018);p[3]=trim;p[7]=alloy;return p;
      },false,true);
      patch(6,1,(u,v)=>{
        const p=plate(s>0?1:0,u,-.012*v);p[3]=graphite;p[7]=rib;return p;
      });
      {
        for(let i=0;i<3;i++){
          const curve=[];
          for(let k=0;k<=14;k++){
            const u=k/14;
            const p=plate(.5+s*(.105+u*.263),.498+.119*i-.267*u,.0031);
            curve.push([...p.slice(0,3),(.0046-.001*i)*(.76+.24*sin(PI*u))]);
          }
          tube(curve,.0032,i===0?signal:trim,'chest',i===0?light:alloy,detail?7:4);
        }
      }
    }
  }
  for(const s of sides){
    const x=s*hip,ax=s*arm,thigh='thigh'+s,calf='calf'+s,upper='arm'+s,fore='fore'+s,foot='foot'+s;
    const r=seat-hip;
    const leg=(p,t)=>{
      const y=p[1];p[0]+=x;
      if(!synthetic&&!worker&&(cut===10||cut===7)){
        const billow=cut===10?.057*smooth(.84-y,0,.64):.034*sin(PI*smooth(y,.11,.75));
        p[0]+=billow*(sin(t)+s*.62);p[2]+=billow*(cos(t)+.06*sin(11*t+6*y));
      }
      p[2]+=.012*exp(-(((y-.52)*14)**2))-.018*exp(-(((y-.34)*11)**2));
      p[4]=y>.71?thigh:calf;p[5]=y>.71?'hips':thigh;p[6]=y>.71?smooth(y,.818,.963):smooth(y,.458,.58);
      const wrinkle=.0027*cos(6*t+y*73)*exp(-(((y-.51)*12)**2));
      p[0]+=wrinkle*sin(t);p[2]+=wrinkle*cos(t);
    };
    loft([[.095,.042,.054],[.174,.048,.059],[.22,.049,.061],[.31,.059,.07],[.371,.063,.072],[.446,.051,.061],[.492,.056,.064],[.53,.056,.068],[.571,.061,.074],[.659,r*.85,r*1.01],[.761,r*.94,r*1.16],[.846,r,r*1.26],[.911,r,r*1.27],[.972,r*.79,r]],limb,pants,calf,fabric,leg);
    if(worker||synthetic){
      for(const [y0,y1,w,d] of [[.14,.454,.068,.084],[.577,.827,r*.96,r*1.26]]){
        const span=y1-y0;
        loft([[y0,w*.76,d*.78],[y0+.013,w*.88,d*.85],[y0+span*.54,w,d],[y1-.022,w*.97,d*.947],[y1,w*.82,d*.8]],limb,worker?trim:skin,calf,worker?alloy:shell,leg);
      }
      oval(x,.519,.067,.056,.08,.028,mantle,calf,shell,limb,7);
      oval(x+s*.061,.518,.009,.012,.041,.042,trim,calf,alloy,limb,6);
      if(worker){
        tube([[x+s*.083,.546,.009],[x+s*.101,.802,-.013]],.014,silver,thigh,alloy,limb);
        tube([[x+s*.073,.51,0],[x+s*.083,.329,-.031],[x+s*.061,.157,-.024]],.014,graphite,calf,alloy,limb);
      }
    }
    const toe=p=>{p[5]='toe'+s;p[6]=smooth(p[2],.101,.159);};
    loft([[.004,.002,.003,x,.052],[.004,.054,.144,x,.064],[.018,.059,.149,x,.064],[.032,.059,.151,x,.064],[.038,.057,.149,x,.064]],limb,carbon,foot,rib,toe);
    loft([[.034,.057,.149,x,.064],[.047,.059,.149,x,.064],[.068,.057,.138,x,.057],[.097,.052,.104,x,.025],[.122,.051,.076,x,.001],[.162,.054,.067,x,-.003],[.172,.049,.06,x,-.003]],limb,synthetic?mantle:top,foot,synthetic?shell:alloy,toe);
    loft([[.103,.051,.09,x,.014],[.119,.053,.078,x,.007]],limb,trim,foot,alloy,toe);
    const w=.043+.009*mass+.01*b.muscle;
    const armFit=(p,t)=>{
      const y=p[1];
      if(p[7]===0&&y>1.245&&(cut===4||cut===5||cut===13)){
        // Keep the upper arm inside its fitted lining, including when the
        // sleeve and clavicle rotate in opposite directions during a sip.
        const tuck=1-.225*smooth(y,1.245,1.365);
        p[0]*=tuck;p[2]*=tuck;
        if(y>1.315){p[3]=cut===13?mantle:top;p[7]=fabric;}
      }
      if(tailored){
        // Round off the head of the humerus under the sleeve. Keep the
        // joint and wrist centres unchanged, so the hand targets still fit.
        const shoulder=smooth(y,1.185,1.41);
        p[0]*=1-.124*shoulder;p[2]*=1-.133*shoulder;
        p[0]-=s*.008*shoulder;
        p[1]-=(fitted?.024:.012)*smooth(y,1.355,1.47);
        if(p[7]===silk||p[7]===1||p[7]===hide)p[9]+=10;
      }
      p[0]+=ax-s*.037*smooth(y,1.408,1.479);p[2]-=.012*exp(-(((y-1.145)*8)**2));
      if(y<1.251){p[4]=fore;p[5]=upper;p[6]=smooth(y,1.08,1.207);}
      else {p[4]=upper;p[5]='clavicle'+s;p[6]=smooth(y,1.372,1.49)*(.53-.39*s*sin(t));}
      p[1]-=.01*smooth(y,1.411,1.47);
    };
    const augment=!synthetic&&cut===9&&s===1;
    const bare=!synthetic&&(cut===2||cut===4||cut===5||cut===13);
    const sleeve=!synthetic&&[1,3,6,8,10,12,14].includes(cut);
    const underarm=[[.87,.023,.029],[.902,.027,.034],[1.013,.039,.046],[1.087,.046,.051],[1.142,.039,.043],[1.192,w*.89,w],[1.307,w,w*1.12],[1.388,w,w*1.14],[1.434,w*.9,w*.94],[1.462,w*.58,w*.63],[1.471,.006,.006]];
    // The top of the undersuit ends inside the sewn sleeve. A second
    // full-length shoulder would punch through as the elbow swings forward.
    if(fitted&&(synthetic||sash))underarm.splice(6,5,[1.233,0,0]);
    loft(underarm,tailored&&!bare&&!augment?10:limb,augment?trim:bare?skin:pants,upper,augment?alloy:bare?0:rib,armFit);
    const d=cut===6?.026:cut===7?.004:.01;
    if(sleeve){
      const bell=cut===6||cut===10||cut===14,edge=bell?.089:cut===8?.069:.042;
      const h=bell?.982:.908;
      const cuff=tailored?[[h+.018,edge-.008,edge],[h+.002,edge-.009,edge],[h-.001,edge-.007,edge+.003],
        [h-.001,edge-.001,edge+.008],[h+.002,edge+.001,edge+.01],[h+.006,edge,edge+.009]]:
        [[h,edge-.009,edge],[h,edge,edge+.009]];
      loft([...cuff,[h+.014,edge+.002,edge+.011],
        [1.018,edge*.58+.032,edge*.58+.038],[1.089,.069,.078],[1.147,w+.018,w+.021],
        [1.211,w+.016,w+.018],[1.314,w+.022,w+.027],[1.409,w+.018,w+.029],[1.459,w*.78,w*.86],[1.47,.006,.007]],
        bell||coat?16:limb,cut===1||cut===6?mantle:top,upper,fabric,(p,t,j)=>{
          armFit(p,t);
          if(tailored&&j<3){p[3]=pants;p[8]=.43;}
          else if(j<cuff.length)p[3]=trim;
          if(j<cuff.length+2)p[0]+=s*(edge-.04)*.61;
          p[1]+=bell?.021*cos(t)*(1-smooth(j,cuff.length-2,cuff.length+1)):0;
        });
    }else if(!fitted&&!augment&&cut!==2&&cut!==9&&cut!==13){
      const cuffWidth=w+d;
      // Roll the lining up into the short sleeve. Both trim boundaries
      // are part of the loft, including when the arm is above the head.
      const cuff=tailored?[
        [1.199,cuffWidth-.006,cuffWidth-.003],[1.188,cuffWidth-.006,cuffWidth-.003],
        [1.184,cuffWidth-.004,cuffWidth],[1.185,cuffWidth,cuffWidth+.003],
        [1.188,cuffWidth+.002,cuffWidth+.005],[1.191,cuffWidth+.002,cuffWidth+.005],
        [1.194,cuffWidth+.001,cuffWidth+.004],[1.202,cuffWidth+.004,cuffWidth+.006]
      ]:[[1.185,cuffWidth,cuffWidth+.003],[1.202,cuffWidth+.004,cuffWidth+.006]];
      loft([...cuff,[1.3,w+d,w+d+.005],[1.39,w+d+.004,w+d+.008],
        [1.433,w+d,w+d+.002],[1.46,w*.72,w*.78],[1.474,0,0]],
        tailored?14:limb,synthetic?mantle:top,upper,synthetic?(tailored?silk:shell):fabric,(p,t,j)=>{
          armFit(p,t);
          if(tailored){
            if(j<3){p[3]=pants;p[8]=.43;}
            if(j===4||j===5){p[3]=trim;p[8]=.83;}
          }
        });
    }
    if(detail&&!synthetic&&!sleeve&&!augment&&!bare){
      loft([[.932,.036,.042],[.939,.037,.043]],limb,trim,fore,alloy,armFit);
    }
    if((!bare||worker)&&!sleeve){
      loft([[.912,.03,.036],[.919,.033,.039],[1.016,.048,.053],[1.086,.051,.056],[1.1,.045,.052]],limb,synthetic?skin:worker||augment?trim:top,fore,synthetic||worker||augment?shell:fabric,armFit);
    }
    if(augment){
      for(const y of [1.037,1.078,1.243,1.306,1.352]){
        const r=y>1.15?w+.008:.053;
        loft([[y-.011,r,r+.005],[y,r+.005,r+.01],[y+.005,r,r+.005]],limb,mantle,upper,shell,armFit);
      }
      tube([[ax+s*(w+.004),1.355,0],[ax+s*(w+.008),1.263,0],[ax+s*.054,1.193,0]],.005,signal,upper,light,5);
    }
    if(worker||synthetic||augment){
      oval(ax+s*.043,1.151,-.009,.019,.041,.041,trim,fore,alloy,limb,7);
      tube([[ax+s*.047,1.148,-.008],[ax+s*.059,1.089,-.006],[ax+s*.039,.944,.003]],.009,graphite,fore,alloy,7);
      for(const y of [.887,.899,.914])loft([[y,.032,.038],[y+.005,.033,.038]],limb,y===.899?signal:trim,fore,y===.899?light:alloy,armFit);
    }else if(s===-1)loft([[.91,.033,.039],[.915,.036,.041],[.927,.035,.041],[.931,.033,.04]],limb,trim,fore,alloy,armFit);
    if(synthetic||augment)mechanicalHand(g,augment?{...b,skin:trim,warden:true}:b,s,ax);else handGeometry(g,b,s,ax);
    if(detail)oval(ax,.737,.03,.0031,.0022,.004,signal,'digit'+s+'_02',light,7,4);
  }
  // Personal display hidden by the same joint used for voice calls.
  loft([[1.551,.002,.027,-.092,.026],[1.554,.005,.034,-.092,.026],[1.684,.005,.034,-.092,.026],[1.687,.002,.027,-.092,.026]],8,graphite,'handset',glass);
}
