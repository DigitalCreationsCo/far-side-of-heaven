import {refit,repairSite,splice} from './refit.js';
import * as THREE from 'three';

export const signs=[-1,1], tau=Math.PI*2;
export const V=(...p)=>new THREE.Vector3(...p);
const lerp=(a,b,t)=>a+(b-a)*t;

// Curved plates are submitted as surfaces. Their latches, inspection panels,
// window shutters, service lines and countersunk studs are separate instances.
export function shop(k){
  const bins=new Map(),repairs=refit(k);
  function face(c,a,b,d,e){
    let p=bins.get(c);
    if(!p)bins.set(c,p=[]);
    p.push(a.x,a.y,a.z,b.x,b.y,b.z,d.x,d.y,d.z,d.x,d.y,d.z,e.x,e.y,e.z,a.x,a.y,a.z);
  }
  function flush(){
    for(const [c,coords] of bins){
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      geo.computeVertexNormals();
      k.mesh(geo,c);
    }
    bins.clear();repairs.flush();
  }
  // The four input corners wind around the outside. Frame Z follows the
  // vessel's long axis and frame Y points out through the armour.
  function plate(a,b,d,e,finish,thick=.24,repair=null){
    const x=b.clone().sub(a), z=e.clone().sub(a);
    const w=x.length(), l=z.length();
    x.normalize();
    const y=z.clone().cross(x).normalize(); z.crossVectors(x,y);
    const rot=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
    const P=(u,v,h=0)=>a.clone().lerp(b,u).lerp(e.clone().lerp(d,u),v).addScaledVector(y,h);
    const dx=.036/w,dz=.038/l;
    const inn=[P(dx,dz,-.036),P(1-dx,dz,-.036),P(1-dx,1-dz,-.036),P(dx,1-dz,-.036)];
    const top=[P(2*dx,2*dz,thick),P(1-2*dx,2*dz,thick),P(1-2*dx,1-2*dz,thick),P(2*dx,1-2*dz,thick)];
    face('iron',a,e,d,b);
    if(repair)repairs.painted(top,repair.finish??finish,repair);
    else face(finish,top[0],top[3],top[2],top[1]);
    for(let j=0;j<4;j++){
      const next=(j+1)%4;
      face(j%2?'slate':'mist',inn[j],top[j],top[next],inn[next]);
    }
    function chip(u,v,ww,ll,hh,c,offset=0,gain){
      k.chip(P(u,v,thick+offset+hh*.5-.008),[ww,hh,ll],c,rot,gain);
    }
    return {P,chip,w,l,rot,thick,repair};
  }
  return {face,flush,plate};
}

export function armourFit(k,f,pattern,age){
  if(f.repair?.inner)return splice(k,f,f.repair);
  const {w,l,chip}=f;
  // Steel corners, captive latches and uneven repair strips.
  const offX=Math.min(.28,.192/w),offZ=Math.min(.3,.21/l);
  const stud=Math.min(w*.095,.119);
  for(const a of [offX,1-offX])for(const b of [offZ,1-offZ]){
    chip(a,b,stud,stud,.039,k.rand()<age*.094?'copper':'steel');
  }
  const n=k.rand();
  if(n<.113&&w>1.5 && l>3){
    const u=.31+k.rand()*.38,v=.32+k.rand()*.36;
    const boxW=Math.min(.74+k.rand()*1.41,w*.465),boxL=Math.min(.77+k.rand()*2.29,l*.525);
    const blades=3+Math.floor(k.rand()*6);
    chip(u,v,boxW,boxL,.056,'charcoal');
    const axial=k.rand()<.42;
    for(let t=0;t<blades;t++){
      const f=(t+.5)/blades-.5;
      const c=t===blades-1?'mist':k.rand()<.57?'steel':'ti';
      if(axial)chip(u+f*boxW/w,v,boxW*.689/blades,boxL*.88,.104,c,.018);
      else chip(u,v+f*boxL/l,boxW*.854,boxL*.673/blades,.116,c,.018);
    }
  }else if(n<.233 && w>1.61 && l>4){
    const u=.28+.44*k.rand(),v=.24+.52*k.rand();
    const dw=Math.min(w*.45,.59+k.rand()*.92),dl=.79+k.rand()*1.06;
    chip(u,v,dw,dl,.043,'iron');
    chip(u,v,dw-.126,dl-.144,.082,k.rand()<.68?pattern:'mist',.012,.76+.24*k.rand());
    const side=k.rand()<.5?1:-1;
    for(const s of signs)chip(u+.413*dw/w*side,v+s*.252*dl/l,.118,.219,.137,'ti',.012);
    chip(u-.334*dw/w*side,v,.093,.193,.112,'slate',.011);
  }else if(n<.287&&w>1.38 && l>3.46){
    const u=.25+k.rand()*.47,v=.24+k.rand()*.32;
    for(let m=0;m<3;m++){
      const dw=.31+k.rand()*.62,x=u+.061*m;
      chip(x,v+.096*m,dw,.104,.058,m===2?'ochre':'mist');
      chip(x,v+.096*m+.023,dw*.727,.046,.073,'steel');
    }
  }else if(n<.422){
    for(const s of signs)chip(.5+s*.16,.19,Math.min(.145,w*.126),.21,.054,s===1?'ochre':'slate');
  }
  if(k.rand()<age*.35){
    const s=k.rand()<.5?1:-1,u=.5+s*.39;
    for(let t=0;t<3;t++)chip(u+k.rand()*.08*s,.136+t*.022,.037,l*(.022+k.rand()*.076),.018,t?'ti':'slate');
  }
}

