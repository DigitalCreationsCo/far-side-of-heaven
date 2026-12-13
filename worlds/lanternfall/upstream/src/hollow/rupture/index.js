// Coordinates d measure distance out of the broken section, in metres.
// The opposing faces share the deck spacing, ripped pipe locations and
// principal scar. The longer fragments alternate across the two faces.
const tau=2*Math.PI;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

export function build(b, z, sign) {
  const front=z<0, random=b.rand;
  const dice=(a,k)=>a+(k-a)*random();
  const grade=()=>dice(.46,1.15);
  const P=(x,y,d)=>[x,y,z+sign*d];
  const cut=(m,sections,c=1)=>b.loft(m,sign===1?sections:sections.reverse(),c);
  const ox=front?16:-19, oy=front?-7:13;
  const radius=front?29:37;
  const intensity=front?.78:1.13;
  const sides=[-1,1];
  b.level=0;
  cut('black',[[z-.86*sign,0,0,114,86,.34],[z+.68*sign,0,0,113,85,.34]],.56);

  // Ribs behind the decks and wide webs between the pressure hulls.
  for(const s of sides) {
    for(let j=0;j<4;j++){
      const x=s*(24+j*23);
      const y=j===3?65:78;
      b.block('slate',P(x,0,1.2),[j===1?8.2:5,y*2,3],undefined,.62);
      b.block('bronze',P(x-s*2.2,0,2.9),[1.8,y*2,1.7],undefined,.55);
      for(let k=-3;k<=3;k++){
        const h=k*y*.26;
        b.box('iron',P(x,h,3),[8.4,3.5,1.5],undefined,grade());
      }
    }
  }

  // Twenty-six interrupted storeys. Deep rooms are black, a few strips of
  // emergency light still catch the rims. Floor lips peel away independently.
  for(let n=0;n<26;n++) {
    const y=(n-12.5)*6;
    const span=103-Math.max(0,Math.abs(y)-50)*1.25;
    const gap=Math.sqrt(Math.max(0,radius*radius-(y-oy)**2));
    for(const s of sides){
      const boundary=ox+s*gap;
      const width=span-s*boundary;
      const count=width>92?3:2;
      let start=boundary;
      for(let j=0;j<count;j++){
        const end=j===count-1?s*span:boundary+s*width*(j+dice(.78,1.21))/count;
        const len=Math.abs(end-start);
        const x=(start+end)*.5, h=dice(1.1,1.8);
        const scar=Math.max(0,1-Math.abs((y-oy)*.76+sign*(x-ox)*.49)/66);
        const d=4.2+dice(0,4.6)+scar*dice(0,11);
        const tilt=dice(-.018,.018)+.18*scar*(random()-.5);
        const r=[tilt*1.7*sign,0,tilt];
        b.block(n%5?'iron':'armor',P(x,y,d*.5),[len-.15,h,d],r,grade());
        b.beam('slate',P(start,y-4,.6),P(start+.45,y+.6,d-.3),1.43,2.3);
        if(random()<.72){
          const f=dice(.23,.91);
          const lit=random()<scar*.65;
          b.box(lit?'hot':random()<.38?'amber':'black',P(x,y-1.25,d*.4),[len*f,lit?1.9:.85,1.5],r,(lit?intensity:.42)*grade());
        }
        if(random()<.4+scar*.22){
          b.beam(random()<scar?'hot':'steel',P(x-len*.35,y-len*.35*tilt,d-.32),
            P(x+len*.32,y+len*.32*tilt,d+.16),.72,.69,grade()*intensity);
        }
        b.level=1;
        for(let k=-1;k<=1;k++) {
          const u=x+len*k*.29;
          const m=random();
          b.block(m<.1?'lamp':m<.3?'copper':'slate',P(u,y-3.2,2.85),
            [m<.1?2.3:len*dice(.08,.21),m<.1?.64:dice(2,4.3),dice(1.78,4.5)],undefined,grade()*.71);
          if(m>.72) b.rod('steel',P(u,y-5,2),P(u+1,y-.45,d*.77),.29);
        }
        b.level=0;
        start=end;
      }
    }
  }

  // Split service trunk. Short arcs of alternating radius expose torn
  // corrugations and the black cavity inside the fractured copper collars.
  const polar=(a,r,d)=>P(ox+Math.cos(a)*r,oy+Math.sin(a)*r,d);
  b.rod('black',P(ox,oy,.3),P(ox,oy,4.9),radius*.84,.4);
  const phi=front?.54:-.79;
  for(let j=0;j<30;j++){
    const a=j*tau/30+phi, u=a+tau/30;
    const loss=Math.cos(a-phi)*sign;
    const l=7+Math.max(0,loss)*14+dice(0,7);
    const r=radius-2+dice(-4.2,2.1)+8*Math.sin(a*3+.5)+4*Math.cos(a*5);
    const p=polar(a,r,l), q=polar(u,r,l+dice(-3,3));
    b.beam(j%3?'slate':'bronze',polar(a,r,0),p,4.7,3.5,grade());
    if(loss<.32)b.beam(loss<-.36?'hot':'slate',p,q,3.1,4.3,intensity*grade());
    if(loss>-.47) {
      b.beam('iron',polar(a,r-8,4),polar(u,r,l),2,2.7,grade());
      b.beam(j%4?'bronze':'hot',polar(a,r-8,6),polar(u,r-8,6),2.75,3.7,grade());
    }
    if(j%3===1){
      const m=polar(a,r+1,l+dice(2,20));
      b.rod('copper',p,m,1.51);
      b.rod(random()<.57?'hot':'steel',mix(p,m,.88),m,1.67);
    }
    if(loss<.3) {
      b.beam('hot',polar(a,r-5,3),polar(u,r+1,l-2),4,4,intensity*dice(.22,1.49));
    }
    b.level=1;
    b.rod('steel',polar(a,r+2,1),polar(a,r+2,l+1),.56,.63);
    b.rod('black',polar(a,r-3,1),polar(a,r-2,l+1.34),.73);
    b.level=0;
  }
  for(let j=0;j<9;j++){
    const a=j*tau/9+phi, r=dice(4,radius*.5);
    const v=polar(a,r,5.4);
    b.rod('iron',polar(a,r,4),v,2.95,.57);
    b.rod(j%4?'black':'hot',v,polar(a,r,5.78),2.3,.76);
  }

  // Collapse the service trunk across the decks. The black graphite liner
  // is eclipsed in part by the collapsed lands, with broken hot edges.
  for(let j=0;j<17;j++) {
    const a=j*tau/17+phi,h=a+tau/17;
    const thick=radius*(.72+.14*Math.sin(3*a));
    const u=polar(a,thick,6),v=polar(h,thick+3,7);
    const w=polar(h,thick+6,dice(7,19));
    b.patch('black',[P(ox,oy,8),u,v],.37);
    b.patch(j%4?'slate':'iron',[u,v,w],grade()*.43);
  }
  for(let j=0;j<6;j++) {
    const h=8*j-21;
    const a=P(ox-radius*.76,oy+h,8),u=P(ox+h*.19,oy+h-7,13+j),c=P(ox+radius*.65,oy+h-12,6+j);
    b.beam(j%2?'slate':'black',a,u,3.18,4.8,.59);
    b.beam('iron',u,c,3.46,2.12,.39);
    if(j===2||j===4)b.rod('hot',mix(a,u,.36),u,.92,.8);
  }

  // The cut follows the original octagon. Each broken panel tapers from
  // its clamped foot to a kink and a thin, incandescent, offset tooth.
  const outline=[[111,55],[74,83],[-74,83],[-111,55],[-111,-55],[-74,-83],[74,-83],[111,-55]];
  for(let j=0;j<8;j++){
    const a=outline[j], c=outline[(j+1)%8];
    const alongX=Math.abs(c[0]-a[0])>60;
    const count=alongX?10:j%2?8:4;
    const thickness=j%2?2.4:3.7;
    const flare=(front?1:-1)*sign;
    for(let k=0;k<count;k++) {
      const t=(k+.5)/count, margin=j%2?1:.982;
      const [x,y]=mix(a,c,t).map(v=>v*margin);
      const wave=Math.sin(x*.029+y*.038+phi)*flare;
      const depth=dice(7,16)+Math.max(0,wave)**1.6*dice(15,39);
      const bx=x*(1-dice(.01,.09)),by=y*(1-dice(.01,.08));
      const tx=bx*dice(.72,1.02),ty=by*dice(.75,1.02);
      const hw=alongX?6.9:thickness,hh=alongX?thickness:j%2?6.7:3.27;
      const p=P(x,y,-2.6), q=P(bx,by,depth*.64), e=P(tx,ty,depth);
      cut(k%5===2?'bronze':k%3?'iron':'armor',[
        [p[2],x,y,hw,hh],[q[2],bx,by,hw*.92,hh*.92],
        [e[2],tx,ty,hw*.12,hh*.18]],grade());
      const hand=random()>.5?1:-1;
      const corner=P(bx+hw*.81*hand,by+hh*.81*hand,depth*.64);
      b.beam(random()<.51?'hot':'steel',corner,e,1.75,1.45,intensity*grade());
      b.beam('slate',P(x*.9,y*.9,0),q,3.5,3.25,.76);
      const middle=P(x*.94,y*.94,depth*.3);
      b.beam('bronze',middle,P(x*.82,y*.82,1),2.75,2.75);
      if(wave>.58){
        // Severed truss outruns its sheeting. One side is pulled askew.
        const tmax=Math.min(depth+dice(8,22),62.5);
        const v=P(tx*.94,ty*.92,tmax);
        const foot=P(x*.78,y*.78,-1);
        b.beam('iron',foot,v,4.35,3.41,grade());
        b.beam('armor',corner,mix(foot,v,.66),2.38,2.15,dice(.5,1));
        b.beam('hot',mix(foot,v,.94),v,4.52,3.57,intensity);
      }
      b.level=1;
      b.beam('steel',P(x*.98,y*.98,-1),corner,.58,.85,.6);
      b.beam(random()<.22?'hot':'black',middle,P(tx*.92,ty*.94,depth*dice(.68,1)),1.23,.89);
      b.level=0;
    }
  }

  // Cut bundles emerge from fixed saddles, curl and separate into loose ends.
  // Cable mates share the same neutral path until the last few metres.
  function bundle(x,y,ax,ay,d0,reach,number){
    const phase=dice(0,tau);
    const width=dice(3.8,7);
    const depth=reach-d0;
    const path=(t,n)=>{
      const wave=Math.sin(t*5.3+phase)*width*t;
      const spread=(1+Math.max(t-.61,0)*9)*n;
      return P(x+ax*t*t+wave+spread,y+ay*t*t+Math.sin(t*4.7)*width-.6*spread,d0+depth*(t+.045*Math.sin(t*7)));
    };
    b.block('iron',P(x,y,d0*.5),[8,7,d0+2]);
    b.rod('bronze',P(x,y,d0),P(x,y,d0+1.7),3.53);
    for(let i=0;i<number;i++){
      const n=i-(number-1)*.5;
      const length=i===0?.985:dice(.68,.94);
      const radius=i===0?1.18:.64;
      const mat=i===0?'bronze':i%2?'steel':'black';
      const tint=grade();
      for(let k=0;k<11;k++) {
        const a=path(k*length/11,n), c=path((k+1)*length/11,n);
        b.rod(mat,mix(a,c,-.024),mix(a,c,1.024),radius,tint);
        if(k===10) b.rod('hot',mix(a,c,.84),c,radius+.12,dice(.57,1.63)*intensity);
        if(k===5||k===7){
          b.level=1;
          b.rod('iron',mix(a,c,.61),mix(a,c,.79),radius+.19);
          b.level=0;
        }
      }
    }
  }
  for(const s of sides){
    bundle(71*s,42*sign,-20*s,-18*sign,13,dice(50,61),4);
    bundle(82*s,-23*sign,-25*s,-23*sign,11,dice(39,57),3);
    bundle(17*s,-64,20*s,21,10,dice(35,60),3);
  }
  // Long strips of delaminated outer plating peel obliquely out of the
  // silhouette, with a different shear at each of the four cut faces.
  const sense=sign*(front?1:-1);
  function peel(x,y,nx,ny,span,strike,reach,shred){
    const root=(w,l,h)=>P(x-ny*w+nx*h,y+nx*w+ny*h,l);
    let prev=null;
    for(let j=0;j<=shred;j++){
      const f=j/shred,w=span*(f-.5), curl=Math.sin(f*Math.PI);
      const bend=reach*(.3+.58*curl+.32*random());
      const ends=strike*(.32+.54*curl+.38*random()**2);
      const slide=span*.18*f+3*random();
      const a=root(w,-3,-5), m=root(w+slide*.25,bend*.38,2+curl*6);
      const t=root(w+slide,bend,ends);
      if(prev){
        const [c,n,q]=prev;
        b.patch(j%5?'iron':'bronze',[c,a,m,n],.37+random()*.31);
        b.patch(j%4?'slate':'armor',[n,m,t,q],.47+random()*.58);
        b.beam(j%3?'steel':'hot',q,t,1.12,1.31,grade());
        if(j%2){
          b.beam('black',root(w,-4,-6),m,2.1,2.6);
          b.rod(j%3?'bronze':'iron',m,mix(m,t,dice(.83,1.66)),1.7);
        }
      }
      prev=[a,m,t];
    }
    const a=root(0,-4,-7),c=root(span*.32,reach*.65,strike*.49),t=root(span*.76,reach*1.24,strike*1.3);
    b.beam('iron',a,c,7.1,6.3);b.beam('bronze',c,t,3.7,5.1);
    b.beam('hot',mix(t,c,.11),t,3.85,5.32,intensity);
    b.rod('iron',root(span*.3,-6,-12),mix(c,t,.41),2.61);
  }
  peel(113*sense,-13,sense,0,72,front?43:59,front?66:72,11);
  peel(-23*sense,85*sign,0,sign,95,front?33:48,62,15);
  peel(-113*sense,20,-sense,0,43,27,44,9);
  bundle(98*sense,-31,60*sense,-51,4,91,4);
  bundle(62*sign,72,-62*sign,39,12,84,3);
  // Only the forward break also exposes the two under-keel castings.
  if(front)for(const s of sides) {
    const x=21*s;
    cut('black',[[z-sign,x,-125,13,16,.34],[z+sign*2,x,-125,12,15,.34]]);
    for(let i=0;i<13;i++){
      const a=tau*i/13, u=x+Math.cos(a)*9, v=-125+Math.sin(a)*12;
      const depth=dice(4,25)+Math.max(0,sign*s)*9;
      const p=P(u,v,-1), q=P(u+dice(-4,4),v+dice(-3,3),depth);
      b.beam(i%3?'iron':'bronze',p,q,3,4.9,grade());
      b.beam(i%4?'hot':'steel',mix(p,q,.87),q,3.17,5,grade());
    }
    bundle(x,-121,8*s,4,7,dice(31,44),2);
  }
  b.level=0;
}
