import {mix,sides,smooth,tau} from './rig.js';
import {silk,veil,hide,alloy,light} from './finishes.js';
const {cos,sin,PI,abs}=Math;
// World rather than spawn coordinates keep pooled residents and their
// vertex-animation substitutes in the same local palette.
export const dyeShader=`
  vec3 psDistrict(vec2 p){
    vec3 dye=mix(vec3(1.17,1.03,.83),vec3(.828,.992,1.249),smoothstep(-50.,25.,p.x));
    dye=mix(dye,vec3(1.08,.964,.818),smoothstep(84.,182.,p.y));
    dye=mix(dye,vec3(.82,1.09,1.19),smoothstep(468.,590.,p.x));
    return mix(dye,vec3(1.21,.958,.833),smoothstep(765.,871.,p.x));
  }`;
const colors=[
 [0x734338,0xc27c54,0x412e2b,0xb88e59,0xffcf91],
 [0xd1a255,0x553736,0x513e39,0xe0ba72,0xffce91],
 [0x505555,0xf1dec2,0x2f3437,0x96765c,0x93dcec],
 [0x344956,0xb45136,0x23333a,0xd29f78,0xffdc98],
 [0x885257,0xd7a8a1,0x422f44,0xcc9a70,0xffb4ae],
 [0x283d59,0x687ec2,0x1d2436,0xb9b5bb,0xbac9ff],
 [0x3c2e37,0x806075,0x261f2a,0xdaa481,0xffccd9],
 [0x817951,0x34382b,0x474139,0xc89c4c,0xffe487],
 [0x355853,0x98b6a2,0x172624,0xc5a572,0xa4fae1],
 [0x996c4a,0xe3dac4,0x634836,0xa4815c,0xffd3a1],
 [0x453f39,0xb4987f,0x23201d,0xd7b890,0xffcc91],
 [0x394557,0x65635d,0xc5b89f,0xa48461,0xc7d5f9],
 [0x474247,0xc99130,0x373339,0xa46547,0xffe383],
 [0x633236,0x9e3d3b,0x302629,0xcf9b73,0xffb393],
 [0x283839,0x819497,0x1c2c31,0xbf8a67,0x95f0ed],
 [0x412f27,0xa97f62,0x453632,0xcb975a,0xffd9a9]
];
// Gameplay uses regularly spaced seeds. Mix their high and low bits before
// selecting colour and cut independently. No shared random state with faces.
export function choices(b,o){
  let bits=(b.seed+305709)|0;
  bits=Math.imul(bits^bits>>>16,0x7feb352d);
  bits=Math.imul(bits^bits>>>15,0x846ca68b);
  bits^=bits>>>16;
  b.cut=b.hero?0:Math.abs(Math.trunc(o.cut??(bits>>>0)))%15;
  b.weave=b.hero||b.synthetic?silk:[2,7,8,9].includes(b.cut)?hide:[3,5,11,13,14].includes(b.cut)?silk:(bits>>>6)%3?1:silk;
  b.farCut=b.worker?0:[0,1,0,2,3,3,1,0,3,0,0,2,2,0,1][b.cut];
  return colors[Math.abs(o.dye??(bits>>>9))%colors.length];
}

