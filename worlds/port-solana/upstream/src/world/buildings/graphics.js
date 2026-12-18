import * as THREE from 'three';
import {drawSigil} from '../../ui/meridian.js';

export const hotels=['ORBELLA','SUNVIA','ALMERA','VELUNA','OCEVEL','LORELIO','AZALUZ','CALYRA','PAVONA','LUNARO','VIRELLE','MERILO','CIRAVIA','HALORA','SAFFRA','SEAVELA'];
export const stores=[
  ['DOS ISLOTES','CAFÉ  •  PAN  •  JUGOS'],['PALMAZUL','WASH   &   FOLD'],['ALBA FINA','CIGAR HOUSE'],['BOTÁNICA LUZ DEL MAR','HIERBAS   —   VELAS'],
  ['KEYLINE','PHONE   REPAIR'],['ROSA SOL','MERCADO   LATINO'],['MANGROVE ROW','PAWN  &  GOLD'],['BELLA CAÑA','FRUTERÍA'],
  ['MESA NUBE','BAKERY & CAFÉ'],['FAROVIA','P H A R M A C Y'],['TIDE RUSH','SURF  SUPPLY'],['SAL DEL CIELO','TACOS   Y   MÁS'],
  ['AGUAMIEL','WINE & SPIRITS'],['FIVE FINS','FRESH CATCH'],['MORRO LINDO','CAFECITO'],['PORT OCHRE','ART + DESIGN'],
  ['FONTELA','SALON   •   SPA'],['EL CAYITO','GROCERY   MARKET'],['CACTUS MOON','RECORDS'],['SHOAL ST.','FOOD  &  DRINKS']
];
const labels=['HAVENQUAY','MARBRAID','SOUTH REEF','FARO CARGO','NÜCOVE','SUNBIGHT','KAIROSA','CORAL RUN',
  'BERTH  04','LITORAL HALL','CHANNEL  8','BLUEFOLD','MARINA OFFICE','SANDPIPER CLUB','LIFEGUARD  HQ','TIDEMERE TERMINAL','SUNRAY BOWL','WAVEWAY','PARK','EXIT','LOBBY','OPEN','CHECK IN','24 HRS','PATIO','OFFICE','PARCEL  19','BAHÍA SOCIAL','301','ICE','POOL','4.39'];
