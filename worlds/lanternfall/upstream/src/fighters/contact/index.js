// Bake short-range visibility into the static exterior once, before upload.
// Positions and normals are already in common ship coordinates. Skip all
// actuated parts, lights, clear surfaces and instanced fasteners at the caller.
export function groundExterior(meshes, kind) {
  if (!meshes.length) return;
  const geometries = [...new Set(meshes.map(mesh => mesh.geometry ?? mesh))];
  const scale = kind === 'warden' ? 32 : 21;
  let xmin=Infinity, ymin=Infinity, zmin=Infinity;
  let xmax=-Infinity, ymax=-Infinity, zmax=-Infinity;
  for (const g of geometries) {
    if (!g.boundingBox) g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    xmin=Math.min(xmin,min.x); ymin=Math.min(ymin,min.y); zmin=Math.min(zmin,min.z);
    xmax=Math.max(xmax,max.x); ymax=Math.max(ymax,max.y); zmax=Math.max(zmax,max.z);
  }
  const X = 2-Math.floor(xmin*scale), Y = 2-Math.floor(ymin*scale), Z = 2-Math.floor(zmin*scale);
  const nx = X+Math.ceil(xmax*scale)+2, ny = Y+Math.ceil(ymax*scale)+2, nz = Z+Math.ceil(zmax*scale)+2;
  const stride = nx*ny;
  // Store prefix sums modulo 65536. The largest query covers only 16^3
  // cells, so wrapped subtraction still yields the exact occupancy count.
  const grid = new Uint16Array(stride*nz);
  for (const g of geometries) {
    const p=g.attributes.position.array, ids=g.index.array;
    for (let i=0;i<ids.length;i+=3) {
      const a=ids[i]*3,b=ids[i+1]*3,c=ids[i+2]*3;
      const x=p[a]*scale+X,y=p[a+1]*scale+Y,z=p[a+2]*scale+Z;
      const dx=(p[b]-p[a])*scale,dy=(p[b+1]-p[a+1])*scale,dz=(p[b+2]-p[a+2])*scale;
      const ex=(p[c]-p[a])*scale,ey=(p[c+1]-p[a+1])*scale,ez=(p[c+2]-p[a+2])*scale;
      const u2=dx*dx+dy*dy+dz*dz,v2=ex*ex+ey*ey+ez*ez;
      const rows=Math.max(1,Math.ceil(Math.sqrt(Math.max(u2,v2))*1.1));
      const width=Math.sqrt(u2)*1.1;
      for (let j=0;j<=rows;j++) {
        const v=j/rows, steps=Math.max(1,Math.ceil(width*(1-v)));
        const du=(1-v)/steps, ax=x+ex*v, ay=y+ey*v, az=z+ez*v;
        for (let k=0;k<=steps;k++) {
          const u=k*du;
          grid[((ax+dx*u)|0)+((ay+dy*u)|0)*nx+((az+dz*u)|0)*stride]=1;
        }
      }
    }
  }
  // Two empty border cells on every axis let the recurrence start at 1.
  for (let z=1;z<nz;z++) for (let y=1;y<ny;y++) {
    let row=0;
    for (let i=z*stride+y*nx,end=i+nx;i<end;i++) {
      row+=grid[i];
      grid[i]=row+grid[i-nx]+grid[i-stride]-grid[i-stride-nx];
    }
  }
  function coverage(x,y,z,r) {
    const x0=Math.min(nx-1,Math.max(0,x-r)), x1=Math.min(nx-1,Math.max(0,x+r));
    const y0=Math.min(ny-1,Math.max(0,y-r))*nx, y1=Math.min(ny-1,Math.max(0,y+r))*nx;
    const z0=Math.min(nz-1,Math.max(0,z-r))*stride, z1=Math.min(nz-1,Math.max(0,z+r))*stride;
    const count=(grid[z1+y1+x1]-grid[z1+y1+x0]-grid[z1+y0+x1]-grid[z0+y1+x1]
         +grid[z1+y0+x0]+grid[z0+y1+x0]+grid[z0+y0+x1]-grid[z0+y0+x0]) & 65535;
    // Normalize by cross section so a single sheet shades like a solid wall.
    const density=Math.max(0,count/(4*r*r)-.035);
    return Math.min(1,1.38*density/(1.47+density));
  }
  for (const g of geometries) {
    const {position,normal,color}=g.attributes;
    const p=position.array, n=normal.array, c=color.array;
    for (let i=0;i<p.length;i+=3) {
      const x=p[i]*scale+X-1,y=p[i+1]*scale+Y-1,z=p[i+2]*scale+Z-1;
      const a=n[i],b=n[i+1],d=n[i+2];
      const occlusion = .225*coverage(Math.round(x+3.27*a),Math.round(y+3.27*b),Math.round(z+3.27*d),2)
        + .173*coverage(Math.round(x+6.13*a),Math.round(y+6.13*b),Math.round(z+6.13*d),4)
        + .102*coverage(Math.round(x+11.6*a),Math.round(y+11.6*b),Math.round(z+11.6*d),8);
      c[i]*=1-occlusion; c[i+1]*=1-occlusion*.978; c[i+2]*=1-occlusion*.932;
    }
    color.needsUpdate=true;
  }
}
