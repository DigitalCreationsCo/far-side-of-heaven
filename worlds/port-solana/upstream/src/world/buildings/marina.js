import {BRONZE,CERAMIC,COMPUTE,SMART,STONE,STRIP,RAIL,ink} from './geometry.js';
import {part,tau,pearl,bone,ice,onyx,brass,sun} from './forms.js';

// Keep the marina on the channel-facing side and the outer mooring pairs
// clear of the ferry slip. A single removable rail section opens at its head.
export function slip(id,r,h){
  const side=[6,10,2,6,6,2,10,6,6,2,10][id]??6;
  const run=Math.min((h-2.84)*.801,r*.213);
  return {side,run,x:-run*.5+.918};
}
function bollard(a,x,z){
  a.box(x,0,z,.39,.088,.48,0x605446,BRONZE);
  a.box(x,.081,z,.219,.305,.211,ink,BRONZE);
  a.box(x,.357,z,.471,.086,.21,0xaa9776,BRONZE);
}
function boat(f,id,tint,hand){
  const length=8.861,beam=2.875;
  const a=f.at(hand*5.26,-.814,3.39,-hand*Math.PI*.5);
  // Re-use this hull on every launch. The rail follows the raised sheer.
  part(a,'launch',0,-.484,0,beam,1.68,length,tint,CERAMIC);
  if(!a.mid){
    a.box(0,.766,0,2.25,1.495,2.79,0x33535a,SMART);
    a.box(0,2.105,-.27,2.587,.228,3.648,pearl,CERAMIC);
    return;
  }
  const profile=[[-.5,.38,.237],[-.46,.447,.244],[-.24,.495,.249],[.121,.5,.28],
    [.269,.431,.327],[.386,.302,.389],[.471,.127,.466],[.5,.022,.5]];
  const pt=(j,s,dy)=>[s*beam*profile[j][1],.356+1.68*profile[j][2]+dy,length*profile[j][0]];
  const color=(id+hand)%3?0x404a54:0x886044;
  for(const s of [-1,1]){
    for(let i=1;i<profile.length;i++){
      a.beam(pt(i-1,s,0),pt(i,s,0),.13,.136,ink,BRONZE);
      a.beam(pt(i-1,s,.086),pt(i,s,.086),.064,.075,pearl,CERAMIC);
      if(i>3){
        a.beam(pt(i-1,s,.53),pt(i,s,.53),.047,.044,bone,BRONZE);
        a.beam(pt(i,s,0),pt(i,s,.535),.042,.046,bone,BRONZE);
      }
    }
    for(let j=-1;j<=1;j++){
      a.box(s*1.36,.504,j-.589,.132,.216,.56,onyx,SMART);
      a.box(s*1.43,.582,j-.589,.029,.051,.474,ice,STRIP);
    }
    a.beam([s*1.018,.799,1.41],[s*.85,2.13,.73],.121,.127,brass,BRONZE);
    a.beam([s*1.038,.74,-1.54],[s*1.03,2.155,-1.29],.113,.112,tint,CERAMIC);
    a.box(s*.921,1.015,-2.587,.506,.318,1.793,0xc6a989,STONE);
    a.box(s*1.143,1.151,-2.63,.223,.456,1.898,color,STONE);
    a.box(s*.937,2.415,-.197,.162,.112,.262,s<0?0xff5544:0x69efa0,STRIP);
  }
  // Canted glazing with a cowl over the forward instruments. Leave the
  // cockpit aft of the glass open, so the helm can be seen from the quay.
  part(a,'pod',0,.79,.339,2.21,.356,2.231,tint,CERAMIC);
  a.beam([0,1.097,1.524],[0,2.16,.686],2.178,.094,0x254650,SMART);
  a.box(0,1.093,.699,2.115,.874,.209,0x293e40,SMART);
  for(const s of [-1,1]){
    a.box(s*1.037,1.133,.013,.098,1.051,1.564,0x28454b,SMART);
    for(const z of [-.77,.059,.85])a.box(s*1.103,1.11,z,.069,1.117,.083,0xcfc7b6,BRONZE);
    a.beam([s*1.12,1.13,1.563],[s*1.072,2.216,.723],.119,.104,bone,CERAMIC);
    a.box(s*.534,1.027,-.706,.609,.65,.464,0x77573e,STONE);
    a.box(s*.543,1.237,-.96,.616,.577,.13,0xd4c1a0,CERAMIC);
    a.box(s*1.109,1.765,.257,.043,.063,.68,0xa3c8c4,STRIP);
    a.beam([s*1.18,.992,-1.436],[s*1.16,2.181,-.783],.093,.088,0xb9babc,BRONZE);
  }
  part(a,'pod',0,2.158,-.269,2.57,.186,3.611,tint,CERAMIC);
  part(a,'pod',0,2.318,-.269,2.131,.081,3.302,color,BRONZE);
  a.box(0,2.393,.063,.124,1.11,.144,ink,BRONZE);
  a.box(0,3.238,.075,1.141,.14,.256,pearl,CERAMIC);
  a.box(0,3.51,.082,.144,.18,.158,ice,STRIP);
  a.box(0,.876,-3.797,1.998,.159,.713,0xbb8751,STONE);
  a.box(0,1.016,1.466,1.866,.098,.104,0xffd291,STRIP);
  a.box(0,2.126,-1.791,1.74,.079,.146,0x987040,STRIP);
  for(const s of [-1,1]){
    a.box(s*.578,.182,-4.439,.48,.753,.49,ink,COMPUTE);
    a.beam([-hand*1.18,.92,s*2.92],[-hand*1.56,.666,s*3.42],.043,.043,bone,BRONZE);
    a.beam([-hand*1.56,.666,s*3.42],[-hand*2.11,1.154,s*3.83],.043,.043,bone,BRONZE);
    part(a,'dish',-hand*1.476,.319,s*1.624,.394,.766,.394,0xbeb49c,CERAMIC);
  }
}
function flight(a,run,drop){
  const steps=Math.ceil(drop/.19),rise=drop/steps,width=1.882;
  if(a.mid){
    for(let i=0;i<steps;i++){
      const z=(i+.5)*run/steps,y=-(i+1)*rise;
      a.box(0,y-.108,z,width,.108,run/steps+.032,0xbca589,STONE);
      if(i%4===0)a.box(0,y-.089,z+.5*run/steps,width*.911,.031,.044,0xffc695,STRIP);
    }
  }else a.beam([0,-.15,0],[0,-drop-.15,run],width,.33,bone,STONE);
  a.surface(0,-drop,run*.5,width,run,'platform',drop);
  for(const s of [-1,1]){
    const x=s*.96;
    const r=(y,w,h,col,mat)=>a.beam([x,y,0],[x,y-drop,run],w,h,col,mat);
    r(-.116,.157,.38,ink,BRONZE);
    r(.958,.094,.073,brass,BRONZE);
    r(.875,.043,.041,ice,STRIP);
    if(!a.mid)continue;
    r(.418,.062,.058,pearl,BRONZE);
    for(let j=0;j<=8;j++)a.box(x,-j*drop/8-.14,run*j/8,.063,1.19,.063,ink,BRONZE);
  }
}
export function marina(a,p,r,id,berth){
  const {x,side,run}=berth;
  const h=p.baseY,drop=(h-2.84)*.5;
  // Work in a tangent frame at the opening, with +Z pointing to sea.
  const g=a.at(0,0,0,tau*(side+.5)/24).at(0,0,r);
  function platform(x,y,z,w,d){
    g.box(x,y-.408,z,w,.401,d,0x8c7660,BRONZE);
    g.box(x,y-.149,z,w,.15,d,bone,STONE);
    g.surface(x,y,z,w,d,'platform');
    if(g.mid)g.box(x,y-.168,z+d*.5,w*.967,.066,.113,sun,STRIP);
  }
  platform(x-1.066,0,.84,2.16,3.995);
  platform(x+run+1.077,-drop,2.408,2.19,4.521);
  platform(x-.934,-2*drop,3.818,2.279,3.727);
  flight(g.at(x,0,1.336,Math.PI*.5),run,drop);
  flight(g.at(x+run,-drop,3.539,-Math.PI*.5),run,drop);
  for(const s of [-1,1]){
    const u=s===1?x+run+1:x-.94;
    const base=s===1?-drop:-2*drop;
    g.beam([u,base-.74,3.96],[u,base-.74,-r*.39],.56,.77,onyx,BRONZE);
    g.beam([u,base-.74,3.79],[u,-1.08,-1.78],.37,.391,0x7c6652,BRONZE);
    for(let j=0;j<4;j++)g.box(u+s*.929,base,.715+j*1.245,.111,1.13,.111,ink,BRONZE);
    g.box(u+s*.929,base+1.088,2.513,.117,.094,3.937,brass,BRONZE);
  }
  const deck=g.at(0,.817-h,15.464);
  const length=8.655,rise=2.84-.817;
  // The upper hinge is on the stair landing. The toe runs over the float.
  const ramp=deck.at(x-.863,0,-1.19);
  ramp.beam([0,-.141,0],[0,rise-.141,-length],1.989,.289,0xa38a6a,STONE);
  ramp.surface(0,0,-length*.5,1.96,length,'platform',rise);
  for(const s of [-1,1]){
    const x=s*.973;
    ramp.beam([x,-.041,0],[x,rise-.041,-length],.137,.439,onyx,BRONZE);
    ramp.beam([x,1,0],[x,1+rise,-length],.081,.093,pearl,CERAMIC);
    ramp.beam([x,.891,0],[x,rise+.891,-length],.046,.054,ice,STRIP);
    if(a.mid)for(let j=0;j<=9;j++){
      ramp.box(x,rise*j/9,-length*j/9,.066,1.028,.067,ink,BRONZE);
      if(j)ramp.beam([x,rise*j/9,-length*j/9],[x,rise*(j-1)/9+1,-length*(j-1)/9],.054,.051,brass,BRONZE);
    }
  }
  a.b.action=[6,0,0,id*2.64+.53];
  deck.box(0,-1.143,0,21.65,1.017,3.01,0x2d3e44,SMART);
  deck.box(0,-.211,0,21.39,.211,2.819,0xb58b68,STONE);
  deck.surface(0,0,0,21.39,2.819,'platform');
  for(const s of [-1,1]){
    boat(deck,id,s===1?pearl:id%2?0xce774d:0x78a493,s);
    for(const n of [-1,1])bollard(deck,s*5.26+n*3.83,1.275);
    deck.box(s*10.278,.001,-1.12,.24,2.16,.27,ink,BRONZE);
    deck.box(s*10.278,1.409,-1.12,.278,.681,.306,0xffcd89,STRIP);
    deck.box(0,-.32,s*1.518,20.782,.073,.121,sun,STRIP);
    if(a.mid)for(let j=-6;j<=6;j++){
      const x=1.596*j;
      deck.box(x,-.726,s*1.634,.231,.72,.253,0x313235,BRONZE);
      deck.box(x,-.132,s*1.64,.257,.162,.274,0xa97d51,BRONZE);
    }
  }
  if(a.near)for(let j=-39;j<=39;j++)deck.box(j*.269,.005,0,.017,.009,2.81,ink,SMART);
  a.b.action=null;
  deck.lamp(0,1.73,-1,0xffb57e,47,9);
  ramp.lamp(0,3.77,-7.28,0xffcb95,57,7);
}

