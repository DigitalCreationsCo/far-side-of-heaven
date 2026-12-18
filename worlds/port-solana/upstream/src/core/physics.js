import {Vector3,Box3,Ray,Matrix4} from 'three';

const {min,max,abs,sin,cos,floor,hypot,sqrt}=Math;
const SIZE=16, EPS=1e-7, key=(x,z)=>x*65536+z, cell=x=>floor(x/SIZE);
function vector(a,out=new Vector3()){
  return a.x!=null?out.copy(a):out.fromArray(a)
}
function insert(grid,item,x0,z0,x1,z1){
  for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
    const k=key(i,j);
    let arr=grid.get(k);if(!arr)grid.set(k,arr=[]);
    arr.push(item)
  }
}
function visit(grid,x,z,r,stamp,fn){
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
    const arr=grid.get(key(i,j));if(!arr)continue;
    for(const c of arr)if(c.seen!==stamp){c.seen=stamp;fn(c)}
  }
}
function box({center,half,rotY=0,tag,entity}){
  const {x,y,z}=vector(center),h=vector(half);
  const c=cos(rotY),s=sin(rotY);
  return {x,y,z,c,s,hx:h.x,hz:h.z,hy:h.y,rx:abs(c)*h.x+abs(s)*h.z,rz:abs(s)*h.x+abs(c)*h.z,tag,entity,seen:0}
}
// Signed minimum translation for a circle in the local XZ plane of a convex obstacle.
function circleContact(x,z,r,b,out){
  const dx=x-b.x,dz=z-b.z;
  let u=b.c*dx-b.s*dz,v=b.s*dx+b.c*dz;
  if(b.radius!=null)r+=b.radius;
  else{
    if(abs(u)>=b.hx+r||abs(v)>=b.hz+r)return false;
    const du=u-max(-b.hx,min(b.hx,u)),dv=v-max(-b.hz,min(b.hz,v));
    if(du===0&&dv===0){
      const a=b.hx-abs(u),d=b.hz-abs(v);
      if(a<d){r+=a;u=u<0?-1:1;v=0}else{r+=d;v=v<0?-1:1;u=0}
      r+=1
    }else{u=du;v=dv}
  }
  const d2=u*u+v*v;if(d2>=r*r)return false;
  const d=sqrt(d2);
  if(d<EPS){out.set(1,r,0);return true}
  out.set((u*b.c+v*b.s)/d,r-d,(v*b.c-u*b.s)/d);
  return true
}
function obbContact(a,b,out){
  const x=a.x-b.x,z=a.z-b.z;
  let best=Infinity;
  for(let n=0;n<4;n++){
    const f=n<2?a:b;
    const u=n%2?f.s:f.c,v=n%2?f.c:-f.s;
    const proj=x*u+z*v;
    const overlap=abs(a.c*u-a.s*v)*a.hx+abs(a.s*u+a.c*v)*a.hz
      +abs(b.c*u-b.s*v)*b.hx+abs(b.s*u+b.c*v)*b.hz-abs(proj);
    if(overlap<=0)return false;
    if(overlap<best){
      best=overlap;const sign=proj<0?-1:1;out.set(sign*u,best,sign*v)
    }
  }
  return true
}
function faceNormal(p,h,out){
  const dx=abs(abs(p.x)-h.x),dy=abs(abs(p.y)-h.y),dz=abs(abs(p.z)-h.z);
  if(dx<dy&&dx<dz)return out.set(Math.sign(p.x),0,0);
  if(dy<dz)return out.set(0,Math.sign(p.y),0);
  return out.set(0,0,Math.sign(p.z))
}
function cylinderHit(o,d,c,n){
  const x=o.x-c.x,y=o.y-c.y,z=o.z-c.z;
  const a=d.x*d.x+d.z*d.z,b=x*d.x+z*d.z,k=x*x+z*z-c.radius*c.radius;
  const q=b*b-a*k;
  let hit=Infinity;
  if(q>=0&&a>EPS){
    const h=sqrt(q);
    for(const t of [(-b-h)/a,(-b+h)/a]){
      if(t>=0&&abs(y+d.y*t)<=c.hy){hit=t;n.set(x+d.x*t,0,z+d.z*t).normalize();break}
    }
  }
  if(abs(d.y)>EPS)for(const dir of [-1,1]){
    const t=(dir*c.hy-y)/d.y;
    if(t>=0&&t<hit&&(x+t*d.x)**2+(z+t*d.z)**2<=c.radius**2){n.set(0,dir,0);hit=t}
  }
  return hit
}
function inside(f,x,z){return x>=f.x0&&x<=f.x1&&z>=f.z0&&z<=f.z1}
function fieldNormal(f,x,z,n){
  const s=.075,fn=f.fn;
  n.set(fn(x-s,z)-fn(x+s,z),2*s,fn(x,z-s)-fn(x,z+s));
  return Number.isFinite(n.lengthSq())?n.normalize():n.set(0,1,0)
}

