import {repairSite} from './refit.js';
import * as THREE from 'three';
import {armourFit,signs,tau,V} from './plating.js';

// Twin open throats under radial armour. The exterior has long milled-back
// service ways for insulated leads and the interior is a separate bell.
export function nacelle(k,g,i,s,age){
  const x=s*16;
  const axis=z=>[x,0,z];
  const polar=(a,r,z)=>V(x+Math.cos(a)*r,Math.sin(a)*r,z);
  const stroke=(a,r,z,w,d,l,c,gain)=>k.chip(polar(a,r,z),[d,w,l],c,[0,0,a],gain);
  function surface(profile,material,count=40){
    for(let j=0;j<count;j++){
      const a=tau*j/count,b=tau*(j+1)/count;
      for(let n=1;n<profile.length;n++){
        const [z,r]=profile[n-1],[zz,rr]=profile[n];
        g.face(material,polar(a,r,z),polar(b,r,z),polar(b,rr,zz),polar(a,rr,zz));
      }
    }
  }
  const steps=[
    [2,2.8],[11,5.9],[19,8.5],[27,10.6],[33,11.7],[40,12.9],[48,13.56],
    [56,13.8],[62,13.8],[69,13.64],[77,13.27],[85,12.73],[93,12.27],
    [99,11.77],[106,11.36],[114,10.25]
  ];
  k.cyl(axis(2),2.91,.31,'slate');
  const n=24;
  for(let j=0;j<n;j++){
    const a=tau*j/n,b=tau*(j+1)/n;
    const gap=j%6===0;
    for(let m=0;m<steps.length-1;m++){
      const [z,r]=steps[m],[zz,rr]=steps[m+1];
      if(gap){
        g.face('iron',polar(a,r,z),polar(b,r,z),polar(b,rr,zz),polar(a,rr,zz));
        for(const t of [-1,0,1]){
          const u=(a+b)*.5+t*.065;
          k.pipe(polar(u,r+.18,z),polar(u,rr+.18,zz),.245,t===0?'copper':'steel');
        }
        const u=(a+b)*.5;
        stroke(u,r+.412,z+.32,r*.237,.347,.521,m%4?'ti':'mist');
        stroke(u,r+.60,z+.32,r*.068,.113,.324,m%3?'navy':'ice',.41);
        for(const t of signs){
          stroke(u+t*.077,r+.614,z+.317,.232,.113,.251,'iron');
          stroke(u+t*.077,r+.691,z+.317,.146,.084,.131,m%4?'silver':'gold');
        }
      }else{
        const blue=m===4+(i%3)||m===11+(i%2)||m===12 && i%3===0 || (j%6===1&&m<6);
        const base=Math.sin(a)>0?'ivory':'mist';
        const color=blue?'cobalt':m>12&&j%3===1?'slate':k.rand()<.045?'mist':base;
        const repair=repairSite(i,s,(z+zz)/2,j);
        const f=g.plate(polar(b,r,z),polar(a,r,z),polar(a,rr,zz),polar(b,rr,zz),color,m<12?.39:.29,repair);
        if(m>1)armourFit(k,f,color,age);
      }
    }
  }
  surface([[113.94,10.28],[115.2,10.94],[117.4,10.97],[119,9.11],[122,8.46],[129,8.28],[132,8.87]],'iron');
  surface([[114.03,10.33],[114.8,11.07],[115.71,11.07],[115.82,10.74]],'ti');
  surface([[116.3,11],[116.38,11.15],[117.22,11.15],[117.3,11]],'cobalt');
  surface([[127.75,8.5],[132.1,9.45],[135,9.45],[138,9.96],[146,11.39],[148.4,11.58],[149.8,11.26],[149.8,9.56],[148.1,9.14]],'steel');
  surface([[148.2,9.19],[139,7.71],[136,7.44],[131,7.41],[130,6.75]],'navy');
  surface([[148.91,11.529],[149.24,11.502],[149.79,11.398],[149.94,11.12],[149.94,10.66]],'silver');
  for(const [z,r,t,c] of [[119.87,9.27,.65,'gold'],[122.7,9.08,.62,'ti'],[126.1,9.23,.86,'copper'],[132,9.43,.43,'silver'],[146.79,11.56,.39,'iron']])
    k.ring(axis(z),r,t,c);
  for(let j=0;j<32;j++){
    const a=tau*j/32;
    k.pipe(polar(a,10.67,116.7),polar(a,9.64,131),.278,j%4?'ti':'gold');
    stroke(a,10.13,122,1.147,.522,2,j%4?'slate':'cobalt');
    stroke(a,10.45,122,.43,.19,1.31,'silver');
    const p=polar(a,9.65,133.41),q=polar(a,11.63,145.4);
    k.beam(p,q,1.08,.73,j%4?'iron':'ti');
    k.pipe(polar(a+.029,10,133),polar(a+.029,11.98,145),.164,j%2?'silver':'copper');
    stroke(a,11.75,146.31,.884,.96,2.31,j%4?'iron':'slate');
    stroke(a,12.231,146.31,.528,.133,1.12,j%4?'ti':'ochre');
    stroke(a,10.209,149.81,1.043,.772,.063,j%4?'iron':'gold');
    stroke(a,10.209,149.85,.334,.364,.049,'black');
    if(!(j%4)){
      k.pipe(polar(a,10.04,112),polar(a,12.22,119),.574,'mist');
      k.pipe(polar(a,12.22,119),polar(a,11.14,132),.61,'slate');
      k.box(polar(a,11.24,130),[2.36,2.758,5.27],'mist',[0,0,a]);
      stroke(a,12.445,131,2.16,.095,1.016,'cobalt');
      stroke(a,12.445,129.7,1.356,.095,.314,'lamp',.52);
    }
    if(j%2)k.pipe(polar(a,7.31,136),polar(a,9.16,148.7),.126,'ti');
  }
  // A radial gradient across the inset face helps it stay legible when
  // the carrier and escorts are lit from behind.
  const seg=48,rad=14,xyz=[],rgb=[];
  function tip(a,r){
    const v=polar(a,r,129.94+1.22*r/7.98);
    xyz.push(v.x,v.y,v.z);
    const t=Math.max(0,1-r/7.98);
    rgb.push(.002+.921*t**2.7,.009+.951*t**1.74,.067+.88*t**1.25);
  }
  for(let j=0;j<seg;j++)for(let t=0;t<rad;t++){
    const a=tau*j/seg,b=tau*(j+1)/seg,r=t*7.98/rad,rr=(t+1)*7.98/rad;
    tip(a,r);tip(a,rr);tip(b,rr);
    if(t>0){tip(a,r);tip(b,rr);tip(b,r)}
  }
  // A simple colour ramp on the concave face, fully opaque to stop the
  // bright bits of the skeleton leaking through it.
  const ball=geometry(xyz,rgb);
  k.mesh(ball,'fusion');
  for(const [z,r,c] of [[131.82,7.23,'aqua'],[134.94,7.22,'blue'],[138.73,7.51,'ice'],[144.21,8.47,'blue'],[149.1,9.49,'blue']])
    k.ring(axis(z),r,.152,c,null,.69);
  k.anchors.engines.push(V(x,0,150));
}


