import * as THREE from 'three';

export function randomSource(seed) {
  let a = (seed | 0) ^ 0xd73ce935;
  return () => {
    a = (Math.imul(a,1664525)+1013904223) >>> 0;
    return a/4294967296;
  };
}

// Inverse transform an array of complex spectral coefficients along one
// dimension. Two such sweeps give a tile without a boundary discontinuity.
function sweep(re, im, side, columns) {
  const step = columns ? side : 1;
  for (let lane=0; lane<side; lane++) {
    const base = columns ? lane : lane*side;
    for (let i=1, j=0; i<side; i++) {
      let bit=side>>1;
      while (j&bit) {
        j ^= bit;
        bit >>= 1;
      }
      j |= bit;
      if (i<j) {
        const x=base+i*step, y=base+j*step;
        const tr=re[x], ti=im[x];
        re[x]=re[y]; im[x]=im[y]; re[y]=tr; im[y]=ti;
      }
    }
    for (let n=2; n<=side; n*=2) {
      const c=Math.cos(2*Math.PI/n), s=Math.sin(2*Math.PI/n);
      for (let i=0; i<side; i+=n) {
        let a=1, b=0;
        for (let j=0; j<n/2; j++) {
          const u=base+(i+j)*step, v=u+step*n/2;
          const tr=a*re[v]-b*im[v], ti=a*im[v]+b*re[v];
          re[v]=re[u]-tr; im[v]=im[u]-ti;
          re[u]+=tr; im[u]+=ti;
          const tmp=a*c-b*s;
          b=b*c+a*s;
          a=tmp;
        }
      }
    }
  }
}

function spectrum(side, rng, wind) {
  const re=new Float32Array(side*side), im=new Float32Array(side*side);
  for (let y=0, p=0; y<side; y++) {
    const ky=y<side/2 ? y : y-side;
    for (let x=0; x<side; x++,p++) {
      const kx=x<side/2 ? x : x-side;
      const k2=kx*kx+ky*ky;
      if (!k2) continue;
      const direction=(.43*kx-.903*ky)/Math.sqrt(k2);
      const energy=wind
        ? Math.sqrt(.17+direction*direction) * Math.exp(-100/k2-k2*.000059) / k2
        : Math.exp(-7/k2-k2*.00013) / Math.pow(k2,.93);
      const amplitude=energy*Math.sqrt(-2*Math.log(.000001+rng()*.999998));
      const phase=rng()*2*Math.PI;
      re[p]=amplitude*Math.cos(phase);
      im[p]=amplitude*Math.sin(phase);
    }
  }
  // Independent circular complex Gaussians permit taking the real part.
  // Normalization below absorbs the constant scale of the transform.
  sweep(re,im,side,false);
  sweep(re,im,side,true);
  return re;
}

function normalizeByte(value) {
  return Math.min(255,Math.max(0,Math.round(value)));
}

// RG are directional capillary-wave slopes, B is isotropic turbulence
// and A is the radius of a cell within the aerated surface film.
export function makeSeaTile(seed) {
  const n=512, count=n*n, mask=n-1, data=new Uint8Array(count*4);
  const rand=randomSource(seed);
  const h=spectrum(n,rand,true);
  const noise=spectrum(n,rand,false);
  const cells=52, points=Float32Array.from({length:cells*cells*2},rand);
  let variance=0, slopeVariance=0;
  for (let y=0; y<n; y++) {
    for (let x=0; x<n; x++) {
      const i=y*n+x;
      const sx=h[y*n+((x+1)&mask)]-h[y*n+((x-1)&mask)];
      const sy=h[((y+1)&mask)*n+x]-h[((y-1)&mask)*n+x];
      slopeVariance+=(sx*sx+sy*sy)*.5;
      variance+=noise[i]*noise[i];
    }
  }
  const slopeScale=42*Math.sqrt(count/slopeVariance);
  const noiseScale=47*Math.sqrt(count/variance);
  for (let y=0; y<n; y++) {
    for (let x=0; x<n; x++) {
      const i=y*n+x;
      const sx=h[y*n+((x+1)&mask)]-h[y*n+((x-1)&mask)];
      const sy=h[((y+1)&mask)*n+x]-h[((y-1)&mask)*n+x];
      const gx=(x+.5)*cells/n, gy=(y+.5)*cells/n;
      let d1=8,d2=8;
      for (let v=(gy|0)-1; v<=(gy|0)+1; v++) {
        for (let u=(gx|0)-1; u<=(gx|0)+1; u++) {
          const p=2*((u+cells)%cells+((v+cells)%cells)*cells);
          const dx=gx-u-.09-.82*points[p], dy=gy-v-.09-.82*points[p+1];
          const d=dx*dx+dy*dy;
          d2=Math.min(d2,Math.max(d1,d));
          d1=Math.min(d1,d);
        }
      }
      data[4*i]=normalizeByte(127.5+sx*slopeScale);
      data[4*i+1]=normalizeByte(127.5+sy*slopeScale);
      data[4*i+2]=normalizeByte(127.5+noise[i]*noiseScale);
      data[4*i+3]=normalizeByte(255*(Math.sqrt(d2)-Math.sqrt(d1)) * 1.28);
    }
  }
  const tile=new THREE.DataTexture(data,n,n,THREE.RGBAFormat,THREE.UnsignedByteType);
  tile.name='Wind-driven sea spectrum and foam cells';
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping;
  tile.generateMipmaps=true;
  tile.minFilter=THREE.LinearMipmapLinearFilter;
  tile.magFilter=THREE.LinearFilter;
  tile.anisotropy=4;
  tile.needsUpdate=true;
  return tile;
}

