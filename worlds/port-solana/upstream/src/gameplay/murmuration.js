import * as T from 'three';

// Keep the engine's two GPU state buffers and neighbourhood integration.
// Sample real boid positions and velocities once per point and advect a
// continuous cloud through those currents, without drawing swept wing meshes.
export function murmuration(game,flock){
  const parent=flock?.mesh,sim=parent?.material?.uniforms;
  if(!sim?.locations||!sim?.speeds||!sim?.width)return null;
  const geo=new T.BufferGeometry(),rand=game.rng('gameplay/flock-density');
  const positions=new Float32Array(flock.count*3),seeds=new Float32Array(flock.count*2);
  for(let i=0;i<flock.count;i++){
    // A softly bounded cross-section. Different members keep their own
    // offsets through each change of shape, so the waves stay coherent.
    const major=rand()*2-1,falloff=Math.sqrt(1-major*major);
    positions[i*3]=major;
    positions[i*3+1]=(rand()+rand()+rand()-1.5)*falloff;
    positions[i*3+2]=(rand()+rand()+rand()-1.5)*falloff;
    seeds[i*2]=rand();seeds[i*2+1]=rand();
  }
  geo.setAttribute('position',new T.BufferAttribute(positions,3));
  geo.setAttribute('member',new T.BufferAttribute(seeds,2));
  const field={value:0},ripple={value:new T.Vector4()};
  const mat=new T.ShaderMaterial({
    uniforms:{...sim,field,ripple},transparent:true,depthWrite:false,
    vertexShader:`
      uniform sampler2D locations,speeds;uniform int width;
      uniform float clock,cruise,radius,scatter,field;
      uniform vec4 ripple;
      attribute vec2 member;varying float glint,fade;
      void main(){
        ivec2 at=ivec2(gl_VertexID%width,gl_VertexID/width);
        vec3 curr=texelFetch(locations,at,0).xyz/radius;
        vec4 state=texelFetch(speeds,at,0);
        vec3 speed=state.xyz/max(1.,cruise);
        float t=clock,x=position.x,h=position.y,z=position.z;
        // Slowly exchanging lobes squeeze the cross-section. A longitudinal
        // travelling compression piles up density ahead of a changing bend.
        float knot=sin(t*.73+1.1);
        x+=.148*sin(x*4.62-t*1.56)+.041*cos(x*7.6+t*1.41);
        float twist=1.39*sin(x*2.3-t*.63)+x*1.6;
        vec2 yz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*vec2(h,z);
        float root=sin(3.73*x-t*1.14);
        float spread=.115+.071*root+.098*(.5+.5*cos(6.3*x+t*.89));
        vec3 p=vec3(x*(.91+.15*knot),yz.x*spread,yz.y*.214);
        float lift=.24*sin(3.58*x+t*.94)+.125*sin(6.2*x-t*.58)+.067*sin(x*9.34+t*1.45);
        p.y+=lift+.14*yz.y*sin(4.2*x-t)+.086*cos(2.3*x+t*1.71);
        p.z+=.233*sin(3.17*x-t*.65)+.095*root;
        // Local boid velocity provides alignment. Retain enough turbulence
        // to keep the narrowest folds from converging into hard lines.
        p+=.079*curr+speed*.034+(member.x-.5)*.017;
        float pass=fract(t*.189);
        vec3 predator=vec3(pass*2.9-1.45,.29*sin(t+pass*4.),.21*cos(t*.75));
        vec3 away=p-predator;
        p+=away*(1.57*exp(-dot(away,away)*12.6)*sin(pass*3.14159));
        p.y+=.082*exp(-dot(away,away)*8.);
        float turn=.47+.36*sin(t*.34);
        p.xz=mat2(sin(turn),-cos(turn),cos(turn),sin(turn))*p.xz;
        // Small work units fan out near their assigned job. Use the same
        // point renderer when the broad formation contracts out of sight.
        p=mix(.61*p+.17*curr,p*vec3(.84,.76,.84),field);
        vec3 shock=p-ripple.xyz;
        p+=normalize(shock+vec3(.0001))*ripple.w*(.18+member.y*.39);
        p+=scatter*.23*vec3(cos(17.*member.y),sin(16.*member.x),cos(14.*member.x));
        vec4 eye=modelViewMatrix*vec4(p*radius,1.);
        gl_Position=projectionMatrix*eye;
        float distance=max(1.,-eye.z);
        gl_PointSize=clamp(590./distance,1.2,2.);
        float wink=cos(member.x*53.7+clock*(2.3+member.y*2.9)+speed.y);
        glint=smoothstep(.942,.999,wink)*(.42+.58*member.y);
        fade=(1.-smoothstep(760.,1710.,distance))*(.91+.09*member.x);
      }`,
    fragmentShader:`
      varying float glint,fade;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float cover=1.-smoothstep(.47,1.18,d);
        vec3 shell=vec3(.017,.027,.039);
        vec3 nav=vec3(.39,.87,1.32)*glint;
        gl_FragColor=vec4(shell+nav,fade*cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const points=new T.Points(geo,mat);
  points.name='Maintenance density currents';points.userData.psSwarm=true;
  geo.boundingSphere=parent.geometry.boundingSphere;
  parent.material.visible=false;parent.add(points);
  function disturb(p){
    const q=flock.position,r=flock.radius;
    ripple.value.set((p.x-q.x)/r,(p.y-q.y)/r,(p.z-q.z)/r,1);
  }
  function tick(dt,wide){
    field.value+=((wide?1:0)-field.value)*Math.min(1,dt*1.67);
    ripple.value.w=Math.max(0,ripple.value.w-dt*.39);
  }
  return {points,tick,disturb};
}