function geometry(positions,colours){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.computeVertexNormals();return g;
}

export function vanes(k,i,s){
  // Direction of fold and number of cells change across the six hulls.
  const slope=[.349,1.112,-.46,.667,-.916,.21][i]+s*[.14,.04,.11,.09,.055,.125][i];
  const c=Math.cos(slope),d=Math.sin(slope);
  const frame=(u,y,z)=>[s*(16+u*c-y*d),u*d+y*c,z];
  const rot=[0,0,slope*s];
  const chip=(u,y,z,w,h,l,col,v)=>k.chip(frame(u,y,z),[w,h,l],col,rot,v);
  const link=(a,b,r,col)=>k.pipe(frame(...a),frame(...b),r,col);
  const bank=(i===1||i===4)?2:1;
  const span=[33.2,35,37,39,41.8,34.9][i]+s*[2.1,1.4,-.87,1.35,-2.4,1.12][i];
  const start=17.6;
  for(const z of [42,66,83]){
    link([9,6,z-7],[17,0,z],.8,'slate');
    link([9,-6,z+7],[17,0,z],.86,'ti');
    link([9,3,z],[17,0,z],1.26,'cobalt');
    k.cyl(frame(16.81,0,z),1.92,7.34,'steel');
    k.cyl(frame(16.81,0,z+1.49),2.14,.79,'ivory');
    k.cyl(frame(16.81,0,z-1.72),2.14,.77,'ochre');
  }
  for(const d of [-1,0,1])link([16.94,d*.72,40],[16.94,d*.72,88],.41,d?'ti':'copper');
  for(let m=0;m<bank;m++){
    const length=bank===1?43.65:20.65;
    const startZ=42.8+m*23;
    const n=6;
    const sweep=[1.06,.48,-.517,.118,.935,1.328][i];
    const leading=u=>startZ+sweep*(u-start);
    const trailing=u=>leading(u)+length-(u-start)*.206;
    const lengthU=(span-(m?5.1:0))/n;
    for(let r=0;r<n;r++){
      const a=start+lengthU*r,b=a+lengthU,f=leading(a),l=trailing(a);
      k.cyl(frame(a,0,(l+f)*.5),.55,l-f+1.56,'steel');
      k.cyl(frame(a,0,f-.71),.63,1.76,'ivory');
      k.cyl(frame(a,0,l-.11),.58,1.03,'copper');
      for(const layer of signs){
        for(const z of [leading,trailing]){
          const y=layer*.617;
          link([a,y,z(a)],[b,y,z(b)],.322,layer>0?'ivory':'slate');
          link([a,0,z(a)],[b,y,z(b)],.136,'copper');
        }
      }
      for(let t=0;t<6;t++){
        const width=(lengthU-1.07)/6;
        const u=a+.581+(t+.5)*width;
        const pitch=(trailing(u)-leading(u)-.88)/(bank===1?8:4);
        for(let v=0;v<(bank===1?8:4);v++){
          const z=leading(u)+.461+(v+.5)*pitch;
          const gain=(.93+.17*k.rand())*(1-.36*(u-start)/span)*(1-.17*v/7);
          chip(u,0,z,width-.048,.266,pitch-.146,'heat',gain);
          chip(u,0,z+pitch*.5,width,.371,.153,v%2?'iron':'copper');
        }
        chip(u+.48*width,0,(trailing(u)+leading(u))*.5,.057,.363,trailing(u)-leading(u)-.38,'iron');
      }
      for(let j=0;j<11;j++){
        const z=f+(j+.5)*(l-f)/11;
        chip(a,.521,z,.74,.354,.954,j%4?'iron':'ti');
        if(!(j%3))chip(a,.72,z,.461,.115,.422,j===0?'ice':'mist',.51);
      }
    }
    const tip=start+lengthU*n;
    const z=leading(tip),h=trailing(tip);
    k.cyl(frame(tip,0,(z+h)*.5),.798,h-z+1,'cobalt');
    k.cyl(frame(tip,0,z),.836,2.56,'ivory');
    k.cyl(frame(tip,0,h),.86,2.15,'mist');
    k.cyl(frame(tip,0,z-1.17),.527,.95,s>0?'aqua':'red');
  }
}

