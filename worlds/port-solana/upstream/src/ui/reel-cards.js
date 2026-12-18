// Vector titles for the offline camera. No DOM snapshots or external assets.
import {logo} from './graphics.js';
import {sigilPath,displayFont} from './meridian.js';

const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const tau=Math.PI*2;
export async function reelCards(width,height){
  const plate=document.createElement('canvas');plate.width=width;plate.height=height;
  const c=plate.getContext('2d',{alpha:false}),cx=width*.5,cy=height*.5;
  const title=new Image();
  const artwork=logo.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" color="#f4f6ef" ')
    .replace('width="668" height="156"','width="2672" height="624"');
  title.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(artwork);
  await title.decode();
  const vanes=sigilPath.split(' ').reduce((r,p)=>{
    if(p.startsWith('M'))r.push('');r[r.length-1]+=p+' ';return r;
  },[]).map(d=>new Path2D(d));
  function bloom(x,y,r,color,level=1){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+color+','+level+')');
    g.addColorStop(.24,'rgba('+color+','+level*.24+')');
    g.addColorStop(1,'rgba('+color+',0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function caption(text,y,px,tracking,alpha,weight=400){
    c.save();c.translate(0,y);c.textAlign='center';c.textBaseline='middle';
    c.font=weight+' '+px+'px '+displayFont;c.letterSpacing=tracking+'px';
    c.fillStyle='rgba(207,242,239,'+alpha+')';c.fillText(text,tracking/2,0);c.restore();
  }
  // The two orbital ellipses cross the horizontal at the same point as the
  // sunrise Thread. Satellites move continuously at unequal angular rates.
  function orbits(t,end){
    c.save();c.rotate(-.205);c.translate(0,2160-t*29);
    for(let j=0;j<3;j++){
      const r=1770+j*107;
      c.beginPath();c.arc(0,0,r,Math.PI,2*tau);
      c.lineWidth=j===1?1.8:1;c.strokeStyle=['#68a7be31','#8ad4ef64','#83afc31c'][j];c.stroke();
      for(let i=0;i<59;i++){
        const a=-.72+i*.024+t*(j===1?.069:-.036);
        const x=r*Math.sin(a),y=-r*Math.cos(a);
        const pulse=.38+.28*Math.sin(i*514.47+j*11+t*6);
        c.globalAlpha=pulse;c.fillStyle='#c0eefa';
        c.fillRect(x,y,1.7,1.7);c.globalAlpha=1;
      }
      if(j===1){
        const a=(end?-.29:.4)+(end?.49:-.58)*t,x=r*Math.sin(a),y=-r*Math.cos(a);
        bloom(x,y,202,'91,201,226',.26);bloom(x,y,28,'186,244,255',.82);
        c.fillStyle='#eefeff';c.beginPath();c.arc(x,y,2.6,0,tau);c.fill();
      }
    }
    c.restore();
  }
  function emblem(t){
    c.save();c.translate(0,-62);const size=181+11*t;
    c.scale(size*.01,size*.01);
    for(const [i,path] of vanes.entries()){
      const u=ease((t-.024*(i%3))/.37);
      c.save();c.rotate((i%2?1:-1)*(1-u)*.51);c.scale(.82+.18*u,.82+.18*u);
      c.translate(-50,-50+(i%2?1:-1)*(1-u)*10);
      c.globalAlpha=u;c.fillStyle=i===6?'#ffcb89':'#d9fff6';c.fill(path);c.restore();
    }
    c.restore();
    caption('MERIDIAN',95,33,16,ease((t-.16)*4),500);
  }
  return (canvas,id,u)=>{
    const end=id==='title',opening=id==='sigil';
    if(!end&&!opening){
      const fade=id==='sunrise'?ease(u*16):id==='night'?ease((1-u)*14):1;
      if(fade===1)return canvas;
      c.fillStyle='black';c.fillRect(0,0,width,height);
      c.globalAlpha=fade;c.drawImage(canvas,0,0);c.globalAlpha=1;
      return plate;
    }
    c.save();c.translate(cx,cy);
    c.fillStyle='#03080f';c.fillRect(-cx,-cy,width,height);
    bloom(0,-92,850,'22,88,108',.37);
    bloom(-530,425,920,'27,103,134',.27);
    bloom(884,116,660,'230,151,91',.14);
    orbits(u,end);
    if(opening)emblem(u);
    if(end){
      c.globalAlpha=ease(u*5.5);const w=872+u*19,h=w*156/668;
      c.drawImage(title,-w*.5,-h*.5-45,w,h);c.globalAlpha=1;
      caption('built from scratch in a browser',128,27,4.2,ease((u-.18)*4)*.87);
    }
    c.fillStyle='rgba(0,0,0,'+(1-ease(Math.min(u/.12,(1-u)/(end?.22:.14))))+')';
    c.fillRect(-cx,-cy,width,height);c.restore();return plate;
  };
}
