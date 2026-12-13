import * as THREE from 'three';
import { canvas2d, canvasTexture, randomStream } from '../procedural.js';

const W=192, H=288, C=4, R=4, TAU=Math.PI*2;
export const leafTiles={ginger:0,arum:1,bronze:2,laurel:3,torn:4,palm:5,pinna:6,herb:7,fern:8,feather:9,stem:10,lacy:11,sprig:12,elliptic:13,cane:14,rattan:15};

export function leafUV(tile,u,t) {
  return [(tile%C+(2+u*(W-4))/W)/C,1-(Math.floor(tile/C)+(2+(1-t)*(H-4))/H)/R];
}

function drawSkin(ctx,relief,wet,tile,random) {
  const rgb=[[75,107,63],[65,101,73],[117,98,60],[68,98,61],[81,108,64],[85,115,66],
    [83,110,62],[81,106,63],[],[],[82,96,57]][tile];
  const skin=ctx.createImageData(W,H),heights=relief.createImageData(W,H),rough=wet.createImageData(W,H);
  const noise=Float32Array.from({length:33*49},()=>random());
  const grid=(x,y)=>noise[(y%49)*33+x%33];
  function field(x,y,f) {
    const fx=x*f,fy=y*f*1.5,ix=Math.floor(fx),iy=Math.floor(fy);
    const a=fx-ix,b=fy-iy;
    return (grid(ix,iy)*(1-a)+grid(ix+1,iy)*a)*(1-b)+(grid(ix,iy+1)*(1-a)+grid(ix+1,iy+1)*a)*b;
  }
  const isStem=tile===leafTiles.stem;
  const fine=tile===5?35:15+Math.floor(random()*8);
  const phase=random()*TAU;
  for(let row=0;row<H;row++)for(let col=0;col<W;col++){
    const u=col/(W-1)*2-1,a=Math.abs(u),t=1-row/(H-1),i=(row*W+col)*4;
    const broad=field((u+1)*.5,1-t,6),blotch=field((u+1)*.5,1-t,19);
    const warped=t-(.075+.023*Math.sin(t*9+phase))*a-(.035+.009*Math.sin(t*17+phase))*(1-Math.sqrt(Math.max(.001,1-a)));
    const cycle=warped*fine+.12*Math.sin(t*13+u*2+phase)+.19*(u<0?1:0);
    const veinDist=Math.abs(cycle-Math.round(cycle));
    const sideVein=Math.exp(-veinDist*veinDist*240)*Math.min(1,(1.1-a)*4);
    const central=Math.exp(-u*u/(.00025+.00033*(1-t)));
    const folds=Math.sin(cycle*TAU)*1.8;
    const web=(1-Math.min(1,Math.abs((warped*36+Math.sin(u*9)*.17)%1-.48)*15))*.9;
    const decay=Math.max(0,.30-broad)*38*(.4+.7*a)+Math.max(0,.20-blotch)*29;
    const grain=(random()-.5)*5;
    const exposure=(broad-.5)*14+(blotch-.5)*8+grain+(u>0?-1.8:1.8)-6*a*a+3.5*t;
    const stemFlute=isStem?Math.sin((u+.027*Math.sin(t*13))*Math.PI*14)*4.5:0;
    const bloom=(1-a*a)*Math.max(0,broad-.49)*12;
    skin.data[i]=rgb[0]+exposure+folds+17*central+6.5*sideVein+decay+web+stemFlute+bloom;
    skin.data[i+1]=rgb[1]+exposure+folds+21*central+9*sideVein-.25*decay+web+stemFlute+bloom;
    skin.data[i+2]=rgb[2]+exposure*.77+folds*.75+8*central+4*sideVein-2*decay+stemFlute*.62+bloom*1.3;
    const hv=107+central*84+sideVein*26+folds*4+3*web+7*(blotch-.5)+stemFlute;
    const rv=(isStem?155:108)+a*18+Math.max(0,broad-.62)*115-26*central+grain*2+9*blotch;
    heights.data[i]=heights.data[i+1]=heights.data[i+2]=hv;
    rough.data[i]=rough.data[i+1]=rough.data[i+2]=rv;
    skin.data[i+3]=heights.data[i+3]=rough.data[i+3]=255;
  }
  ctx.putImageData(skin,0,0);relief.putImageData(heights,0,0);wet.putImageData(rough,0,0);
  if(isStem)return;
  if(tile===leafTiles.pinna){
    for(const side of [-1,1])for(let j=0;j<14;j++){
      const x=side>0?W:0,y=(j+.65*random())*H/14,cut=(.18+random()*.21)*W;
      ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';ctx.beginPath();
      ctx.moveTo(x,y);ctx.quadraticCurveTo(x-side*cut*.85,y+1.5,x-side*cut,y+10);
      ctx.lineTo(x,y+9+random()*4);ctx.closePath();ctx.fill();ctx.restore();
    }
  }
  // Scars, shot holes, and marginal tears occur in small colonies on a blade.
  for(let i=0,n=tile===4?34:tile===3?4:10;i<n;i++){
    const side=random()<.5?-1:1;
    const x=(.5+side*(.24+.28*random()))*W,y=(.08+.82*random())*H;
    const size=(.5+random()**2*(tile===4?5.0:3.1));
    const spot=new Path2D();
    for(let j=0;j<10;j++){const a=j*TAU/10,r=size*(.65+.6*random());
      const sx=x+Math.cos(a)*r,sy=y+Math.sin(a)*r*1.2;
      if(j)spot.lineTo(sx,sy);else spot.moveTo(sx,sy);}
    spot.closePath();
    ctx.lineWidth=1.9;ctx.strokeStyle='rgba(116,100,51,.78)';ctx.stroke(spot);
    ctx.fillStyle='rgba(64,53,31,.88)';ctx.fill(spot);
    if(random()<.55){ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';ctx.fill(spot);ctx.restore();}
  }
  if(tile===0||tile===4||tile===5){
    for(let j=0,n=tile===4?11:3;j<n;j++){
      const sign=random()<.5?-1:1,y=H*(.09+random()*.84),edge=sign<0?0:W;
      const len=(.15+random()*.58)*W*.5;
      ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';ctx.beginPath();
      ctx.moveTo(edge,y);ctx.lineTo(edge-sign*len,y+len*.41);
      ctx.lineTo(edge,y+1.2+random()*4.7);ctx.closePath();ctx.fill();ctx.restore();
    }
  }
  // Broken traces of moisture pick up soft highlights without painting white beads.
  for(let j=0;j<16;j++){
    const x=random()*W,y=random()*H,l=1.2+random()**2*8;
    wet.fillStyle='rgb(67,67,67)';wet.beginPath();wet.ellipse(x,y,l*.40,l,.24,0,TAU);wet.fill();
    relief.fillStyle='rgb(145,145,145)';relief.beginPath();relief.ellipse(x,y,l*.32,l*.9,.24,0,TAU);relief.fill();
  }
}

function drawFrond(ctx,relief,wet,tile,rand) {
  const palm=tile===leafTiles.feather, fine=tile===leafTiles.lacy;
  const pairs=palm?24:fine?21:17;
  const base=palm?[82,110,62]:fine?[77,103,56]:[88,116,64];
  relief.fillStyle='#777';relief.fillRect(0,0,W,H);wet.fillStyle='#a8a8a8';wet.fillRect(0,0,W,H);
  const rachis=t=>W*(.50+.013*Math.sin(5*t+.3));
  ctx.strokeStyle=palm?'#70804a':'#71814d';ctx.lineWidth=palm?2.3:1.6;ctx.beginPath();
  for(let j=0;j<28;j++){const t=j/27,x=rachis(t),y=H*(.991-t*.982);
    if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);}
  ctx.stroke();
  function leaflet(t,side,index) {
    const jt=t+(side<0?-.005:.002),x=rachis(jt),y=H*(.991-jt*.982);
    const span=(palm?.48:.47)*W*Math.sin(Math.PI*(.11+jt*.87))**.62*(1-.21*jt)*(.97+rand()*.055);
    const tipX=x+side*span,tipY=y-H*((palm?.027:.040)+.035*jt)-span*(.12+rand()*.095);
    const thickness=palm?4.5+(1-t)*3.0:5.7+(1-t)*4.3;
    function stream(q){
      return [x+(tipX-x)*q,y+(tipY-y)*q+Math.sin(q*Math.PI)*(.012*H+randPhase)];
    }
    const randPhase=rand()*1.6;
    const leaf=new Path2D();leaf.moveTo(x,y);
    const n=palm?16:fine?24:29;
    if(!palm){
      // Pinnae are cut nearly to the costa, as on a bipinnate forest fern.
      for(let j=1;j<=n;j++){
        const q=j/n,prev=(j-.66)/n;
        const [cx,cy]=stream(q),[px,py]=stream(prev);
        const width=thickness*Math.sin(q*Math.PI)**.55*(1-q*.22);
        leaf.lineTo(px,py-width*.20);leaf.quadraticCurveTo(cx-side*.7,cy-width*.73,cx+side*1.2,cy-width);
      }
      for(let j=n-1;j>0;j--){
        const q=j/n,prev=(j+.48)/n,[cx,cy]=stream(q),[px,py]=stream(prev);
        const width=thickness*Math.sin(q*Math.PI)**.55*(1-q*.27);
        leaf.lineTo(px+side*1.7,py+width*.98);leaf.quadraticCurveTo(cx,cy+.72*width,cx,cy+.18*width);
      }
    }else {
      for(let j=1;j<=n;j++){const q=j/n,[cx,cy]=stream(q);leaf.lineTo(cx,cy-thickness*.55*Math.sin(q*Math.PI)**.58);}
      for(let j=n-1;j>0;j--){const q=j/n,[cx,cy]=stream(q);leaf.lineTo(cx,cy+thickness*.46*Math.sin(q*Math.PI)**.63);}
    }
    leaf.closePath();
    const level=Math.round((rand()-.5)*24+4*side+4*Math.sin(index*.7));
    const grad=ctx.createLinearGradient(x,y,tipX,tipY);
    const rgb=(delta)=>'rgb('+base.map((v,k)=>Math.round(v+level+delta*(k===2?.65:1))).join(',')+')';
    grad.addColorStop(0,rgb(-10));grad.addColorStop(.42,rgb(4));grad.addColorStop(1,rgb(10));
    ctx.fillStyle=grad;ctx.fill(leaf);
    const mid=stream(.52),film=wet.createLinearGradient(mid[0],mid[1]-thickness,mid[0],mid[1]+thickness);
    film.addColorStop(0,'#a5a5a5');film.addColorStop(.43,palm?'#747474':'#878787');film.addColorStop(1,'#aaaaaa');
    wet.fillStyle=film;wet.fill(leaf);
    ctx.strokeStyle='rgba(150,164,95,.49)';ctx.lineWidth=palm?.85:.53;ctx.beginPath();ctx.moveTo(x,y);
    for(let j=1;j<=9;j++){const p=stream(j/9);ctx.lineTo(p[0],p[1]);}ctx.stroke();
    relief.strokeStyle='#a7a7a7';relief.lineWidth=1.4;relief.beginPath();relief.moveTo(x,y);
    for(let j=1;j<=9;j++){const p=stream(j/9);relief.lineTo(p[0],p[1]);}relief.stroke();
  }
  for(let i=0;i<pairs;i++){const t=.025+.933*(i+.15*rand())/pairs;leaflet(t,-1,i);leaflet(t,1,i);}
}

