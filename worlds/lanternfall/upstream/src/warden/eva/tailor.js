import * as THREE from 'three';
import {visorFinish} from './visor.js';

export const V=p=>p.isVector3?p.clone():new THREE.Vector3(...p);
export const Q=r=>r?.isQuaternion?r.clone():r?new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)):new THREE.Quaternion();
export const lerp=(a,b,t)=>V(a).lerp(V(b),t).toArray();
export const plus=(a,b)=>V(a).add(V(b)).toArray();
export const tau=Math.PI*2,half=Math.PI/2;
export const aim=(a,b)=>new THREE.Quaternion().setFromUnitVectors(V([0,0,1]),V(b).sub(V(a)).normalize());
const curve=(points)=>new THREE.CatmullRomCurve3(points.map(V),false,'centripetal');

// Signed mirrored poses share a single pattern. Only positive scales reach
// the instance batches, including for the left-handed port-side gloves.
export function tailor(k,frame,p,r,scale,inBay,sign) {
  const base=frame(k,p,r,scale);
  const mirror=P=>{const v=V(P);v.x*=sign;return v.toArray()};
  const mirrorQ=q=>{const a=Q(q);a.y*=sign;a.z*=sign;return a};
  function station(origin=[0,0,0],rotation=null){
    const pivot=V(origin),spin=Q(rotation);
    const P=p=>V(p).applyQuaternion(spin).add(pivot);
    const R=r=>spin.clone().multiply(Q(r));
    function mesh(g,color,point=[0,0,0],rot=null,lum=1) {
      if(sign<0){
        g.scale(-1,1,1);
        if(g.index){
          const ii=g.index.array;
          for(let i=0;i<ii.length;i+=3)[ii[i],ii[i+1]]=[ii[i+1],ii[i]];
        }
      }
      const pos=base.P(mirror(P(point))),q=base.Q(mirrorQ(R(rot)));
      if(color==='visor'){
        const object=new THREE.Mesh(g,visorFinish(inBay));
        object.name='EVA / curved optical filter';
        object.position.copy(pos);object.quaternion.copy(q);object.scale.setScalar(scale);
        k.root.add(object);
      }else{
        const m=k.mesh(g,color,pos,q,lum);
        m.scale.setScalar(scale);
      }
    }
    function skin(color,cols,rows,point,closed=true,caps=false){
      const positions=[],indices=[],colors=[];
      const width=closed?cols:cols+1;
      for(let j=0;j<=rows;j++){
        for(let i=0;i<width;i++){
          const [x,y,z,ao=1]=point(i/cols,j/rows,i,j);
          positions.push(x,y,z);colors.push(ao,ao,ao);
          if(j&&i<cols){
            const a=(j-1)*width+i,b=(j-1)*width+(i+1)%width;
            indices.push(a,b,b+width,a,b+width,a+width);
          }
        }
      }
      // Duplicate the cut edge for a hard return. Otherwise a camera looking
      // along a glove or into a raised toe can see straight through the shell.
      if(caps)for(const end of [0,rows]){
        const start=positions.length/3;
        for(let i=0;i<width;i++){
          const at=(end*width+i)*3;
          positions.push(positions[at],positions[at+1],positions[at+2]);
          colors.push(colors[at]*.83,colors[at+1]*.83,colors[at+2]*.83);
        }
        for(let i=1;i<width-1;i++){
          if(end)indices.push(start,start+i,start+i+1);
          else indices.push(start,start+i+1,start+i);
        }
      }
      const g=new THREE.BufferGeometry();
      g.setIndex(indices);
      g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      g.computeVertexNormals();
      mesh(g,color);
    }
    function tube(points,radius,color,n=12,segments=6){
      mesh(new THREE.TubeGeometry(curve(points),n,radius,segments,false),color);
    }
    function band(from,to,radius,color){
      const a=V(from),b=V(to);
      s.cyl(a.clone().lerp(b,.5),radius,a.distanceTo(b),color,aim(a,b));
    }
    // A pressurised limb with shallow, staggered circumferential folds. A narrow
    // darker return at each fold simulates occlusion inside the pleat.
    function bellows(a,b,r0,r1,color,phase=0,radial=15,rows=23,fold=.055,restraints=[]){
      const axis=V(b).sub(V(a)).normalize();
      const x=V([0,0,-1]).cross(axis).normalize(),z=axis.clone().cross(x);
      const start=V(a),end=V(b);
      skin(color,radial,rows,(u,v,i,j)=>{
        const t=u*tau;
        const bend=Math.sin(t*2.0+phase+v*5.6)+.4*Math.cos(t*3.0+v*3.);
        const crease=Math.sin(v*tau*5.35+phase+bend*1.2);
        const gather=Math.sin(Math.PI*v);
        const d=fold*(crease+.39*Math.sin(42*v+1.2+t*3.)+.53*Math.cos(5*t+phase+v*4.1));
        let breadth=(r0*(1-v)+r1*v)*(1+gather*.068+d);
        for(const [lo,hi,r] of restraints){
          const away=Math.max(lo-v,v-hi,0);
          const weight=1-THREE.MathUtils.smoothstep(away,0,.086);
          breadth-=Math.max(0,breadth-r)*weight;
        }
        const pos=start.clone().lerp(end,v).addScaledVector(x,breadth*Math.cos(t)).addScaledVector(z,breadth*.98*Math.sin(t));
        return [...pos,.68+.205*gather+.117*crease];
      });
    }
    function loft(rows,color,n=20,power=1,soft=0) {
      // Section rows are y, half-width, half-depth, centre x/z and baked occlusion.
      const signed=t=>Math.sign(t)*Math.pow(Math.abs(t),power);
      skin(color,n,rows.length-1,(u,v,i,j)=>{
        const [y,rx,rz,x=0,z=0,ao=1]=rows[j],a=tau*u;
        const f=soft*Math.sin(Math.PI*v);
        return [x+rx*signed(Math.cos(a)),y+f*Math.sin(a*2+j*.37),z-rz*signed(Math.sin(a)),ao];
      },true,true);
    }
    const s={
      P,R,mesh,skin,loft,band,bellows,tube,
      local:(point,rot)=>station(P(point),R(rot)),
      pipe:(a,b,rad,c,g=1)=>base.pipe(mirror(P(a)),mirror(P(b)),rad,c,g),
      cyl:(p,rad,len,c,r,g=1)=>base.cyl(mirror(P(p)),rad,len,c,mirrorQ(R(r)),g),
    };
    for(const f of ['chip','box','ball'])s[f]=(p,d,c,r,g=1)=>base[f](mirror(P(p)),d,c,mirrorQ(R(r)),g);
    return s;
  }
  return station();
}
