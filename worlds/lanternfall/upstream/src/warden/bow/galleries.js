import { V, basis, section, sides } from './shell.js';

function wall(s,z) {
  function x(t) {const {w,recess}=section(t);return s*(w-recess);}
  const p=V(x(z),0,z), along=V(x(z+.1)-p.x,0,.1).normalize().multiplyScalar(-s);
  return basis(p,along,V(0,1,0),along.clone().cross(V(0,1,0)));
}

function windows(k,s,start,stop,row) {
  const n = Math.floor((stop-start)/1.52);
  const d = (stop-start)/n, y=(row-2.5)*3.58;
  // Cabins and shared spaces alternate, with individual unlit windows.
  let type='lamp', remaining=0, lit=1, height=1, width=.73;
  for (let i=0;i<n;++i) {
    if (--remaining<=0) {
      remaining=3+Math.floor(k.rand()*9);
      const r=k.rand();
      type=r>.55?'lamp':(r<.09?'blue':'ice');
      height=.72+k.rand()*.63;
      lit=.39+k.rand()*.95;
      width=.64+k.rand()*.33;
    }
    const z=start+(i+.5)*d;
    if (section(z).sill < Math.abs(y)+1.14) continue;
    const {at,q}=wall(s,z);
    const p=i%8, occupied=k.rand()>.114;
    const w=(p===0||p===7) ? width*.76 : width;
    k.chip(at(0,y,.18), [w+.265,height+.31,.39],'iron',q);
    k.chip(at(0,y,.397),[w,height,.077],occupied?type:'glass',q,lit*(.74+k.rand()*.34));
    if (p===0||p===2||remaining===2)
      k.chip(at(0,y-height*.53,.49),[w+.31,.095,.38],p===0?'mist':'ti',q);
    if (p===1 && occupied)
      k.chip(at(.079,y,.458),[.075,height,.081],'steel',q);
  }
}

function galleryStrips(k,s) {
  for (let z=-628;z< -296;z+=6) {
    const p=wall(s,z), q=wall(s,z+6);
    const h=section(z).sill;
    for (let r=-3; r<=3; ++r) {
      const y=r*3.58;
      if (Math.abs(y)>h-.3) continue;
      const lip = r%3===0;
      k.beam(p.at(0,y,.69),q.at(0,y,.69), lip?2.87:1.67, lip?.44:.187, lip?'slate':'steel');
      if (lip) k.pipe(p.at(0,y,2.08),q.at(0,y,2.08),.136,r>0?'ti':'copper');
    }
    if (h>11.9) {
      for (const u of sides) {
        const a=p.at(0,u*11.45,3.61),b=q.at(0,u*11.45,3.61);
        k.pipe(a,b,.32,u>0?'steel':'ti');
        k.pipe(p.at(0,u*11.49,4.19),q.at(0,u*11.49,4.19),.117,u>0?'copper':'gold');
      }
    }
  }
}

function strut(k,s,z,index) {
  const {sill,recess}=section(z);
  const p=wall(s,z);
  const h=sill+.96;
  const large=index%3===1;
  const a=p.at(0,-h,recess*.70), b=p.at(0,h,recess*.70);
  k.beam(a,b,large?4.5:2.4,recess*.87,'iron');
  for (const y of sides) {
    const top=p.at(-s*1.4,y*h,recess+1.21), middle=p.at(s*1.67,y*.42,recess-.07);
    k.beam(top,middle,2.69,1.62,large?'mist':'steel');
    k.pipe(p.at(-s*2.34,y*h,recess+1.23),p.at(s*.63,y*.42,recess+.39),.21,'silver');
    k.box(p.at(-s*1.4,y*h,recess+1.04),[3.98,1.68,2.31],large?'ivory':'slate',p.q);
    k.chip(p.at(-s*1.41,y*h,recess+2.32),[2.58,.3,.21],y>0?'ice':'amber',p.q,.86);
  }
  k.box(p.at(0,0,recess+.59),[4.73,2.36,1.83],'cobalt',p.q);
  k.chip(p.at(.19,0,recess+1.55),[2.54,1.39,.174],'iron',p.q);
  for (let n=-2;n<=2;n++) k.chip(p.at(n*.44+.19,0,recess+1.7),[.19,1,.18],'silver',p.q);
  if (!large) return;
  // Paired emergency capsules cradle against the cut edge of the plenum.
  for (const sign of sides) {
    const j=sign*5.19;
    k.box(p.at(j,0,recess*.43),[3.74,sill*1.78,3.34],'navy',p.q);
    for (let i=-2;i<=2;++i) {
      const y=i*3.47;
      k.ball(p.at(j,y,recess*.63),[3.35,2.96,4.94],'mist',p.q);
      k.box(p.at(j,y,recess*.63+1.77),[2.53,1.87,1.39],i===0?'ochre':'ivory',p.q);
      k.chip(p.at(j,y+.23,recess*.63+2.47),[1.64,.46,.14],'glass',p.q);
      k.chip(p.at(j-.78,y-.29,recess*.63+2.474),[.36,.093,.149],'amber',p.q,.8);
    }
  }
}

export function galleries(k) {
  for (const s of sides) {
    galleryStrips(k,s);
    const stations = [-611,-587,-555,-516,-486,-455,-421,-385,-359,-323,-300];
    for (let j=0;j<stations.length;++j) {
      const z=stations[j];
      strut(k,s,z,j);
      const next=stations[j+1] ?? -289;
      const start=z+(j%3===1 ? 7:1.83);
      const end=next-((j+1)%3===1 ? 7:1.83);
      if (end-start<3) continue;
      for (let r=0; r<6; ++r) windows(k,s,start,end,r);
      const n=Math.floor((end-start)/8);
      for (let i=0;i<n;++i) {
        const zz=start+(end-start)*(i+.5)/n;
        const {at,q}=wall(s,zz), h=section(zz).sill;
        k.chip(at(0,0,1.36),[.49,h*1.96,.67],'ti',q);
        for (const r of sides) {
          k.box(at(0,r*10.34,2.77),[1.06,1.32,3.91],'slate',q);
          k.chip(at(0,r*10.22,4.78),[.62,.57,.23],r>0?'lamp':'amber',q,.55);
        }
      }
    }
    for (let i=0;i<13;++i) {
      const z=-648+i*2.62, {at,q}=wall(s,z);
      const h=section(z).sill;
      k.box(at(0,0,1.37),[2.38,h*1.94,2.95],'iron',q);
      for (let j=-2; j<=2; ++j) {
        k.chip(at(0,.32*h*j,2.97),[2.21,.85,.37],j===0?'ochre':'steel',q);
        if (j===1 && i%3===0) k.chip(at(0, .32*h,3.2),[1.44,.24,.11],'amber',q);
      }
    }
  }
}
