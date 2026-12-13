// Bake short-range diffuse visibility once per airframe. Silhouette-sized
// meshes stay cheap in the film, and film lighting is free to rotate in orbit.
// The dielectric canopy isn't an occluder.
export function bakeInterior(meshes) {
  const N=150,H=104,D=320;
  const scale=85, L=N*H;
  const data=new Uint8Array(L*D);
  function stamp(x,y,z) {
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    if(i>=0&&j>=0&&k>=0&&i<N&&j<H&&k<D) data[i+j*N+k*L]=1;
  }
  const sorted=meshes.filter(mesh=>!mesh.material.transparent);
  for(const mesh of sorted) {
    const p=mesh.geometry.attributes.position.array;
    const ids=mesh.geometry.index.array;
    for(let t=0;t<ids.length;t+=3) {
      const a=ids[t]*3,b=ids[t+1]*3,c=ids[t+2]*3;
      const x=p[a]*scale+N*.5,y=(p[a+1]-.977)*scale,z=(p[a+2]+5.87)*scale;
      const bx=(p[b]-p[a])*scale,by=(p[b+1]-p[a+1])*scale,bz=(p[b+2]-p[a+2])*scale;
      const cx=(p[c]-p[a])*scale,cy=(p[c+1]-p[a+1])*scale,cz=(p[c+2]-p[a+2])*scale;
      const bLen=bx*bx+by*by+bz*bz,cLen=cx*cx+cy*cy+cz*cz;
      const n=Math.max(1,Math.ceil(Math.sqrt(Math.max(bLen,cLen))*1.16));
      for(let i=0;i<=n;i++) {
        const u=i/n;
        const len=Math.max(1,Math.ceil((1-u)*Math.sqrt(bLen)*1.16));
        for(let j=0;j<=len;j++) {
          const v=(1-u)*j/len;
          stamp(x+v*bx+u*cx,y+v*by+u*cy,z+v*bz+u*cz);
        }
      }
    }
  }
  // Summed volume table allows fixed-cost filtering over four cone widths.
  const field=new Uint32Array(data.length);
  for(let z=0;z<D;z++) for(let y=0;y<H;y++) {
    let row=0;
    for(let i=(z*H+y)*N,end=i+N;i<end;i++) {
      row+=data[i];
      field[i]=row+(y?field[i-N]:0)+(z?field[i-L]:0)-(y&&z?field[i-N-L]:0);
    }
  }
  const sample=(x,y,z,r)=>{
    const x0=Math.max(0,Math.min(x-r,N-1)),x1=Math.max(0,Math.min(x+r,N-1));
    const y0=Math.max(0,Math.min(y-r,H-1))*N,y1=Math.max(0,Math.min(y+r,H-1))*N;
    const z0=Math.max(0,Math.min(z-r,D-1))*L,z1=Math.max(0,Math.min(z+r,D-1))*L;
    const n=field[z1+y1+x1]-field[z1+y1+x0]-field[z1+y0+x1]-field[z0+y1+x1]
       +field[z1+y0+x0]+field[z0+y1+x0]+field[z0+y0+x1]-field[z0+y0+x0];
    return Math.min(1,n/(4*r*r*1.25));
  };
  const radii=[2,4,7,13], weights=[.322,.223,.176,.128];
  for(const mesh of sorted) {
    const {position,normal,color}=mesh.geometry.attributes;
    const p=position.array, n=normal.array;
    for(let i=0;i<p.length;i+=3){
      const x=p[i]*scale+N*.5,y=(p[i+1]-.977)*scale,z=(p[i+2]+5.87)*scale;
      if(y<1||x<=0||x>=N||z<0||z>=D) continue;
      let visibility=1;
      for (let j=0;j<4;j++) {
        const r=radii[j], d=r*1.46+.36;
        visibility-=weights[j]*sample(Math.floor(x+n[i]*d-.5),
          Math.floor(y+n[i+1]*d-.5),Math.floor(z+n[i+2]*d-.5),r);
      }
      const cuff=Math.exp(-Math.pow((Math.abs(p[i])-.319)/.093,2)-Math.pow((p[i+2]+3.977)/.129,2));
      const strap=Math.exp(-Math.pow((Math.abs(p[i])-.153)/.076,2)-Math.pow((p[i+2]+3.741)/.068,2)-Math.pow((p[i+1]-1.35)/.135,2));
      const well=Math.min(1,.61+.46*Math.max(0,y/scale-.10))*(1-.235*cuff-.21*strap);
      color.setXYZ(i/3,visibility*well,visibility*well,visibility*(.066+.934*well));
    }
    mesh.material.vertexColors=true;
  }
}
