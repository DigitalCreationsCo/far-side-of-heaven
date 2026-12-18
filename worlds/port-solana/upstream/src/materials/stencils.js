import {drawSigil,drawType} from '../ui/meridian.js';
import {type} from './type.js';

export const stencils=['pad_marking','pad_number','lane_glyph','drone_perch',
  'handle_wear','threshold_wear','docking_axis','heritage_plaque'];
export function stencil(g,i,r,dot,stroke){
  const frost='#f4f5ec',teal='#b0ebdd',gold='#ffbb74',coal='#0a202a';
  const text=(s,y,h,c)=>type.draw(g,s,-type.measure(s,h)*.5,y,h,c);
  const arc=(x,y,rad,s,e,w,c)=>{
    g.lineWidth=w;g.strokeStyle=c;g.beginPath();g.arc(x,y,rad,s,e);g.stroke();
  };
  g.lineCap='butt';
  if(i===32){
    for(let q=0;q<4;q++){
      arc(0,0,210,.064,1.505,7,frost);
      arc(0,0,170,.34,1.24,3,gold);
      stroke(0,146,0,223,11,gold);
      for(let k=0;k<10;k++){
        g.rotate(Math.PI/20);
        stroke(0,196,0,k===4?181:189,3,frost);
      }
    }
    text('A7',-55,94,frost);text('LAND',66,19,teal);
  }else if(i===33){
    text('08',-113,186,frost);text('NORTH',118,31,gold);
    stroke(-204,97,204,97,5,frost);
  }else if(i===34){
    for(let j=0;j<2;j++){
      const y=-213+j*76;
      for(const s of [-1,1])stroke(0,y,124*s,y+109,j?11:26,j?teal:frost);
    }
    text('150',79,82,frost);stroke(-130,199,130,199,7,teal);
  }else if(i===35||i===39){
    g.fillStyle=coal;g.beginPath();g.roundRect(-211,-217,422,434,19);g.fill();
    g.lineWidth=4;g.strokeStyle=i===39?gold:teal;g.stroke();
    drawSigil(g,-68,-182,136,teal);
    const name=i===35?'ROOST':'ARCHIVE';
    text(name,-4,i===35?53:42,frost);
    stroke(-166,81,166,81,2,'#8ab6ab');
    drawType(g,i===35?'PERCH   /   04':'BAY   /   1986',-158,122,30,gold);
    for(const x of [-187,187])for(const y of [-193,193])dot(x,y,3,'#e2d7b6');
  }else if(i===36){
    // Oil transferred by the five fingertips and a few cleaning sweeps.
    for(let j=0;j<5;j++){
      const x=j===4?-84:75-23*j,y=j===4?65:-144+74*j;
      for(let k=1;k<18;k++)arc(x,y,2.97*k,r()*2.2,4.7+r(),1.56,'#66544566');
    }
    for(let j=0;j<64;j++){
      const y=304*r()-152;
      stroke(-110*r(),y,150*r(),y+10,1.94,'#a2a5a328');
    }
  }else if(i===37){
    for(let j=0;j<965;j++){
      const x=440*r()-220,y=168*(r()+r()-1);
      stroke(x,y,x+27*r()-9,y-51*r(),r()*2.3+.5,j%3?'#392d1e55':'#c4c0aa71');
    }
  }else if(i===38){
    for(const s of [-1,1]){
      stroke(0,70*s,0,213*s,10,frost);
      stroke(59*s,0,216*s,0,6,gold);
      for(const t of [-1,1])stroke(0,94*s,58*t,131*s,11,frost);
    }
    arc(0,0,49,0,6.2832,6,teal);
  }
  if(i<=34||i===38){
    g.globalCompositeOperation='destination-out';
    for(let k=0;k<1490;k++)dot(r()*460-230,r()*460-230,r()*2.8,'#0008',.49,-.37);
  }
}
