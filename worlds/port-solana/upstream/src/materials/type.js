import * as T from 'three';
import {drawType,drawSigil} from '../ui/meridian.js';

// A six-by-eight stencil grid. Cuts split counters and the slanted upper
// corners index the reading direction on a deck seen from the air.
const strokes={
 A:'080220406268 0454',B:'08004061634404 4465664808',C:'602002061868',
 D:'08004062664818',E:'6020020868 0454',F:'08022060 0454',
 G:'6020020618686434',H:'0008 6068 0464',I:'0060 3038 0868',
 J:'106066482006',K:'0008 6004 2468',L:'00081868',M:'0800346068',
 N:'08006860',O:'200206184866624020',P:'08004062644414',Q:'200206284866624020 4568',
 R:'08004062644414 3468',S:'60200203254567684808',T:'0060 3038',
 U:'000618486660',V:'000428486460',W:'0008346860',X:'0068 6025 1608',
 Y:'0002346260 3438',Z:'006061075868',
 0:'200206284866624020 1553',1:'123038 1868',2:'0220406263070868',
 3:'006063344465684808',4:'400564 5058',5:'6000044455684808',6:'502004084866640424',
 7:'00606128',8:'14240402204062634414 1405062848666544',9:'6414022060664828',
 '-':'0464','/':'6008','.':'27283837',':':'2223 2627','+':'0464 3137',' ':''
};
const charset=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.:/+';
function plot(ctx,s,x,y,size){
  const code=strokes[s]??'';
  for(const line of code.split(' ')){
    if(!line)continue;
    ctx.moveTo(x+Number(line[0])*size,y+Number(line[1])*size);
    for(let j=2;j<line.length;j+=2)ctx.lineTo(x+Number(line[j])*size,y+Number(line[j+1])*size);
  }
}
function measure(s,h){return Math.max(0,String(s).length*8.5-2.5)*h/8;}
function draw(ctx,text,x,y,h,color='#fff'){
  const size=h/8;
  ctx.save();ctx.beginPath();
  ctx.strokeStyle=color;ctx.lineWidth=size*.93;ctx.lineJoin='bevel';ctx.lineCap='square';
  for(const c of String(text).toUpperCase()){plot(ctx,c,x,y,size);x+=8.5*size;}
  ctx.stroke();ctx.restore();
}
export const type=Object.freeze({draw,measure,charset});
export function letters(){
  const atlas=document.createElement('canvas');
  atlas.width=512;atlas.height=384;
  const c=atlas.getContext('2d');
  for(let i=0;i<charset.length;i++){
    const w=drawType(c,charset[i],-128,-128,37);
    drawType(c,charset[i],35-w*.5+64*(i%8),14+64*(i>>3),37);
  }
  drawSigil(c,7*64+3,5*64+3,58,'#fff');
  const t=new T.CanvasTexture(atlas);
  t.name='Solana transit lettering';t.anisotropy=4;
  return t;
}
export function encode(s){
  const codes=new Float32Array(20);s=String(s).slice(0,20).toUpperCase();
  for(let i=0;i<s.length;i++)codes[i]=Math.max(0,charset.indexOf(s[i]));
  return codes;
}