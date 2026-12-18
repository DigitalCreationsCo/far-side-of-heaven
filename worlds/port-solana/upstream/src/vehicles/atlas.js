import * as T from 'three';

// Coordinates also describe the printed region in model UVs, with a one-pixel bleed.
const regions={police:[0,0,1024,256],taxi:[0,256,1024,256],transit:[0,512,1024,256],
  cab:[0,768,384,128],route:[384,768,640,128],tyre:[0,896,128,22],radial:[0,921,128,21],sport:[0,945,128,22],dial:[128,896,128,128],
  media:[256,896,256,128],van:[512,896,512,128]};
for(let i=0;i<10;i++)regions['plate'+i]=[1024,100*i,224,100];
export const label=name=>{
  const [x,y,w,h]=regions[name];
  return [(x+1)/1280,1-(y+h-1)/1024,(x+w-1)/1280,1-(y+1)/1024];
};
export function atlas(){
  const canvas=document.createElement('canvas');
  canvas.width=1280;canvas.height=1024;
  const ctx=canvas.getContext('2d');
  const ink='#112034',snow='#f4f4ed',sun='#ffba2e',sea='#056f78';
  function fill(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  function text(str,x,y,size,color,font='Arial'){
    ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold '+size+'px '+font;ctx.fillText(str,x,y);
  }
  function stripe(points,color){
    ctx.fillStyle=color;ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);ctx.closePath();ctx.fill();
  }
  function round(x,y,r,c){
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function badge(x,y,r){
    round(x,y,r,'#c09139');round(x,y,r*.92,ink);round(x,y,r*.81,snow);round(x,y,r*.76,sea);
    round(x,y-r*.15,r*.52,sun);
    for(let i=0;i<3;i++)stripe([x-.7*r,y+.17*r*i,x+.58*r,y+r*(.17*i-.12),x+.44*r,y+r*.17*i,x-.4*r,y+r*(.17*i+.12)],snow);
  }
  fill(snow,0,0,1280,1024);
  fill(ink,0,212,1024,44);fill('#c89d52',0,199,1024,10);
  text('P O R T   S O L A N A',542,54,39,ink);
  text('POLICE',540,187,165,ink);badge(123,117,86);
  text('P-24',928,167,50,ink);
  fill(sun,0,256,1024,256);
  for(let i=0;i<32;i++)fill(ink,i*32,256+i%2*32,32,32);
  round(184,414,66,ink);round(184,414,59,sun);text('24',184,437,64,ink);
  text('SUNCALL',567,432,115,ink);text('S O L A N A    •    C A B    C O',562,481,38,ink);
  fill(sea,0,512,1024,256);stripe([0,545,460,735,1024,613,1024,768,0,768],ink);
  stripe([0,627,371,740,1024,661,1024,689,338,757,0,668],sun);
  text('SOLANA TRANSIT',530,646,87,snow);
  fill(sun,0,768,384,128);text('TAXI',192,873,110,ink);
  fill('#161a18',384,768,640,128);text('09  SEABREEZE',705,860,75,'#ffb739','monospace');
  for(let i=0;i<128;i+=5)fill('rgba(0,0,0,.4)',384,768+i,640,2);
  fill('#191b1e',0,896,128,128);
  text('C O R I S T A',64,913,17,'#35373a');
  text('RADIAL   •   M+S',64,937,14,'#303235');
  text('S  T  R  E  E  T',64,962,15,'#343538');
  fill('#10181c',128,896,384,128);round(192,960,58,'#aab8bd');round(192,960,55,ink);
  for(let j=0;j<45;j++){
    const a=j/44*4.9+2.26;
    round(192+Math.cos(a)*46,960+Math.sin(a)*46,j%5===0?4:1.7,j>38?'#ef492a':snow);
  }
  stripe([193,965,166,922,187,965],'#f89155');
  text('12:06',387,967,38,snow);text('BAY FM     94.3',386,997,17,'#8ce6e1');
  fill(snow,512,896,512,128);text('MARIBEL',758,974,78,sea);text('C O A S T A L    C O U R I E R',754,1004,20,ink);
  for(let i=0;i<10;i++){
    const y=i*100;
    fill(ink,1024,y,224,100);fill('#f0eee4',1028,y+4,216,92);
    round(1138,y+48,33,'#e5bd78');fill('#92c3b6',1029,y+77,214,17);
    text('PORT SOLANA',1136,y+21,18,sea);
    text(String.fromCharCode(66+i,90-i,71+(i*7)%15)+' '+(130+83*i),1136,y+70,47,ink,'monospace');
    text('THE SUN COAST',1136,y+91,14,ink);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
