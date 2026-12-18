import {styleForEra,smartWardrobe} from './weave.js';
import {identity} from './anatomy.js';
import {handGeometry} from './hands.js';
import {accessories} from './accessories.js';
import {portrait} from './portrait.js';
import * as T from 'three';
import {rig, tailor, shadowLOD, sides, mix, smooth, clamp, tau} from './rig.js';

export function person(game,o) {
  const seed=o.seed??1, random=game.rng('human:'+seed), hero=o.role==='player';
  const pick=arr=>arr[Math.floor(random()*arr.length)];
  const f=hero || (o.sex!=null ? ['female','f','woman'].includes(String(o.sex).toLowerCase()) : random()<.49);
  const age=hero?29:clamp(o.age??Math.round(21+random()**1.7*50),19,90);
  const mass=hero?.34:clamp(o.weight??random(),0,1), muscle=hero?.38:clamp(o.muscle??random(),0,1);
  const style=hero?'floral':o.role==='police'?'police':String(o.outfit||pick(f?['sundress','tee','tank','polo','shorts','floral','breton','skirt']:['shorts','tee','polo','hoodie','floral','suit','breton','camp']));
  const outfit=style.toLowerCase(), uniform=outfit==='police', suit=outfit==='suit';
  const cap=uniform||outfit==='construction'||outfit==='cap'||!hero&&!o.hair&&!f&&seed%7===2;
  const shades=o.sunglasses??(!hero&&(seed%5===1||uniform));
  const bag=o.bag??(!hero&&!uniform&&!cap&&seed%11===4);
  const skin=hero?0xbb846b:pick([0xe0aa84,0x8a4f35,0xbd7955,0xd6956d,0x713e2c,0xf0bf9e,0xaa6447,0x553125]);
  const hair=hero?0x261716:age>73?0x998f85:age>58&&random()>.4?0x82766c:pick([0x211918,0x37211a,0x6a4128,0x151516,0x342524,0x684631]);
  const dye=pick([0x598d83,0xc68060,0x303b47,0x963d32,0xd6b46b,0xede3cb,0x677692,0x8b5059,0x36858e,0x97a9b4,0xb999a8]);
  const top=hero?0x99432c:uniform?0x304055:suit?0x363944:outfit==='construction'?0xe6a52e:dye;
  const pants=hero?0x415b72:uniform?0x202c40:suit?top:pick([0xb09b7d,0x363545,0x516174,0x443d39,0x334556,0x817662,0xe0d7c5]);
  const bulk=smooth(mass,.46,1),hip=(f?.092:.086)+.014*mass+.005*bulk;
  const arm=(f?.164:.184)+mass*.024+muscle*.016+bulk*.024;
  const height=hero?1.712:clamp(o.height??((f?1.51:1.605)+random()*.345+muscle*.038-.034*bulk),1.49,2.09);
  const beard=!f&&(o.beard??pick(['stubble','trim','full','stubble',null,null]));
  const cut=hero?'bun':cap?'buzz':o.hair||pick(f?['bun','ponytail','long','curly','braids']:
    age>51?['bald','receding','buzz','receding','short']:['short','curly','buzz','fade','fade','receding']);
  const body={seed,random,pick,hero,cap,shades,bag,f,age,mass,muscle,skin,hair,top,pants,hip,arm,height,outfit,uniform,suit,
    style:cut,beard,
    face:hero?.41:o.faceShape??random(), shorts:/short|swim|beach/.test(outfit), skirt:/skirt|dress/.test(outfit),
    tank:/tank|swim|dress/.test(outfit), long:/hood|suit/.test(outfit)};
  styleForEra(body,o);
  body.shape=identity(game,body,o.features);
  return body;
}

export function tailoredGeometry(body,detail,sk=rig(body)) {
  const g=tailor(sk,detail,true);
  if(body.heritage)clothes(g,body);else smartWardrobe(g,body);
  portrait(g,body);
  return g.finish();
}

export function model(body,material,detail,prepared) {
  const sk=rig(body),geometry=prepared??tailoredGeometry(body,detail,sk);
  const mesh=new T.SkinnedMesh(geometry,geometry.groups.length?[material,material.gauze||material]:material);
  mesh.add(sk.map.hips); mesh.bind(sk.skeleton,new T.Matrix4());
  mesh.boundingSphere=mesh.geometry.boundingSphere.clone();
  shadowLOD(mesh);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData.shadow='both';
  mesh.name='Tailored figure';
  return {mesh,...sk};
}