function drawSpray(ctx,relief,wet,tile,r) {
  const slender=tile===leafTiles.cane,compound=tile===leafTiles.rattan;
  const count=slender?14:compound?13:tile===leafTiles.sprig?10:8;
  const hues=slender?[73,96,52]:compound?[76,103,56]:tile===leafTiles.elliptic?[73,106,69]:[76,103,59];
  const lean=(r()-.5)*.20;
  function stemCenter(t){return W*(.5+(Math.sin(t*3.1+.15)-.22)*lean)-1;}
  relief.fillStyle='#777';relief.fillRect(0,0,W,H);wet.fillStyle='#9c9c9c';wet.fillRect(0,0,W,H);
  ctx.strokeStyle='rgb(89,94,57)';ctx.lineWidth=compound?2.2:2.8;ctx.beginPath();
  for(let k=0;k<=30;k++){
    const t=k/30,x=stemCenter(t),y=H*(1-t*.976);
    if(k)ctx.lineTo(x,y);else ctx.moveTo(x,y);
  }
  ctx.stroke();
  const pigment=(v)=>'rgb('+hues.map((c,i)=>Math.round(c+v*(i===2?.8:1))).join(',')+')';
  for(let j=0;j<count;j++)for(const side of [-1,1]){
    const t=(j+.40+r()*.46+(side<0?.27:0))/(count+.5),baseX=stemCenter(t),baseY=H*(1-t*.97);
    const spread=(.13+.36*Math.sin(Math.PI*(t*.76+.13))**.70)*W*(.80+r()*.24);
    const attach=spread*(.19+.09*r());
    const startX=baseX+side*attach,startY=baseY-(.7+r())*attach*.46;
    const tilt=slender?(.07+.25*r()):(.18+.56*r());
    const endX=baseX+side*spread,endY=startY-spread*tilt;
    const width=(slender?.039:compound?.061:tile===leafTiles.elliptic?.105:.081)*W*(.70+r()*.55)*(1-.3*t);
    const droop=(r()-.45)*width*1.3;
    ctx.strokeStyle=pigment(-3);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(baseX,baseY);
    ctx.quadraticCurveTo(baseX+side*attach*.34,baseY-attach*.32,startX,startY);ctx.stroke();
    function spine(q){return [startX+(endX-startX)*q,startY+(endY-startY)*q+Math.sin(q*Math.PI)*droop];}
    const leaf=new Path2D();leaf.moveTo(startX,startY);
    const taper=q=>Math.sin(Math.PI*q)**.68*(1.18-q*.37);
    const lobes=slender?10:14;
    for(let k=1;k<=lobes;k++){
      const q=k/lobes,[x,y]=spine(q);leaf.lineTo(x,y-width*taper(q)*(.94+.09*r()));
    }
    for(let k=lobes-1;k>=0;k--){
      const q=k/lobes,[x,y]=spine(q);leaf.lineTo(x,y+width*taper(q)*(.75+.19*r()));
    }
    leaf.closePath();
    const shade=(r()-.5)*27+side*3+5*t,grad=ctx.createLinearGradient(startX,startY,endX,endY);
    grad.addColorStop(0,pigment(shade-10));grad.addColorStop(.35,pigment(shade+1));grad.addColorStop(1,pigment(shade+10));
    ctx.fillStyle=grad;ctx.fill(leaf);
    // The two sides of an arching blade reflect differently. The cuticle and
    // the raised costa carry this change into the lighting of the wet shrubs.
    const ridge=new Path2D();ridge.moveTo(startX,startY);
    for(let k=1;k<=10;k++){const [x,y]=spine(k/10);ridge.lineTo(x,y);}
    const [cx,cy]=spine(.50),film=wet.createLinearGradient(cx,cy-width,cx,cy+width);
    film.addColorStop(0,'#9e9e9e');film.addColorStop(.43,slender?'#848484':'#727272');film.addColorStop(1,'#a1a1a1');
    wet.fillStyle=film;wet.fill(leaf);
    ctx.save();ctx.clip(leaf);
    const margin=new Path2D(ridge);
    margin.lineTo(endX,endY+width*2);margin.lineTo(startX,startY+width*2);margin.closePath();
    ctx.fillStyle='rgba(31,55,34,.13)';ctx.fill(margin);
    ctx.strokeStyle='rgba(173,183,133,.48)';ctx.lineWidth=slender?.63:.86;ctx.stroke(ridge);
    relief.strokeStyle=slender?'#9a9a9a':'#acacac';relief.lineWidth=slender?.91:1.45;relief.stroke(ridge);
    ctx.strokeStyle='rgba(156,172,116,.35)';ctx.lineWidth=.54;
    for(let k=1;k<8;k++){
      const q=k/9,[cx,cy]=spine(q),tip=spine(Math.min(.99,q+.16));
      for(const sy of [-1,1]){
        const vein=new Path2D();vein.moveTo(cx,cy);
        vein.quadraticCurveTo((cx+tip[0])*.5,cy+sy*width*.28,tip[0],tip[1]+sy*width*taper(q)*.8);
        ctx.stroke(vein);
        if(!slender){relief.strokeStyle='#8b8b8b';relief.lineWidth=.72;relief.stroke(vein);}
      }
    }
    ctx.restore();
    if(!slender&&r()<.19){
      const [hx,hy]=spine(.45+r()*.25);ctx.save();ctx.globalCompositeOperation='destination-out';
      ctx.beginPath();ctx.ellipse(hx,hy-width*.7,1+r(),1.1+r()*1.9,.5,0,TAU);ctx.fill();ctx.restore();
    }
  }
}

export function buildLeafAtlas(){
  const layers=[canvas2d(W*C,H*R),canvas2d(W*C,H*R),canvas2d(W*C,H*R)];
  for(let tile=0;tile<C*R;tile++){
    const cell=[canvas2d(W,H),canvas2d(W,H),canvas2d(W,H)],rand=randomStream(77183+tile*473);
    if(tile>=12)drawSpray(...cell,tile,rand);
    else if([leafTiles.fern,leafTiles.feather,leafTiles.lacy].includes(tile))drawFrond(...cell,tile,rand);
    else drawSkin(...cell,tile,rand);
    for(let j=0;j<3;j++)layers[j].drawImage(cell[j].canvas,(tile%C)*W,Math.floor(tile/C)*H);
  }
  const maps=layers.map((layer,i)=>canvasTexture(layer.canvas,i===0));
  for(const map of maps){map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping;map.anisotropy=4;}
  return {map:maps[0],bumpMap:maps[1],roughnessMap:maps[2]};
}