// The same four profiles are reduced to a single moving outer layer in the
// distant vertex atlas. Nearer cloth bridges both thighs at the hip.
export function overgarment(g,b,waist,depth,seat,chest){
  const {cut,top,mantle,pants,trim,arm,signal}=b;
  const {patch,detail,oval,loft,tube}=g;
  const n=detail?72:24;
  function drop(style,length,sweep,offset,color,finish,asym,expand){
    const cape=style==='cape',tier=style==='tier',wrap=style==='wrap';
    const start=cape?1.432:tier?1.029:1.06;
    const cloth=(u,v)=>{
      const theta=PI+(u-.5)*sweep+offset+(wrap?.371:.061)*v;
      const s=sin(theta),c=cos(theta);
      const fold=sin(theta*15+v*1.81)+.43*sin(theta*31-v*3.8);
      const height=length+asym*sin(theta+1.38)+.033*cos(3*theta);
      const y=start-v*height;
      const shoulder=cape?1-smooth(v,.0,.32):0;
      const w=mix(waist+.02,seat+.036,smooth(1.067-y,0,.169));
      const pleat=(.003+.0067*v)*fold;
      const r=w+expand*v+pleat+(arm+.056-w)*shoulder;
      const d=depth+.02+.146*v+pleat+.014*shoulder;
      const bias=cape?-.072*v-.044*sin(PI*v):-.018*v;
      const p=[s*r,y,d*c+bias,color,cape?'chest':'hips','hips',0,finish,.904+.083*fold,u,v];
      p[12]=b.hip;
      if(cape)p[6]=smooth(v,.1,.72);
      if(y<.952&&!b.synthetic){
        // Crossfade the left and right drivers through the centreline.
        // Both sides settle into a shared side seam at the hip.
        const panel=c>0?1:-1;
        p[4]='hips';p[5]='hem-1_'+panel;
        p[6]=(.48+.35*abs(c))*smooth(abs(c),0,.61)*(1-smooth(y,.39,.952))*(cape?.67:1);
        const share=smooth(s,-.73,.73);
        if(share>0&&p[6]>0){p[13]='hem1_'+panel;p[14]=share;}
      }
      return p;
    };
    // Sew adjacent surfaces to exactly the same columns. A separate
    // floating strip intersects the coarser panels when the knees advance.
    // Keep the same control net for the long split panels at both
    // distances. Each of the fifteen pleats has at least three samples.
    const open=style==='coat'||style==='robe',shared=open&&length>.7;
    const cols=shared?48:!detail&&length>.7?36:n;
    const rows=shared?18:detail?32:length>.7?16:12;
    const inset=open?.028:0,span=1-2*inset;
    patch(cols,rows,(u,v)=>cloth(inset+u*span,v*.976),false,true);
    patch(cols,1,(u,v)=>{
      const p=cloth(inset+u*span,.976+.024*v);p[3]=trim;
      if(style==='robe'||cut===11){p[7]=light;p[3]=signal;p[8]=.76;}
      else p[7]=alloy;
      return p;
    },false,true);
    if(open)for(const edge of [0,1-inset]){
      patch(2,rows+1,(u,v,i,j)=>{
        const p=cloth(edge+u*inset,j===rows+1?1:.976*j/rows);
        p[3]=top;p[7]=hide;return p;
      },false,true);
    }
  }
  if(cut===1)drop('coat',.753,5.14,0,mantle,hide,.063,.042);
  if(cut===3)drop('cape',.949,3.74,.08,mantle,silk,.091,.124);
  if(cut===4){
    drop('tier',.564,tau,0,top,1,.096,.116);
    drop('tier',.362,tau,.13,mantle,silk,.063,.147);
    drop('wrap',.259,5.143,.544,mantle,veil,.065,.184);
  }
  if(cut===5)drop('wrap',.548,5.33,.49,mantle,1,.218,.062);
  if(cut===6)drop('robe',.857,5.96,-.117,mantle,1,.022,.092);
  if(cut===8)drop('coat',.337,5.94,0,top,hide,.024,.087);
  if(cut===11){
    drop('cape',1.148,3.94,.04,mantle,veil,.133,.173);
    drop('cape',.786,4.69,.166,mantle,veil,.102,.122);
  }
  if(cut===12)drop('cape',.721,3.826,-.44,mantle,1,.211,.139);
  if(cut===14)drop('robe',.841,tau,0,top,silk,.018,.126);
  if(cut===13&&(!detail||b.worker)){
    // Saddle yoke cut on the bias. The knit follows the neck, rolls over
    // each deltoid and breaks into different front and back lengths.
    const fall=(u,v,margin=0)=>{
      const t=(u-.5)*tau,s=sin(t),c=cos(t),side=s*s;
      const shoulder=smooth(v,0,.646),hang=smooth(v,.478,1);
      const falloff=smooth(v,.14,.85),armSide=s<0?-1:1;
      const fold=(.0064*sin(t*9+v*3)+.0031*cos(17*t-4*v))*falloff;
      const y=1.512-.044*shoulder-.025*shoulder**4+.025*side*shoulder
        -.205*hang+.046*side*hang+.031*s*hang-.041*Math.max(c,0)**3*hang+.013*sin(3*t+.33)*hang;
      const width=mix(.062,arm+.073,shoulder)+hang*.014+margin+fold;
      const depthAt=mix(.065,depth+.049,shoulder)+.027*hang+margin+fold;
      return [width*s,y,c*depthAt,mantle,'chest','arm'+armSide,
        shoulder*side*(.33+.39*hang),silk,.913+fold*9,u,v];
    };
    patch(n,detail?21:9,(u,v)=>fall(u,v),true,true);
    patch(n,3,(u,v)=>{
      const p=fall(u,1,-.009*v);
      p[1]+=.003*v;p[3]=pants;p[7]=hide;return p;
    },true,true);
    for(const at of [.937,.988])patch(n,1,(u,v)=>{
      const p=fall(u,at+.011*v,.0017);
      p[3]=at>.95?trim:top;p[7]=at>.95?alloy:hide;return p;
    },true,true);
    for(const side of sides)patch(1,detail?21:9,(u,v)=>{
      const p=fall(.5+side*(.095-.04*v+.0027*u),v,.0015);
      p[3]=trim;p[7]=alloy;return p;
    });
  }
  if(cut===3||cut===8||cut===11||cut===12){
    // A standing crescent, folded back over the shoulders. The two lower
    // rows attach to the clavicles, leaving the ends free above the arms.
    const wrap=cut===12,short=cut===8;
    const length=wrap?.301:short?.224:.307;
    const reach=wrap?.126:short?.066:.112;
    const shellAt=(u,v)=>{
      const t=(u-.5)*tau,x=sin(t),z=cos(t),ridge=x*x;
      const gather=sin(t*12+2.7*v)*.007*v;
      const fold=smooth(v,.008,.64);
      const r=mix(.069,arm+reach,fold)+gather-(wrap?.052*v*ridge:0);
      const d=mix(.073,depth+.076,fold)+gather;
      const hem=(wrap?.177*x:.063*ridge)*v;
      const y=1.499-length*v+hem+.046*ridge*sin(PI*v);
      const p=[x*r,y,z*d,mantle,'chest','clavicle'+(x<0?-1:1),.63*ridge*fold,cut===11?veil:silk,.891+.096*cos(t*14+v*4),u,v];
      return p;
    };
    patch(n,detail?13:7,shellAt,true,true);
    patch(n,1,(u,v)=>{
      const p=shellAt(u,.967+.034*v);
      p[0]*=1.012;p[2]*=1.016;p[3]=trim;p[7]=alloy;return p;
    },true,true);
  }
  if(cut===1||cut===8||cut===14){
    const height=cut===1?.071:.047;
    loft([[1.48,.093,.083],[1.5,.09,.077],[1.5+height,.098,.098],[1.503+height,.096,.096],[1.49+height,.084,.085]],
      n,mantle,'chest',hide,(p,t,j)=>{
        p[1]-=height*.86*Math.max(0,cos(t-.15))**2*smooth(j,1,2);
        p[5]='neck';p[6]=.51*smooth(j,1,3);if(j===3)p[3]=trim;
      });
  }
  if(cut===8){
    // Storm hood. Front opening pinned along the cheeks, leaving room at
    // the back for the head to rotate. The lining turns around the rim.
    const hood=(u,v,edge=0)=>{
      const a=(u-.5)*tau,s=sin(a),c=cos(a),bow=sin(PI*v);
      const r=(.104+.025*bow+edge)*(1-v**4);
      const h=(.142+.034*bow+edge)*(1-v**4);
      const y=1.651+h*c-.028*v-.024*v**3;
      return [r*s,y,.077+.046*c-.224*v,mantle,'head','chest',smooth(v,.39,1)*smooth(1.65-y,0,.12),hide,.847+.113*cos(a*9+3*v),u,v];
    };
    patch(n,detail?17:9,(u,v)=>hood(u,v),true);
    patch(n,3,(u,v)=>{
      const p=hood(u,.052*v,.004);
      p[3]=v===0?pants:trim;return p;
    },true);
  }
  if(cut===9||cut===14){
    const path=[],samples=detail?54:25;
    for(let i=0;i<=samples;i++){
      const a=tau*i/samples;
      path.push([.145*sin(a),1.812+.043*cos(a),-.025+.132*cos(a)]);
    }
    tube(path,.0044,trim,'head',alloy,4);
    tube(path.map(([x,y,z])=>[x,y+.004,z]),.0021,signal,'head',light,4);
  }
  if(cut===2||cut===7){
    const satchel=cut===7;
    for(const s of sides){
      if(satchel&&s<0)continue;
      patch(5,detail?22:9,(u,v)=>{
        const y=1.062+.387*v;
        const x=(satchel?mix(-.124,.11,v):s*(.079+.048*v))+(u-.5)*(satchel?.061:.037);
        const t=smooth(v,.03,.63);
        const radius=mix(waist+.016,chest+.024,t);
        const z=(depth+.042+.027*sin(PI*v))*Math.sqrt(Math.max(.12,1-(x/radius)**2));
        return [x,y,z,u===0||u===1?trim:mantle,'spine','chest',smooth(v,.15,.69),hide,.82+.18*sin(u*PI),u,v];
      });
      const cx=satchel?-.081:s*.103;
      const y=satchel?1.124:1.234;
      const h=satchel?.091:.053,w=satchel?.111:.046,d=depth+.037;
      loft([[y-h,w*.87,.021,cx,d],[y-h+.019,w,.039,cx,d],[y+h-.014,w,.038,cx,d],[y+h,w*.83,.022,cx,d]],10,
        satchel?mantle:pants,'spine',hide);
      oval(cx,y+.015,d+.039,.019,.009,.005,trim,'spine',alloy,8,5);
      oval(cx,y+.015,d+.044,.009,.0016,.001,signal,'spine',light,6,3);
    }
  }
}