// Each row describes the half-beam, the top and bottom envelopes, and the
// depth of the equatorial recess. The two ends are deliberately dissimilar.
const profile=[
  [-147,3.8,5.6,3.5,1.8],[-139,7.3,7.2,5.8,2.9],
  [-126,11,9.1,7.1,3.5],[-115,12.8,10.1,8.1,3.8],
  [-99,14.7,11.95,9.6,4.25],[-80,16.55,13.7,11.65,4.4],
  [-67,18,14.74,14.07,4.55],[-54,20.4,15.6,15.6,4.56],
  [-42,22,16.1,15.8,4.55],[-23,22.5,16.1,16.1,4.55],
  [-8,20.2,14.55,15,4.45],[6,18.6,13.5,13.7,4.4],
  [21,17.9,11.8,13,4.03],[39,18.92,10.13,11.8,3.8],
  [48,16.8,9.1,10.1,3.17],[58,11.65,8.1,8.6,2.6]
];
function at(z,i){
  let j=1;
  while(j<profile.length-1 && z>profile[j][0])j++;
  const p=profile[j-1],q=profile[j];
  return lerp(p[i],q[i],(z-p[0])/(q[0]-p[0]));
}
const contour=[[0,1],[.26,1],[.504,.942],[.727,.792],[.923,.479],[1,.129],[.974,0],[.845,0]];
function edge(s,u,z,j){
  const h=at(z,u>0?2:3), lip=at(z,4),[x,y]=contour[j];
  return V(s*x*at(z,1),u*(lip+y*(h-lip)),z);
}
const alloy=['ivory','mist','frost','slate'];
function paint(i,s,u,m,n,z,r){
  const base=u>0?'ivory':'mist';
  if(n>=6)return 'navy';
  if(n===5)return z< -132?'ti':m%7===2?'navy':'cobalt';
  const band=z+(n-2)*(i%2?5.2:-3.8)+(s<0?2:0);
  if((n===2 && z< -29+i*3 && z> -146+i*4)||(n===3 && z< -61 && z> -107-i*4)
    ||Math.abs(band+21+i*4)<(i%3===2?14:8)||i%2 && band> -78 && band< -67)return 'cobalt';
  if(n===0&&m>15&&m<22)return 'navy';
  if(r<.072)return alloy[Math.floor(r*53)];
  if(n===4&&z> -30)return r<.32?'slate':'navy';
  return base;
}

