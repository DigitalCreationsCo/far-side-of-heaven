// Uniform surface nets in millimetres. Cache the bind-pose shell and reflect
// its winding for the other hand. Only occupied cells produce vertices.
export function contour(field,origin,nx,ny,nz,h) {
  const delta=[1,nx,nx*ny],cells=new Int32Array(nx*ny*nz).fill(-1);
  const d=new Float32Array(cells.length),points=[],triangles=[];
  const [x0,y0,z0]=origin;
  for(let z=0,k=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    d[k++]=field(x0+h*x,y0+h*y,z0+h*z);
  }
  const corners=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1];
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const k=x+nx*(y+z*ny),inside=d[k]<0;
    let mask=0;
    for(let i=0;i<8;i++)if(d[k+corners[i]]<0)mask|=1<<i;
    if(mask===0||mask===255)continue;
    let px=0,py=0,pz=0,n=0;
    for(let i=0;i<8;i++)for(let j=0;j<3;j++){
      if(i&(1<<j))continue;
      const p=k+corners[i],a=d[p],b=d[p+delta[j]];
      if((a<0)===(b<0))continue;
      const t=a/(a-b);
      px+=(i&1)+(j===0?t:0);py+=((i>>1)&1)+(j===1?t:0);pz+=((i>>2)&1)+(j===2?t:0);
      n++;
    }
    const v=cells[k]=points.length;
    points.push([x0+h*(x+px/n),y0+h*(y+py/n),z0+h*(z+pz/n)]);
    for(let j=0;j<3;j++){
      if((d[k+delta[j]]<0)===inside)continue;
      const u=delta[(j+1)%3],w=delta[(j+2)%3];
      const a=cells[k-u],b=cells[k-u-w],c=cells[k-w];
      if(a<0||b<0||c<0)continue;
      if(inside)triangles.push(v,a,b,v,b,c);
      else triangles.push(v,b,a,v,c,b);
    }
  }
  const sums=new Float32Array(points.length*4);
  for(const weight of [.42,.31]){
    sums.fill(0);
    for(let i=0;i<triangles.length;i++){
      const v=triangles[i]*4,p=points[triangles[i+(i%3===2?-2:1)]];
      sums[v]+=p[0];sums[v+1]+=p[1];sums[v+2]+=p[2];sums[v+3]++;
    }
    for(let i=0;i<points.length;i++)for(let k=0;k<3;k++){
      if(sums[i*4+3])points[i][k]+=weight*(sums[i*4+k]/sums[i*4+3]-points[i][k]);
    }
  }
  return {points,triangles};
}
