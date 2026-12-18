import * as T from 'three';
import {drawSigil} from '../ui/meridian.js';
const signs={
 skimmer:['K   /   07','SIROCCO    •    VECTORED LIFT','#f08030'],
 family_pod:['CALA   V','UNIVERSAL  •  FIVE SEATS','#80ccc3'],
 cruiser:['I O N E','SABLE    •    LONG RANGE','#c9a373'],
 air_taxi:['R E L A Y','AIR TAXI    /    018','#ffb12f'],
 hauler:['H   /   08','GANTRY   •   PORT FREIGHT','#ed772f'],
 air_bus:['17   LUMEN','BAY   /   SPIRES    EXPRESS','#1ca698'],
 medevac:['V I G I L','MEDICAL   RESPONSE    03','#dbfa3e'],
 interceptor:['MERIDIAN','AIRSPACE   /   094','#ffb86f'],
 hover_pod:['STEP','AUTONOMOUS    006','#67beb8'],
 bike:['LARK','LIFT SERIES    22','#ed692e'],
 courier:['04','PRIORITY    ROUTE','#ffbe39'],
 observer:['M    074','OBSERVATION','#c2f4ee'],
 heavy_lift:['ATLAS','PORT   /   68','#ffb132'],
 maglev:['S P I N E','NORTH  /  EXPRESS   030','#e37d49'],
 service:['D   02   /   LH','ACCESS   PANEL      03 - 874','#f5ae48'],
 exit:['RESCUE','MANUAL   RELEASE','#eb7231']
};
const names=Object.keys(signs);
export function marking(t){
  const n=names.indexOf(t);
  return [.102,1-(n+1)/16+.0008,.798,1-n/16-.0008];
}
// 64 independently sampled registration plates share the unused right
// margin of the livery atlas. Their row is selected per aircraft instance.
export const registry=[.819,1-29/2048,.993,1-3/2048];
// Vigil's service emblem is a drop over two open, asymmetrical wave crests.
// The same drawing is used on the deck transfers and the smaller call signs.
export const rescueSeal=[.003,1-95/2048,.092,1-3/2048];
function rescueMark(ctx,x,y,r){
  if(!ctx.beginPath||!ctx.bezierCurveTo)return;
  ctx.save();ctx.translate(x,y);ctx.scale(r,r);
  ctx.fillStyle='#063d4a';ctx.fillRect(-1,-1,2,2);
  ctx.fillStyle='#deff44';ctx.beginPath();ctx.moveTo(.11,-.85);
  ctx.bezierCurveTo(.16,-.49,.42,-.35,.29,-.067);
  ctx.bezierCurveTo(.17,.212,-.29,.202,-.337,-.125);
  ctx.bezierCurveTo(-.377,-.4,-.1,-.65,.11,-.85);ctx.fill();
  for(const i of [0,1]){
    ctx.fillStyle=i?'#44e4d0':'#edfbf4';ctx.beginPath();
    ctx.moveTo(-.857+.105*i,-.074+.38*i);
    ctx.bezierCurveTo(-.32,-.011+.39*i,-.31,.621+.198*i,.883-.148*i,-.279+.495*i);
    ctx.bezierCurveTo(.39,.35+.27*i,-.163,.671+.259*i,-.857+.105*i,-.074+.38*i);
    ctx.fill();
  }
  ctx.restore();
}
// The left margin of the registration sheet holds two 530 × 92 px
// holograms and one numeric font. Both are shared by every flight deck.
function instrumentFilm(c){
  if(!c.rotate||!c.stroke)return;
  const icy='#b6f7ed',white='#f6fff7',warm='#ffbb74';
  const label=(t,x,y,h,color=icy)=>{
    c.fillStyle=color;c.font='bold '+h+'px monospace';c.fillText(t,x,y);
  };
  for(let i=0;i<2;i++){
    c.save();c.translate(95,128+544*i);c.rotate(Math.PI/2);
    const bar=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    if(!i){
      for(let j=0;j<=40;j++){
        const x=15+j*12.5,d=j%5===0?14:j%2===0?8:4;
        bar(x,53-d,1.6,d,j%5===0?white:icy);
        if(j%10===0)label(['-20','-10','00','+10','+20'][j/10],x-12,27,16);
      }
      bar(264,40,3,31,warm);bar(254,67,23,4,warm);
      bar(49,60,168,1.7,icy);bar(313,60,168,1.7,icy);
    }else{
      label('VEL',15,39,24);label('M/S',16,73,20,white);
      label('ALT',465,39,24);label('MSL',466,73,20,white);
      for(const k of [-1,1]){
        const x=k<0?81:449;
        bar(x,15,2,62,icy);
        for(let j=0;j<8;j++)bar(x+(k<0?-8:0),15+j*8.5,9,2,icy);
      }
      label('K 07',232,38,24,warm);label('LIFT',235,70,21);
    }
    c.restore();
  }
  for(let n=0;n<10;n++)label(n,12,1277+n*76,73,white);
}
export function skyAtlas(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=2048;
  const ctx=canvas.getContext('2d');
  const bar=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
  for(const [i,t] of names.entries()){
    ctx.save();ctx.translate(102,i*128);
    const [top,bottom,c]=signs[t];
    bar(-3,-2,727,132,'#101e25');bar(14,14,7,100,c);
    if(t==='interceptor'||t==='observer'){
      if(typeof Path2D!=='undefined')drawSigil(ctx,34,9,112,'#c2f4ee');
    }else if(t==='medevac'){
      rescueMark(ctx,86,64,56);
    }else{
      for(let j=0;j<3;j++){ctx.save();ctx.translate(61+24*j,23);ctx.transform(1,0,-.39,1,0,0);bar(0,0,16,82-j*13,c);ctx.restore()}
    }
    ctx.fillStyle='#f4f5ec';ctx.font='bold 74px Arial';ctx.fillText(top,160,76,470);
    ctx.font='bold 23px monospace';ctx.fillStyle=c;ctx.fillText(bottom,163,109,475);
    for(let k=0;k<15;k++)bar(656+(k%5)*8,17+Math.floor(k/5)*32,k%3+2,20+k%3*3,'#adc4c2');
    ctx.restore();
  }
  for(let i=0;i<64;i++){
    const y=i*32;
    bar(833,y,191,32,'#121d27');bar(837,y+3,6,26,i%3?'#d38a42':'#8cdece');
    ctx.font='bold 24px monospace';ctx.fillStyle='#e6ede7';
    const code=String.fromCharCode(65+(i*17+2)%26,65+(i*7+3)%26);
    ctx.fillText(code+' '+(1033+(i*461)%8767),851,y+24,123);
    for(let bit=0;bit<9;bit++)bar(980+bit*4,y+6,1+((i>>bit)&1),19,'#a6bccc');
  }
  rescueMark(ctx,49,49,48);
  instrumentFilm(ctx);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;
}