function clothes(g,b) {
  const {f,hip,arm,mass,muscle,skin,top,pants,shorts,skirt,tank,long}=b;
  const {loft,oval,tube,patch,detail}=g, n=detail?28:10;
  const bulk=smooth(mass,.46,1);
  const waist=(f?.109:.139)+.055*mass+.043*bulk, chest=(f?.152:.168)+.03*mass+.018*muscle+.018*bulk;
  const seat=hip+(f?.088:.082)+.022*mass+.012*bulk, depth=.095+.042*mass+.017*bulk;
  const sleeve=(f?.04:.044)+muscle*.012+mass*.008+bulk*.005;
  const open=/floral|polo|police|suit|camp/.test(b.outfit);
  const kind=b.outfit==='floral'?4:b.outfit==='breton'?13:b.outfit==='camp'?14:1;
  const hem=b.hero?.985:long?.938:skirt?1.023:b.uniform?1.012:.969;
  const looseness=b.uniform?.38:tank?.34:long?1.24:b.hero?.94:1;
  const shirt=[[hem+.008,waist+.014,depth+.016,0,0,.49],
    [hem-.001,waist+.032,depth+.028,0,0,.65],[hem,waist+.035,depth+.031,0,0,.88],
    [hem+.006,waist+.035,depth+.031],[hem+.011,waist+.033,depth+.029,0,0,.79],
    [hem+.014,waist+.034,depth+.03],[1.047,waist+.028,depth+.022],
    [1.079,waist+.021,depth+.016],[1.103,waist+.016,depth+.009],
    [1.136,waist+.011,depth+.005],[1.171,waist+.012,depth+.006],
    [1.202,mix(waist,chest,.41)+.008,depth+.007],[1.238,chest-.007,depth+.009],
    [1.274,chest-.003,depth+.011],[1.306,chest+.002,depth+.013],[1.344,chest+.007,depth+.012],
    [1.384,chest+.005,depth+.005],[1.412,arm+.01,depth-.006],[1.432,arm+.005,.091],
    [1.452,arm-.019,.083],[1.467,arm-.052,.074],[1.484,.103,.063],[1.497,.062,.056],[1.499,.044,.046]];
  function drape(p,t) {
    const y=p[1],x=p[0],front=Math.max(0,Math.cos(t));
    const shoulder=smooth(y,1.345,1.457)*smooth(Math.abs(x),.069,arm+.026);
    p[1]-=(.016+bulk*.009)*shoulder;
    if(y>1.11){p[4]='spine';p[5]='chest';p[6]=smooth(y,1.11,1.36);}
    else {p[4]='hips';p[5]='spine';p[6]=smooth(y,.98,1.14);}
    if(f) p[2]+=.039*Math.exp(-(((y-1.302)*16)**2+((Math.abs(x)-.06)*14)**2))*front;
    const bunch=1-smooth(y,1.025,1.24)+.38*smooth(y,1.35,1.42);
    const drapery=1-smooth(y,1.09,1.33);
    const hanging=looseness*drapery*(.007+.0042*Math.sin(10*t+2*y)+.003*Math.sin(15*t-6*y));
    const fold=hanging+.0057*bunch*Math.sin(74*y+1.86*Math.sin(3*t+1.2)+t*2)+.0025*Math.sin(13*t+2*Math.sin(14*y));
    p[2]+=front*(.037*bulk*Math.exp(-(((y-1.103)*7.3)**2))+.011*looseness*drapery);
    p[0]+=fold*Math.sin(t);p[2]+=fold*Math.cos(t);
    if(y<1.1){
      const ease=1-smooth(y,hem,1.093);
      const flare=(f?.021:.008)*(1-bulk)+(skirt?.004:0);
      p[0]+=ease*flare*Math.sin(t);
      p[2]+=ease*(skirt?.017:f?.009:.003)*Math.cos(t);
      p[1]+=ease*(.019*Math.sin(t)**2+.009*Math.sin(t+.35)+.004*Math.cos(4*t-.27));
    }
    p[8]*=1+(fold-.007*drapery)*12;
    p[10]=(y-.85)*1.4;
  }
  loft(shirt,n+8,top,'chest',kind,(p,t)=>{
    drape(p,t);
    if(open||tank) {
      const cutout=(1-smooth(Math.abs(t),tank?.51:.31,1.17))*smooth(p[1],1.353,1.44);
      p[2]-=cutout*.034;
    }
  });
  function at(x,y,extra=0) {
    let i=1;
    while(shirt[i][0]<y&&i<shirt.length-1)i++;
    const a=shirt[i-1],b=shirt[i],t=clamp((y-a[0])/(b[0]-a[0]),0,1);
    const alpha=Math.asin(clamp(x/mix(a[1],b[1],t),-.99,.99));
    const p=[x,y,mix(a[2],b[2],t)*Math.cos(alpha)+extra,skin,'chest','chest',0,0,1];
    drape(p,alpha);return p;
  }
  // Trapezius and neck taper toward the jaw. Roll the front surface over
  // the two sternocleidomastoid tendons and the clavicle attachments.
  const neck=(f?.0385:.047)+.007*bulk;
  const throat=[
    [1.336,.042,.088],[1.358,.045,.123],[1.378,.052,.126],[1.404,.065,.119],
    [1.423,.071,.108],[1.445,.076,.096],[1.46,.075,.085],[1.475,.069,.074],
    [1.487,neck+.026,.066],[1.498,neck+.012,.059],[1.507,neck+.006,.054],[1.516,neck+.002,.049],
    [1.525,neck,.048],[1.536,neck,.047],[1.548,neck+.001,.048,0,.002,.82],[1.56,neck+.003,.049,0,.004,.64],[1.581,neck+.004,.051,0,.002,.63],
    [1.63,neck+.006,.055,0,-.007,.62]];
  for(const row of throat){
    if(row[0]<=1.445){
      row[2]=at(0,row[0])[2]+(row[0]<1.35?-.016:.003);
    }
  }
  function contour(p,t){
    const y=p[1];
    p[4]='chest';p[5]='neck';p[6]=smooth(y,1.44,1.53);
    const ridge=Math.exp(-(((Math.abs(t)-(.37+8.2*(y-1.49)))*4.2)**2));
    const sternum=.0049*Math.exp(-(((y-1.455-Math.abs(p[0])*.27)*146)**2));
    const muscle=smooth(y,1.448,1.503)*(1-smooth(y,1.556,1.603));
    p[2]+=.0047*ridge*muscle+sternum-.0034*Math.exp(-(((y-1.481)*60)**2+((p[0])*.105e3)**2));
    p[0]+=.0026*Math.sin(t)*ridge*muscle;
    p[8]*=1-.12*muscle*(1-ridge);
    if(p[2]<0)p[2]*=mix(.39,.963,smooth(y,1.441,1.498));
    p[8]*=.91+.07*ridge;
    if(b.suit&&y<1.468)p[3]=0xe2dbca;
  }
  loft(open||tank?throat:throat.slice(7),detail?52:14,skin,'neck',0,contour);
  function bib(x,y){
    let i=1;
    while(i<throat.length-1&&throat[i][0]<y)i++;
    const a=throat[i-1],b=throat[i],t=(y-a[0])/(b[0]-a[0]);
    const angle=Math.asin(clamp(x/mix(a[1],b[1],t),-.99,.99));
    const p=[x,y,mix(a[2],b[2],t)*Math.cos(angle),skin,'chest','neck',0,0,1];
    contour(p,angle);
    return p;
  }
  if(open||tank){
    if(open)for(const s of sides){
      const lapel=(u,v)=>{
        const x=mix(.002+v*.042,.099-.023*v,u), y=1.354+.153*v+.039*u-.059*u*v;
        const p=at(x*s,y,.008+.008*Math.sin(u*Math.PI));
        if(y>1.46)p[2]=mix(p[2],.054-.018*u,smooth(y,1.46,1.507));
        p[2]=Math.max(p[2],bib(x*s,y)[2]+.004);
        p[5]='neck';p[6]=smooth(y,1.44,1.53)*.83;
        p[3]=top;p[7]=1;p[8]=.74+.29*u;p[9]=u;p[10]=v;return p;
      };
      patch(7,12,lapel,false,s<0);
      // Turn over the plies at each visible edge. Rolled ridges stand proud
      // of the topstitching so they remain visible at grazing angles.
      for(let edge=0;edge<3;edge++)patch(detail?15:6,detail?4:1,(u,v)=>{
        const p=edge===0?lapel(0,u):edge===1?lapel(1,u):lapel(u,0);
        p[2]-=.0042*v;p[0]+=s*(edge===0?-1:1)*.00127*Math.sin(v*Math.PI);
        p[8]*=.97-.4*v;return p;
      });
      if(detail)patch(16,2,(u,v)=>{
        const p=lapel(u,.016+v*.007);
        p[2]+=.00067;p[8]*=.94+.38*Math.sin(Math.PI*v);return p;
      });
    }
    if(open){
      // Roll the collar around the nape and hide the cut ends under the lapels.
      patch(detail?36:15,5,(u,v)=>{
        const a=mix(.79,tau-.79,u),radius=neck+.018-.005*v;
        return [radius*Math.sin(a),1.481+.026*v-.004*Math.cos(a),(.064-.006*v)*Math.cos(a),
          top,'chest','neck',.57+.26*v,1,.68+.26*v];
      });
    }
    if(b.hero) {
      const chain=[];
      for(let i=-24;i<=24;i++){
        const q=i/18;
        if(Math.abs(q)>1){
          const a=.78+(Math.abs(q)-1)*2.53;
          chain.push([Math.sign(q)*.056*Math.sin(a),1.5+.008*Math.sin(a-.78),.062*Math.cos(a)]);
          continue;
        }
        const y=1.4+.1*Math.pow(Math.abs(q),1.26);
        const p=bib(.039*q,y).slice(0,3);
        p[2]+=.0025;chain.push(p);
      }
      tube(chain,.00122,0xe3b257,'chest',6,6,p=>{
        p[5]='neck';p[6]=smooth(p[1],1.44,1.53);
      });
      oval(0,1.396,chain[24][2]+.004,.006,.008,.002,0xe7ae54,'chest',6,12,6);
    }
  }
  if(open) {
    const placket=(u,v)=>{
      const p=at((u-.51)*.022,mix(hem+.004,1.359,v),.003);
      p[3]=top;p[7]=1;p[8]=.7+.34*Math.sin(u*Math.PI);p[9]=u;p[10]=v;return p;
    };
    patch(6,18,placket);
    for(const s of sides)patch(detail?22:8,detail?4:1,(u,v)=>{
      const p=placket(.5+s*.5,u);
      p[2]-=.006*v;p[0]+=.0011*s*Math.sin(Math.PI*v);p[8]*=.96-.5*v;return p;
    });
    if(detail)for(const s of sides)patch(2,20,(u,v)=>{
      const p=placket(.5+s*(.388+.037*u),v);
      p[2]+=.00046;p[8]*=1+.29*Math.sin(u*Math.PI);return p;
    });
    for(let j=0;j<5;j++){
      const y=1.343-j*.068,p=at(0,y),z=p[2];
      const bind=q=>{q[5]=p[5];q[6]=p[6];};
      oval(0,y,z+.006,.0056,.0056,.0026,b.suit?0x3f3428:0xd5ac77,p[4],6,detail?12:8,4,bind);
      if(detail)for(const s of sides)oval(.00165*s,y,z+.0081,.00072,.00072,.00039,0x422718,p[4],1,5,3,bind);
    }
  }
  accessories(g,b,at,shirt,drape);
  if(skirt){
    const hem=[[.608,seat+.069,.188],[.611,seat+.077,.204],[.625,seat+.077,.204],
      [.725,seat+.056,.195],[.814,seat+.039,.182],[.884,seat+.025,.162],
      [.939,seat+.012,depth+.03],[1.065,waist+.017,depth+.008]];
    loft(hem,detail?32:16,top,'hips',1,(p,t,j,v)=>{
      const wave=.008*Math.sin(11*t+v*2)*(1-v);
      p[0]+=wave*Math.sin(t);p[2]+=wave*Math.cos(t);
      // Share the lower panel between the two thigh joints. The hem follows
      // the leading knee and the yoke stays anchored to the pelvis.
      if(p[1]<.79){p[4]='thigh-1';p[5]='thigh1';p[6]=smooth(p[0],-.083,.083);}
      else {p[5]=p[0]<0?'thigh-1':'thigh1';p[6]=1-smooth(p[1],.764,.937);}
      if(j<2)p[8]*=.74;
    });
  }
  for(const s of sides) {
    const x=s*hip, thigh='thigh'+s, calf='calf'+s, foot='foot'+s;
    const r=seat-hip, bare=shorts||skirt;
    const legRows=[[.079,.042,.05],[.116,.044,.055],[.158,.043,.05],[.226,.044,.053],[.315,.059,.073],[.365,.063,.074],[.42,.058,.065],[.483,.052,.057],[.523,.058,.065],[.56,.061,.067],[.618,r*.78,r*.93],[.725,r*.92,r*1.1],[.825,r,r*1.28],[.871,r,r*1.25],[.929,r*.86,r*1.09],[.963,r*.74,r*.88]];
    function legs(p,t,j,v) {
      const y=p[1]; p[0]+=x;
      p[2]+=-.018*Math.exp(-(((y-.34)*11)**2))+.012*Math.exp(-(((y-.52)*15)**2))-.011*smooth(y,.8,.93);
      if(y>.7){p[4]=thigh;p[5]='hips';p[6]=smooth(y,.807,.965);}
      else {p[4]=calf;p[5]=thigh;p[6]=smooth(y,.46,.58);}
      p[10]=y;
    }
    // Join a pair of elliptical pant legs into one waist. Fold the hidden
    // inside edge into the sagittal plane instead of overlapping a hip shell.
    const upperLeg=[[.825,r,r*1.24],[.858,r,r*1.29],[.886,r,r*1.32],[.93,r,r*1.3],[.97,r,r*1.24],[1.011,r,r],[1.045,r,r],[1.062,r,r]];
    function trouser(p,t,j,v) {
      legs(p,t,j,v);
      const y=p[1],q=Math.sin(t)*s,join=smooth(y,.774,.923);
      if(join){
        const w=mix(seat,waist+.017,smooth(y,.945,1.068));
        const a=clamp((q+.44)/1.44,0,1);
        const arc=Math.sqrt(1-a*a)*Math.sign(Math.cos(t))*smooth(q,-1,-.44);
        const z=arc*(depth+.019+.012*smooth(-Math.cos(t),0,.6)-.024*smooth(y,.927,1.05))-.009;
        p[0]=mix(p[0],s*a*w,join);p[2]=mix(p[2],z,join);
        if(q<-.42)p[8]*=1-join*.15;
      }
      const stack=Math.exp(-(((y-.169)*16)**2)),pinch=Math.exp(-(((y-.489)*18)**2));
      const bunch=pinch+1.31*stack+.36*Math.exp(-(((y-.816)*11)**2));
      const wave=148*y+1.7*s+2.6*Math.sin(t+3*y);
      const fold=bunch*(.0044*Math.sin(wave)+.0022*Math.cos(wave*1.7+1.5*Math.sin(2*t)));
      if(!shorts&&y<.67){
        const drape=1-smooth(y,.49,.67),wide=(.006+.007*bulk)*drape;
        p[0]+=(wide+.003*pinch)*Math.sin(t);
        p[2]+=(wide+.004*pinch)*Math.cos(t);
        p[1]+=(.009*Math.cos(t)+.004*Math.cos(3*t+.25*s))*(1-smooth(y,.125,.215));
      }
      if(y<.82){p[0]+=Math.sin(t)*fold;p[2]+=Math.cos(t)*fold;}
      p[8]*=1+fold*31;
    }
    if(bare) {
      const visible=legRows.slice(0,11);
      // Taper the hidden part inside the trouser cuff or skirt lining.
      visible.push([.664,r*.69,r*.77],[.708,r*.42,r*.5],[.72,0,0]);
      loft(visible,n,skin,thigh,0,legs);
    }
    if(!skirt) {
      const lower=shorts?[[.601,r*.91,r],[.605,r,r*1.18],[.617,r,r*1.2],[.779,r*1.05,r*1.28]]:[
        [.136,.045,.055,0,0,.52],[.116,.052,.063,0,0,.59],[.116,.057,.069,0,0,.81],
        [.121,.058,.07],[.128,.056,.069],[.137,.058,.07],[.152,.055,.066],
        [.166,.057,.067],[.184,.054,.065],[.24,.052,.061],[.311,.059,.073],
        [.365,.061,.073],[.42,.059,.066],[.483,.055,.062],[.523,.058,.066],
        [.56,.063,.071],[.618,r*.794,r*.946],[.725,r*.927,r*1.105]];
      const cut=[...lower,...upperLeg];
      if(detail&&!shorts){
        // Ease in closely spaced rings at the compressed knee, ankle and hip.
        for(let k=cut.length-1;k>0;k--){
          const lo=cut[k-1],hi=cut[k],y=lo[0];
          if(y>.87||y>.24&&y<.41)continue;
          const steps=Math.ceil((hi[0]-y)/.009);
          for(let i=steps-1;i>=1;i--)cut.splice(k,0,lo.map((x,j)=>mix(x,hi[j],i/steps)));
        }
      }
      loft(cut,n,pants,thigh,shorts||b.suit||b.uniform?1:2,trouser);
    }
    const ax=s*arm, upper='arm'+s, fore='fore'+s, hand='hand'+s;
    function arms(p,t) {
      const y=p[1];
      p[0]+=ax-s*.035*smooth(y,1.413,1.48); p[2]-=.018*Math.exp(-(((y-1.145)*8)**2));
      if(y>1.255) {p[4]=upper;p[5]='clavicle'+s;p[6]=smooth(y,1.384,1.503)*(.55-.4*s*Math.sin(t));}
      else if(y>.97) {p[4]=fore;p[5]=upper;p[6]=smooth(y,1.09,1.213);}
      else {p[4]=hand;p[5]=fore;p[6]=smooth(y,.86,.916);}
      p[10]=(y-.89)*1.7;
    }
    const a=sleeve;
    const rows=[[.873,.023,.03],[.927,.03,.036],[1.012,.039,.046],[1.083,.046,.051],[1.14,.039,.043],[1.198,a*.87,a],[1.29,a,a*1.13],[1.373,a,a*1.16],[1.398,a*1.03,a*1.14],[1.419,a,a*1.07],[1.435,a*.93,a],[1.446,a*.83,a*.92],[1.455,a*.68,a*.79],[1.46,a*.53,a*.67],[1.465,a*.38,a*.47],[1.468,.0001,.0001]];
    if(b.hero)rows[0]=[.901,.024,.03];
    if(!long) loft(tank?rows:rows.slice(0,7),n,skin,upper,0,(p,t)=>{
      arms(p,t);
      if(tank)p[1]-=.014*smooth(p[1],1.36,1.465);
    });
    if(!tank){
      const sleeveRows=rows.slice(long?0:5).map(([y,w,d])=>{
        const ease=(long?.011:.009)*(1-smooth(y,1.19,1.41));
        return [y,w+.009+ease,d+.011+ease];
      });
      const [y,w,d]=sleeveRows[0];
      if(!detail)sleeveRows.splice(-4,2);
      if(!long)sleeveRows.splice(1,0,[y+.047,w+.005,d+.004],[y+.068,w+.001,d+.002]);
      sleeveRows.unshift([y+.014,w-.026,d-.026,0,0,.4],[y+.004,w-.007,d-.007,0,0,.49],[y-.002,w-.001,d-.001,0,0,.76]);
      sleeveRows.push([1.469,0,0]);
      loft(sleeveRows,n,top,upper,kind,(p,t)=>{
        arms(p,t);
        // The sleeve crown is gathered into the sloping shoulder seam.
        const crown=smooth(p[1],1.381,1.46);
        p[1]-=(.015+.009*bulk+.005*s*Math.sin(t))*crown;
        p[0]-=s*.004*crown;
        if(p[1]<y+.01)p[8]*=.79;
        const pinch=.0041*Math.sin(6*t+p[1]*43)*smooth(p[1],y+.018,y+.066)*(1-crown);
        p[0]+=pinch*Math.sin(t);p[2]+=pinch*Math.cos(t);p[8]*=.96+pinch*29;
        p[9]*=.48;
      });
      if(!long)loft([[y-.001,w-.004,d-.004,0,0,.49],[y-.002,w+.002,d+.002,0,0,.74],[y+.001,w+.003,d+.003],[y+.021,w+.005,d+.005],[y+.024,w+.003,d+.003,0,0,.81],[y+.026,w,d]],n,top,upper,1,arms);
    }
    handGeometry(g,b,s,ax);
    if(b.hero||b.suit||b.uniform){
      const band=b.hero?0xba8540:0x29232a;
      if(s===1){
        loft([[.912,.031,.037],[.916,.033,.039],[.936,.034,.04],[.939,.032,.038]],n,band,fore,6,arms);
        oval(ax+.033,.925,-.001,.006,.021,.021,0xd2ae71,fore,6);
        oval(ax+.038,.925,-.001,.003,.017,.017,0x193536,fore,6);
      }else if(b.hero)for(const y of [.905,.914,.92]){
        loft([[y,.032,.038],[y+.002,.033,.039],[y+.004,.032,.038]],n,0xe0ad59,fore,6,arms);
      }
    }
    const bendToe=p=>{p[5]='toe'+s;p[6]=smooth(p[2],.101,.159);};
    if(/swim|beach/.test(b.outfit)){
      loft([[.003,0,0,x,.058],[.004,.054,.143,x,.06],[.02,.055,.144,x,.06]],n,0x4e3a32,foot,1,bendToe);
      loft([[.018,.052,.136,x,.056],[.041,.052,.129,x,.051],[.067,.044,.086,x,.011],[.1,.041,.058,x,0]],n,skin,foot,0,bendToe);
      for(let j=0;j<5;j++){
        const w=.012-.0012*j;
        oval(x+s*(j-2)*.019,.035,.186-.002*j*j,w,.012,.017,skin,'toe'+s,0,7,4);
      }
      for(const z of [.047,.114])patch(10,2,(u,v)=>{
        const t=(u-.5)*Math.PI;
        const p=[x+.055*Math.sin(t),.017+(.084-z*.31)*Math.cos(t),z+v*.028,
          0x55372b,foot,foot,0,1,.89+.11*v];
        bendToe(p);return p;
      },false,true);
      continue;
    }
    if(!b.hero&&!b.uniform&&!b.suit&&(b.outfit==='camp'||b.seed%4===1)&&s<0){
      loft([[.913,.031,.037],[.916,.033,.039],[.931,.034,.04],[.934,.032,.038]],n,0x513628,fore,1,arms);
      for(const y of [.917,.929])loft([[y,.035,.041],[y+.002,.035,.041]],n,0xc2a581,fore,6,arms);
    }
    const shoe=b.uniform||b.suit?0x25232a:b.seed%4===0?0x3b4e5b:0xd8cfbc, sole=b.uniform||b.suit?0x24242a:0xe5dcca;
    loft([[.004,.0001,.0001,x,.066,.5],[.004,.048,.136,x,.066,.55],[.013,.056,.146,x,.066],[.036,.057,.15,x,.066],[.042,.056,.149,x,.066]],n,sole,foot,1,bendToe);
    loft([[.038,.056,.149,x,.066],[.056,.056,.148,x,.066],[.071,.055,.135,x,.055],[.09,.053,.105,x,.025],[.115,.051,.076,x,.001],[.133,.05,.065,x,-.004],[.138,.042,.058,x,-.003,.64],[.129,.031,.042,x,-.002,.4]],n,shoe,foot,1,(p,t)=>{
      const k=Math.sin(t);
      bendToe(p);
      p[0]+=.011*k*Math.abs(Math.cos(t));
    });
    if(detail||b.hero){
      loft([[.025,.057,.151,x,.066],[.029,.057,.151,x,.066]],n,b.uniform?0x14161d:0x96765c,foot,1,bendToe);
      patch(10,12,(u,v)=>{
        const t=u*2-1;
        return [x+.03*t,.136-.05*v-.009*t*t,.042+.104*v,shoe,foot,foot,0,1,.55+.14*Math.cos(t)];
      },false,true);
      for(let j=0;j<6;j++){
        const z=.065+j*.0135,y=.1288-j*.00647;
        for(const h of [-1,1]){
          const path=[];
          for(let k=-4;k<=4;k++){
            const u=k/4;
            path.push([x+.026*u,y-.0036*h*u-.0105*u*u,z+.0079*h*u]);
          }
          tube(path,.00225,sole,foot,1,5);
        }
      }
    }
  }
}
