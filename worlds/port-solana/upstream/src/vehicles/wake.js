import * as T from 'three';

// Eight nearby wakes share one grid and one draw. Sample the same surface as
// buoyancy at each crest, keeping the foam in contact through a banked turn.
export function boatWakes(game){
  const rows=22,cols=8,count=8,total=(rows+1)*(cols+1)*count;
  const geo=new T.BufferGeometry(),index=[],st=new Float32Array(total*3);
  const position=new T.BufferAttribute(new Float32Array(total*3),3).setUsage(T.DynamicDrawUsage);
  const pattern=new T.BufferAttribute(st,3).setUsage(T.DynamicDrawUsage);
  for(let i=0;i<count;i++)for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const a=(i*(rows+1)+j)*(cols+1)+k,b=a+cols+1;
    index.push(a,b,a+1,b,b+1,a+1);
  }
  geo.setAttribute('position',position);geo.setAttribute('pattern',pattern);geo.setIndex(index);
  const mat=new T.ShaderMaterial({
    uniforms:{clock:game.uniforms.uTime,night:game.uniforms.uNight},
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute vec3 pattern;
      varying vec3 trail;
      void main(){trail=pattern;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      uniform float clock,night;
      varying vec3 trail;
      float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        float s=trail.y,x=trail.x;
        vec2 q=vec2(x*(6.+12.*s),s*32.-clock*3.);
        float n=noise(q)*.24+noise(q*2.13)*.31+noise(q*6.2)*.22+noise(q*19.)*.23;
        float r=abs(x)-.656-.061*sin(s*29.)-(n-.5)*.42;
        float crest=exp(-79.*r*r)*(1.-smoothstep(.42,1.,s));
        float prop=exp(-6.*x*x)*(1.-smoothstep(.19,.85,s))*smoothstep(.027,.162,s);
        float foam=smoothstep(.319,.705,n)*max(crest,prop)*smoothstep(0.,.097,s)*trail.z;
        vec3 color=mix(vec3(.58,.83,.89),vec3(.969,1.,1.),n)*mix(1.56,.088,night);
        gl_FragColor=vec4(color,.914*foam);
      }
    `
  });
  const mesh=new T.Mesh(geo,mat);mesh.name='Planing wakes';mesh.frustumCulled=mesh.visible=false;
  game.scene.add(mesh);
  function water(x,z){return (game.nature?.heightAt?.(x,z)??game.city?.seaLevel??0)+.026}
  return function wake(fleet){
    let n=0,p=0;
    for(const v of fleet){
      if(!v.spec.boat||v.forwardSpeed<1.14||v.viewDistance>177)continue;
      const {x,z}=v.position;
      if(game.city&&!game.city.isWater(x,z))continue;
      const power=Math.min(1,(v.forwardSpeed-1.14)/9.1),length=4.75+Math.min(19,v.forwardSpeed*.911);
      const a=Math.sin(v.heading),c=Math.cos(v.heading);
      for(let j=0;j<=rows;j++){
        const s=j/rows,d=s*length+.327,halfWidth=1.38+.341*d;
        const turn=(v.yaw||0)*s*s*length*.29;
        const px=x-d*a+turn*c,pz=z-d*c-turn*a;
        const left=water(px-halfWidth*c,pz+halfWidth*a),mid=water(px,pz),right=water(px+halfWidth*c,pz-halfWidth*a);
        for(let k=0;k<=cols;k++){
          const t=2*k/cols-1,y=mid+Math.abs(t)*((t<0?left:right)-mid);
          position.setXYZ(p,px+t*halfWidth*c,y,pz-t*halfWidth*a);
          pattern.setXYZ(p++,t,s,power);
        }
      }
      if(++n===count)break;
    }
    mesh.visible=n>0;
    if(n){
      geo.setDrawRange(0,rows*cols*6*n);
      for(const a of [position,pattern]){a.clearUpdateRanges();a.addUpdateRange(0,p*3);a.needsUpdate=true}
    }
  };
}