export function carapace(k,g,i,age){
  const zs=[];
  for(let j=1;j<profile.length;j++){
    const a=profile[j-1][0],b=profile[j][0],steps=Math.ceil((b-a)/7.6);
    for(let n=0;n<steps;n++)zs.push(lerp(a,b,n/steps));
  }
  zs.push(profile.at(-1)[0]);
  for(const s of signs){
    for(let m=0;m<zs.length-1;m++){
      const z=zs[m],end=zs[m+1];
      for(const u of signs){
        for(let n=0;n<contour.length-1;n++){
          const j=n+(u===s?0:1),l=n+(u===s?1:0);
          const c=paint(i,s,u,m,n,z,k.rand());
          const repair=u===1&&n<5?repairSite(i,s,(z+end)/2,n):null;
          const f=g.plate(edge(s,u,z,j),edge(s,u,z,l),edge(s,u,end,l),edge(s,u,end,j),c,
            n>4?.122:n===3?.42:.281+.075*k.rand(),repair);
          if(n<5&&f.w>.65)armourFit(k,f,c,age);
        }
      }
      gallery(k,g,s,z,end,m,age);
    }
    for(const z of [zs[0],zs.at(-1)]){
      for(let j=0;j<contour.length-1;j++)g.face('slate',edge(s,-1,z,j),edge(s,-1,z,j+1),edge(s,1,z,j+1),edge(s,1,z,j));
    }
  }
}

function gallery(k,g,s,start,end,m,age){
  const a=edge(s,1,start,7),b=edge(s,1,end,7);
  const c=edge(s,-1,end,7),d=edge(s,-1,start,7);
  g.face('black',a,b,c,d);
  const long=b.clone().sub(a).setY(0);
  const len=long.length(), h=Math.min(a.y,b.y);
  const rot=[0,Math.atan2(long.x,long.z),0];
  const W=(u,y,dist)=>a.clone().lerp(b,u).setY(y).add(V(s*dist,0,-s*dist*long.x/long.z));
  function put(u,y,x,sz,col,gain){k.chip(W(u,y,x),sz,col,rot,gain)}
  if(h<2.85){
    for(let j=-1;j<=1;j++)put(.5,j*.87,.055,[.23,.57,len-.11],j?'slate':'blue',.44);
    return;
  }
  const p=Math.floor(len/1.08),step=len/p;
  const habitation=m%5!==0&&m%11!==7;
  const nDecks=h>4?3:2;
  for(let j=0;j<nDecks;j++){
    const y=(j-(nDecks-1)*.5)*1.62;
    put(.5,y,.129,[.32,1.55,len-.071],'slate');
    put(.5,y,.342,[.14,1.21,len-.132],'black');
    const tint=k.rand();
    for(let t=0;t<p;t++){
      const u=(t+.5)/p;
      if(habitation){
        const light=k.rand();
        put(u,y,.42,[.105,.828,step*.84],light<.278+age*.078?'glass':tint<.46?'lamp':'ice',.14+k.rand()*.63);
        put(u,y+.35,.497,[.129,.128,step*.9],'steel');
        if(light<.4)put(u,y-.23,.503,[.11,.208+k.rand()*.47,step*.86],'iron');
        if(t===1||t===p-2)put(u,y-.078,.523,[.12,.79,.048],'ti');
      }else{
        put(u,y,.427,[.33,1.026,step*.86],k.rand()<.06?'foil':'iron');
        for(const s2 of signs)put(u,y+s2*.27,.631,[.149,.215,step*.737],t%4?'ti':'copper');
        if(!(t%3))put(u,y,.616,[.084,.117,.218],k.rand()<.45?'red':'amber',.53);
      }
    }
    put(.5,y-.64,.67,[.43,.097,len-.124],'ti');
  }
  for(const u of signs){
    for(let j=0;j<3;j++){
      const y=u*(h-.34-j*.33);
      k.pipe(W(.012,y,.48),W(.988,y,.48),.112,j?'steel':'copper');
    }
    for(const t of [.16,.81])put(t,u*(h-.648),.58,[.394,1.1,.29],'iron');
  }
  put(.08,0,.58,[1.17,h*2,.42],m%3?'slate':'ivory');
  put(.08,0,1.18,[.156,1.66,.472],m%7?'cobalt':'ochre');
  if(!(m%4))put(.08,.39,1.28,[.088,.145,.211],s>0?'aqua':'red');
}