export function createPhysics(){
  const fixed=new Map(),surfaces=new Map(),moving=new Map(),entities=new Map(),fields=[];
  let serial=0;
  const mtv=new Vector3(),ray=new Ray(),local=new Ray(),p=new Vector3(),normal=new Vector3(),half=new Vector3(),bounds=new Box3();
  function put(c){
    insert(fixed,c,c.x-c.rx,c.z-c.rz,c.x+c.rx,c.z+c.rz);
    return c
  }
  function indexDynamic(entry){
    const {entity,opts,aabb}=entry;
    let pos=entity.position||entity.object?.position;
    if(opts.getAABB){
      const value=opts.getAABB(aabb);
      if(value&&value!==aabb&&value.min&&value.max){vector(value.min,aabb.min);vector(value.max,aabb.max)}
    }else if(pos){
      const radius=opts.radius??1;
      vector(pos,aabb.min).addScalar(-radius);vector(pos,aabb.max).addScalar(radius)
    }
    if(aabb.isEmpty())return;
    const lo=aabb.min,hi=aabb.max;
    entry.x=pos?.x??(hi.x+lo.x)*.5;entry.z=pos?.z??(hi.z+lo.z)*.5;
    entry.r=opts.radius??hypot(hi.x-lo.x,hi.z-lo.z)*.5;
    insert(moving,entry,min(lo.x,entry.x-entry.r),min(lo.z,entry.z-entry.r),max(hi.x,entry.x+entry.r),max(hi.z,entry.z+entry.r))
  }
  return {
    addBox(args){return put(box(args))},
    addCylinder({center,radius,halfHeight,tag,entity}){
      const {x,y,z}=vector(center);
      return put({x,y,z,radius,hy:halfHeight,c:1,s:0,rx:radius,rz:radius,tag,entity,seen:0})
    },
    addHeightField(fn,b={},opts={}){
      b=b||{};
      fields.push({fn,tag:opts.tag,x0:b.minX??b.min?.x??b[0]??-Infinity,z0:b.minZ??b.min?.z??b[1]??-Infinity,
        x1:b.maxX??b.max?.x??b[2]??Infinity,z1:b.maxZ??b.max?.z??b[3]??Infinity})
    },
    addSurfaceMesh(geo,matrix,{tag,entity}={}){
      const positions=geo.getAttribute('position'),idx=geo.index?.array;
      const vertices=new Array(positions.count),m=matrix||new Matrix4();
      for(let i=0;i<vertices.length;i++)vertices[i]=new Vector3().fromBufferAttribute(positions,i).applyMatrix4(m);
      const n=idx?.length??vertices.length;
      for(let i=0;i+2<n;i+=3){
        const a=vertices[idx?idx[i]:i],b=vertices[idx?idx[i+1]:i+1],c=vertices[idx?idx[i+2]:i+2];
        const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z;
        const det=ux*vz-uz*vx;
        const norm=new Vector3().subVectors(b,a).cross(p.subVectors(c,a)).normalize();
        if(norm.lengthSq()===0)continue;
        if(norm.y<0)norm.negate();
        const tri={a,b,c,norm,tag,entity,ux,uz,vx,vz,inv:abs(det)>1e-12?1/det:0,seen:0};
        insert(surfaces,tri,min(a.x,b.x,c.x),min(a.z,b.z,c.z),max(a.x,b.x,c.x),max(a.z,b.z,c.z))
      }
    },
    groundAt(x,z,fromY=1e4){
      let y=-Infinity,tag,source;
      for(const f of fields){
        if(!inside(f,x,z))continue;
        const h=f.fn(x,z);
        if(h!=null&&h>y&&h<=fromY+EPS){y=h;tag=f.tag;source=f}
      }
      const bucket=surfaces.get(key(cell(x),cell(z)));
      if(bucket)for(const t of bucket){
        if(!t.inv)continue;
        const dx=x-t.a.x,dz=z-t.a.z;
        const u=(dx*t.vz-dz*t.vx)*t.inv;if(u<-EPS||u>1+EPS)continue;
        const v=(t.ux*dz-t.uz*dx)*t.inv;if(v<-EPS||u+v>1+EPS)continue;
        const h=t.a.y+u*(t.b.y-t.a.y)+v*(t.c.y-t.a.y);
        if(h>=y-EPS&&h<=fromY+EPS){y=h;tag=t.tag;source=t}
      }
      if(!source)return null;
      return {y,normal:source.norm?.clone()??fieldNormal(source,x,z,new Vector3()),tag}
    },
    collideCircle(x,z,yMin,yMax,radius){
      for(let iter=0;iter<4;iter++){
        let moved=false;
        visit(fixed,x,z,radius,++serial,b=>{
          if(b.y-b.hy>=yMax||b.y+b.hy<=yMin||!circleContact(x,z,radius,b,mtv))return;
          x+=mtv.x*mtv.y;z+=mtv.z*mtv.y;moved=mtv.y>EPS||moved
        });
        if(!moved)break
      }
      return {x,z}
    },
    collideOBB(center,half,rotY=0){
      const a=box({center,half,rotY}),out=[];
      visit(fixed,a.x,a.z,max(a.rx,a.rz),++serial,b=>{
        if(abs(a.y-b.y)>=a.hy+b.hy)return;
        if(b.radius!=null){
          if(!circleContact(b.x,b.z,b.radius,a,mtv))return;
          mtv.x*=-1;mtv.z*=-1
        }else if(!obbContact(a,b,mtv))return;
        out.push({normal:new Vector3(mtv.x,0,mtv.z),depth:mtv.y,tag:b.tag,entity:b.entity})
      });
      return out
    },
    addDynamic(entity,opts){
      const entry={entity,opts,aabb:new Box3(),seen:0};
      entities.set(entity,entry);indexDynamic(entry);return entity
    },
    removeDynamic(entity){entities.delete(entity)},
    update(){
      for(const arr of moving.values())arr.length=0;
      for(const item of entities.values())indexDynamic(item)
    },
    queryDynamic(x,z,radius,type){
      const out=[];
      visit(moving,x,z,radius,++serial,e=>{
        if(entities.get(e.entity)!==e||type&&e.opts.type!==type)return;
        if((e.x-x)**2+(e.z-z)**2<=(radius+e.r)**2)out.push(e.entity)
      });
      return out
    },
    raycast(origin,dir,maxDist=1e4,opts={}){
      const o=vector(origin,ray.origin),d=vector(dir,ray.direction).normalize();
      if(!d.lengthSq()||maxDist<=0)return null;
      let best=Number.isFinite(maxDist)?maxDist:1e5,hit=null;
      const stamp=++serial,ignore=opts.ignore;
      function accept(t,tag,entity){
        if(!Number.isFinite(t)||t<0||t>best)return;
        best=t;
        hit={distance:t,point:ray.at(t,new Vector3()),normal:normal.clone(),tag,entity:entity??null}
      }
      // Amanatides-Woo through 16 m cells. A primitive overlapping several cells is tested once.
      let i=cell(o.x),j=cell(o.z);
      const sx=d.x<0?-1:1,sz=d.z<0?-1:1;
      const stepX=abs(SIZE/d.x),stepZ=abs(SIZE/d.z);
      let tx=d.x?((i+(sx>0))*SIZE-o.x)/d.x:Infinity,tz=d.z?((j+(sz>0))*SIZE-o.z)/d.z:Infinity;
      for(let t=0;t<=best;){
        const k=key(i,j);
        const obstacles=opts.static!==false&&fixed.get(k);
        if(obstacles)for(const b of obstacles){
          if(b.seen===stamp)continue;b.seen=stamp;
          if(b.radius!=null){accept(cylinderHit(o,d,b,normal),b.tag,b.entity);continue}
          const dx=o.x-b.x,dz=o.z-b.z;
          local.origin.set(dx*b.c-dz*b.s,o.y-b.y,dx*b.s+dz*b.c);
          local.direction.set(d.x*b.c-d.z*b.s,d.y,d.x*b.s+d.z*b.c);
          bounds.max.set(b.hx,b.hy,b.hz);bounds.min.copy(bounds.max).negate();
          if(!local.intersectBox(bounds,p))continue;
          faceNormal(p,bounds.max,normal);
          const u=normal.x,v=normal.z;
          normal.set(u*b.c+v*b.s,normal.y,v*b.c-u*b.s);
          accept(p.distanceTo(local.origin),b.tag,b.entity)
        }
        const tris=opts.surfaces!==false&&surfaces.get(k);
        if(tris)for(const f of tris){
          if(f.seen===stamp)continue;f.seen=stamp;
          if(!ray.intersectTriangle(f.a,f.b,f.c,false,p))continue;
          normal.copy(f.norm);if(normal.dot(d)>0)normal.negate();
          accept(p.distanceTo(o),f.tag,f.entity)
        }
        const dynamic=opts.dynamic!==false&&moving.get(k);
        if(dynamic)for(const e of dynamic){
          if(e.seen===stamp||entities.get(e.entity)!==e)continue;e.seen=stamp;
          if(ignore===e.entity||ignore?.includes?.(e.entity)||ignore?.has?.(e.entity))continue;
          if(!ray.intersectBox(e.aabb,p))continue;
          const dist=p.distanceTo(o);
          e.aabb.getCenter(half);p.sub(half);e.aabb.getSize(half).multiplyScalar(.5);
          faceNormal(p,half,normal);accept(dist,e.opts.tag??e.opts.type,e.entity)
        }
        if(tx<tz){i+=sx;t=tx;tx+=stepX}else{j+=sz;t=tz;tz+=stepZ}
      }
      if(opts.surfaces!==false)for(const f of fields){
        // Step in horizontal metres, including a single exact bracket on vertical rays.
        const interval=min(best,1/max(1e-9,hypot(d.x,d.z)));
        if(!interval)continue;
        let prev,lo=0;
        for(let t=0;;t=min(best,t+interval)){
          const x=o.x+d.x*t,z=o.z+d.z*t;
          const h=inside(f,x,z)?f.fn(x,z):null;
          const diff=h==null?NaN:o.y+d.y*t-h;
          if(diff===0||prev*diff<0){
            let hi=t;
            for(let q=0;q<34&&hi-lo>1e-7;q++){
              const mid=(lo+hi)*.5;
              if((o.y+d.y*mid-f.fn(o.x+d.x*mid,o.z+d.z*mid))*prev>0)lo=mid;else hi=mid
            }
            fieldNormal(f,o.x+d.x*hi,o.z+d.z*hi,normal);
            if(normal.dot(d)>0)normal.negate();accept(hi,f.tag);break
          }
          if(t>=best)break;
          lo=t;prev=diff
        }
      }
      return hit
    }
  }
}
