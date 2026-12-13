import * as THREE from 'three';

// Topographic atlas for the reflecting surface and the surf. The two channels
// contain the highest rock elevation and distance to the actual 20 cm contour.
// Rasterizing once avoids a second scene render and allows displaced reflections
// from beyond the camera frustum. Units of the map are one metre per pixel.
const W=1024,H=3072, X=588,Z=2320;
export function survey(geometry){
  const p=geometry.getAttribute('position').array, f=geometry.index.array;
  const h=new Uint8Array(W*H);
  const surf=new Float32Array(W*H).fill(64);
  const segments=[];
  for(let i=0;i<f.length;i+=3){
    let a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3;
    const x0=p[a]+X-.5,z0=p[a+2]+Z-.5,y0=p[a+1];
    const x1=p[b]+X-.5,z1=p[b+2]+Z-.5,y1=p[b+1];
    const x2=p[c]+X-.5,z2=p[c+2]+Z-.5,y2=p[c+1];
    const left=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),right=Math.min(W-1,Math.floor(Math.max(x0,x1,x2)));
    const bottom=Math.max(0,Math.ceil(Math.min(z0,z1,z2))),top=Math.min(H-1,Math.floor(Math.max(z0,z1,z2)));
    if(left>W || right<0 || top<0 || bottom>H || Math.max(y0,y1,y2)<.2) continue;
    if(Math.min(y0,y1,y2)<.2){
      const crosses=[];
      for(const [m,n] of [[a,b],[b,c],[c,a]]){
        if((p[m+1]<.2)===(p[n+1]<.2)) continue;
        const q=(.2-p[m+1])/(p[n+1]-p[m+1]);
        crosses.push(p[m]+(p[n]-p[m])*q,p[m+2]+(p[n+2]-p[m+2])*q);
      }
      if(crosses.length===4){
        const [ax,az,bx,bz]=crosses;
        const d=Math.hypot(bx-ax,bz-az);
        const count=Math.ceil(d*2)+1;
        for(let j=0;j<=count;j++){
          const x=Math.floor(ax+(bx-ax)*j/count+X),z=Math.floor(az+(bz-az)*j/count+Z);
          if(x>=0&&x<W&&z>=0&&z<H)surf[x+z*W]=0;
        }
        if(d>.09)segments.push([ax,az,bx,bz,d]);
      }
    }
    if(left>right||bottom>top)continue;
    const det=(x1-x0)*(z2-z0)-(z1-z0)*(x2-x0);
    if(Math.abs(det)<1e-7)continue;
    for(let z=bottom;z<=top;z++)for(let x=left;x<=right;x++){
      const u=((x-x0)*(z2-z0)-(z-z0)*(x2-x0))/det;
      const v=((z-z0)*(x1-x0)-(x-x0)*(z1-z0))/det;
      if(u<0||v<0||u+v>1)continue;
      const k=x+z*W;
      h[k]=Math.max(h[k],Math.min(255,y0+(y1-y0)*u+(y2-y0)*v));
    }
  }
  for(let i=W+1;i<W*(H-1)-1;i++){
    surf[i]=Math.min(surf[i],1+surf[i-1],1+surf[i-W],1.414+Math.min(surf[i-W-1],surf[i-W+1]));
  }
  const bytes=new Uint8Array(W*H*2);
  for(let i=W*(H-1)-2;i>W;i--){
    surf[i]=Math.min(surf[i],1+surf[i+1],1+surf[i+W],1.414+Math.min(surf[i+W-1],surf[i+W+1]));
    bytes[2*i]=h[i];
    bytes[2*i+1]=Math.min(255,surf[i]*4);
  }
  const map=new THREE.DataTexture(bytes,W,H,THREE.RGFormat,THREE.UnsignedByteType);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.name='Reflected relief and shoal distance';map.needsUpdate=true;
  // A buried fracture can have its own contour inside a stack. Retain
  // only exposed faces adjacent to water and cap coincident spray sources.
  // Count by length instead of face count so tessellation density does not
  // determine how hard a wave breaks on a rock.
  const counts=new Uint8Array(W*H);
  const exposed=[];
  for(const [ax,az,bx,bz,len] of segments){
    const n=Math.ceil(len);
    for(let i=0;i<n;i++){
      const u=i/n,v=(i+1)/n;
      const x=ax+(bx-ax)*u,z=az+(bz-az)*u;
      const col=Math.floor(x+X),row=Math.floor(z+Z),k=col+row*W;
      if(col<2||row<2||col>=W-2||row>=H-2 || counts[k]>=4)continue;
      if(Math.min(h[k],h[k+1],h[k-1],h[k+W],h[k-W],h[k+2],h[k-2],h[k+2*W],h[k-2*W])>1)continue;
      counts[k]++;
      exposed.push([x,z,ax+(bx-ax)*v,az+(bz-az)*v,len/n]);
    }
  }
  return {map,segments:exposed};
}

export const shoreGLSL = /* glsl */`
  uniform sampler2D uRelief;
  vec2 relief(vec2 p) {
    vec2 u=(p+vec2(588.,2320.))/vec2(1024.,3072.);
    return textureLod(uRelief,u,0.).rg*vec2(255.,63.75);
  }
  float validity(vec2 p){
    vec2 edge=vec2(512.,1536.)-abs(p+vec2(76.,784.));
    return smoothstep(6.,73.,min(edge.x,edge.y));
  }
  // Trace over the elevation field in increasing steps. Occluded sky
  // reflections break up into slivers on sunward facets of the capillaries.
  vec3 reflectCoast(vec2 p,vec3 ray,vec3 sky,float start,float roughness,float dist){
    if(dist>780. || ray.y<-.08 || ray.y>.92) return sky;
    float span=1.-smoothstep(400.,780.,dist);
    float s=max(1.8,start*.71);
    vec2 probe=p;
    float amount=0.;
    for(int i=0;i<13;i++){
      probe=p+ray.xz*s;
      vec2 a=relief(probe);
      float y=1.26+max(.008,ray.y)*s;
      float penumbra=1.3+s*(.013+.02*roughness);
      float hit=smoothstep(y-.83*penumbra,y+penumbra,a.x)*validity(probe);
      amount=max(amount,hit*(1.-smoothstep(136.,310.,s)));
      if(amount>.88 || s>310.)break;
      s+=max(2.3+s*.081,a.y*.78);
    }
    vec3 tint=mix(vec3(.018,.036,.058),vec3(.083,.045,.104),smoothstep(132.,258.,-probe.x));
    return mix(sky,tint,amount*span*.92);
  }
`;