export function fenders(f,p,r,i,span){
  const h=p.baseY;
  const Y=-h+1.81;
  const t=(6.31/(h+2.9))-.5;
  const radius=r*(t<-.16?.662+(t+.16)*.184:t<-.104?.69+(t+.104)*.5:t<.072?.752+(t-.072)*.352:.752+(t-.072)*.583);
  for(const s of [-1,1]){
    const x=s*span*.275;
    const sling=f.at(x,Y,radius+.541);
    const H=Math.min(3.73,h*.276);
    // Sling cables follow the skin down to a projecting crane bracket.
    f.beam([x,-2.064,r*.982],[x,Y+H*.49,radius+1.49],.083,.096,0x483e31,BRONZE);
    sling.box(0,.34,-.477,.637,.311,2.44,0x534639,BRONZE);
    part(sling,'dish',0,-H*.414,.857,1.42,H,1.42,0x252c31,SMART);
    for(const j of [-1,1]){
      part(sling,'dish',0,H*(.02+j*.267),.857,1.497,.269,1.497,
        i%3?0xc88941:0xbaab88,BRONZE);
    }
    if(f.near){
      for(let j=0;j<5;j++)part(sling,'dish',0,-H*.159+j*.238,.857,1.516,.128,1.516,0x35353c,SMART);
      for(const k of [-1,1])sling.box(k*.087,.447,.817,.071,H*.449,.072,brass,BRONZE);
    }
  }
}