const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export function atlas(){
  const canvas=document.createElement('canvas');
  canvas.width=4096;canvas.height=2048;
  const ctx=canvas.getContext('2d'),slots=new Map();
  function slot(id,x,y,w,h){
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    slots.set(id,[(x+2)/4096,1-(y+h-2)/2048,(w-4)/4096,(h-4)/2048]);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.strokeStyle='#fff';
  }
  function text(t,x,y,font,w,spacing=0,border=0){
    ctx.font=font;ctx.letterSpacing=spacing+'px';ctx.lineWidth=border;
    if(border)ctx.strokeText(t,x,y,w);else ctx.fillText(t,x,y,w);
  }
  let i=0;
  for(const name of hotels){
    slot(name,i%8*512,Math.floor(i/8)*128,512,128);
    text(name,256,50,i%3===0?'italic 68px Georgia':'60px Segoe UI Light, sans-serif',480,8);
    text(i%2?'S O L A N A     •     S U I T E S':'H O T E L    &    C L U B',256,100,'17px Arial',440,3);
    ctx.restore();i++;
  }
  for(const [name,sub] of stores){
    slot(name,i%8*512,Math.floor(i/8)*128,512,128);
    text(name,256,47,['bold 60px Georgia','900 64px Arial','italic bold 64px Georgia','bold 62px Trebuchet MS'][i%4],476,i%3===0?6:1);
    text(sub,256,99,'bold 23px Arial',445,3);
    ctx.fillRect(28,94,35,2);ctx.fillRect(449,94,35,2);
    ctx.restore();i++;
  }
  for(const t of labels){
    slot(t,i%8*512,Math.floor(i/8)*128,512,128);
    text(t,256,67,i%4===1?'italic bold 80px Georgia':'bold 84px Arial',470,4);
    ctx.restore();i++;
  }
  let label=0;
  for(const name of ['MERIDIAN','SKYPORT','NACRE','GALLERY 06','ORBITAL','LUMEN','ARCHIVE 1928','LIFT  +112','AIR LOCK','WEST GATE','SOLARIUM']){
    slot(name,3456+label%2*320,1456+Math.floor(label++/2)*96,320,96);
    ctx.scale(.625,.75);
    text(name,256,66,'bold 68px Segoe UI, sans-serif',478,10);ctx.restore();i++;
  }
  slot('sigil',3460,1936,112,112);drawSigil(ctx,3,3,106,'white');ctx.restore();
  for(let j=0;j<abc.length;j++){
    slot(abc[j],j%18*128,1152+Math.floor(j/18)*152,128,152);
    text(abc[j],64,80,'110px Segoe UI Light, Arial',110,0,3.5);
    ctx.restore();
  }
  const flyers=['TALL LATTE','PIER CLUB','DAILY DEAL','BAY NIGHT','VINTAGE','CASA RÍO','LIVE JAZZ'];
  for(let j=0;j<7;j++){
    slot('flyer'+j,2304+256*j,1152,256,304);
    const accent=['#df6441','#308b8f','#e0aa34','#2f4c76','#9a5934','#c75876','#4d815e'][j];
    ctx.fillStyle='#efe1bb';ctx.fillRect(0,0,256,304);
    ctx.fillStyle=accent;ctx.fillRect(7,7,242,290);
    ctx.fillStyle='#f8ecc4';text(flyers[j],128,43,'bold 41px Georgia',220);
    ctx.beginPath();ctx.arc(128,150,70,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=accent;
    text(['$3','09','25%','16','30%','SÓL','FRI'][j],128,153,'italic 900 66px Arial',119);
    ctx.fillStyle='#f8ecc4';text(['TIL NOON','ON THE ROOF','OFF','AFTER 8','ALL STOCK','FIESTA','AT SIX'][j],128,250,'bold 25px Arial',222,2);
    ctx.fillRect(64,274,128,3);ctx.restore();
  }
  slot('menu',3072,1456,384,576);
  ctx.fillStyle='#1e3433';ctx.fillRect(0,0,384,576);
  ctx.strokeStyle=ctx.fillStyle='#f3dcac';ctx.lineWidth=4;ctx.strokeRect(15,15,354,546);
  text('Terrace',192,76,'italic 77px Georgia',310);
  text('M O R N I N G   C A F É',192,148,'bold 18px Arial',320,2);
  for(const [j,t] of ['Cortado    4','Cold brew    5','Coco latte    7','Lime spritz    8','Pan dulce    6'].entries()){
    text(t,192,214+j*54,'italic 35px Georgia',317);
  }
  ctx.fillRect(70,470,244,3);text('OPEN   7 — 3',192,514,'bold 29px Arial',298,3);
  ctx.restore();
  // Hand-drawn screen-print motifs used on the arts district end walls.
  for(let j=0;j<6;j++){
    slot('mural'+j,(j%3)*1024,1456+Math.floor(j/3)*296,1024,296);
    const [sea,sun,dark,leaf,foam]=[
      ['#59aaa6','#ffa14d','#143446','#106865','#ede2bc'],['#e3806f','#ffd38a','#2f2a50','#995a72','#eacfb0'],
      ['#b0d1c5','#ff7349','#21405a','#367898','#f7e4c9'],['#2c5377','#eea840','#151e40','#268f8e','#c6d8ca'],
      ['#ede0ba','#cc4a48','#2a2e3d','#457576','#9db393'],['#aa7377','#ffb85a','#2d2544','#27696e','#f2c79b']
    ][j];
    ctx.fillStyle=sea;ctx.fillRect(0,0,1024,296);
    ctx.fillStyle=sun;ctx.beginPath();ctx.arc(330+(j%3)*150,140,114,0,2*Math.PI);ctx.fill();
    for(let m=0;m<7;m++){
      ctx.fillStyle=[leaf,foam,sea,dark][m%4];ctx.beginPath();ctx.moveTo(-5,300);
      for(let x=-5;x<1035;x+=5)ctx.lineTo(x,168+m*19+Math.sin(x*.012+j+m*.45)*27+Math.sin(x*.027)*8);
      ctx.lineTo(1030,310);ctx.fill();
    }
    for(let m=0;m<10;m++){
      ctx.save();ctx.translate(m%2===0?80:956,315);ctx.rotate((m%2===0?1:-1)*(.27+m*.116));
      ctx.fillStyle=m%3?dark:leaf;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-64,-135,-5,-292,14,-330+m*14);
      ctx.bezierCurveTo(38,-210,60,-145,0,0);ctx.fill();ctx.restore();
    }
    if(j===2||j===5){
      // A roseate spoonbill in profile, the wingtips sweeping across the sun.
      ctx.save();
      ctx.translate(j===2?17:997,0);ctx.scale(j===2?1:-1,1);
      ctx.fillStyle=dark;
      ctx.fill(new Path2D('M464 160 C396 97 366 29 234 21 Q262 43 266 52 L206 42 Q242 74 267 85 L224 80 Q279 128 398 164 Z'));
      ctx.fillStyle=foam;
      ctx.fill(new Path2D('M307 182 Q336 159 422 145 C469 138 484 170 508 147 C523 130 512 105 550 92 Q570 85 590 101 L590 118 Q554 109 551 127 C553 199 504 221 425 207 L343 189 L230 201 L219 195 Z'));
      ctx.fillStyle=dark;
      ctx.fill(new Path2D('M586 103 C626 110 692 104 719 119 C750 145 707 148 671 133 L586 115 Z'));
      ctx.beginPath();ctx.arc(568,104,5,0,2*Math.PI);ctx.fill();
      ctx.fillStyle=sun;
      ctx.fill(new Path2D('M496 167 Q434 129 331 148 C268 160 203 182 124 152 Q138 181 179 185 L141 192 Q160 211 227 208 L168 220 Q245 243 340 213 L268 244 Q371 255 452 205 Z'));
      ctx.fillStyle=leaf;
      ctx.fill(new Path2D('M150 164 Q198 210 303 181 L178 201 L256 213 L195 219 Q268 240 367 204 L289 236 Q357 242 389 221 Q319 267 268 244 L340 213 Q245 243 168 220 L227 208 Q160 211 141 192 L179 185 Z'));
      ctx.restore();
    }else if(j%2===1){
      ctx.translate(533,146);
      for(let b=0;b<12;b++){
        ctx.rotate(Math.PI/6);ctx.fillStyle=b%2?dark:foam;
        ctx.beginPath();ctx.ellipse(0,76,18,74,.09,0,2*Math.PI);ctx.fill();
      }
      ctx.fillStyle=sun;ctx.beginPath();ctx.arc(0,0,38,0,2*Math.PI);ctx.fill();
      ctx.translate(-533,-146);
    }
    ctx.fillStyle=foam;
    for(let m=0;m<5;m++){
      const x=500+Math.cos(m*2.47+j)*175,y=48+m*16;
      ctx.beginPath();ctx.moveTo(x-26,y-8);ctx.quadraticCurveTo(x-7,y-8,x,y);
      ctx.quadraticCurveTo(x+6,y-9,x+28,y-8);ctx.lineTo(x,y+5);ctx.fill();
    }
    ctx.restore();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;map.name='Hand-lettered storefronts and murals';
  return {map,uv:id=>slots.get(id)??slots.get('LOBBY')};
}
