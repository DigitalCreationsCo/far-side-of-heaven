// The same optical-depth profile drives visible ringlets and the eclipse on the giant.
// Distances are measured in equatorial radii. fwidth attenuates subpixel ringlets.
export const ringGLSL = /* glsl */ `
float rHash(float q) {
  q=fract(q*.1031);
  q*=q+33.33;
  q*=q+q;
  return fract(q);
}
float rNoise(float r) {
  float p=floor(r),f=fract(r);
  return mix(rHash(p),rHash(p+1.),f*f*(3.-2.*f));
}
float rBand(float r,float lo,float hi,float w){
  return smoothstep(lo-w,lo+w,r)*(1.-smoothstep(hi-w,hi+w,r));
}
float ringOpacity(float r) {
  float w=clamp(fwidth(r)*.54,.00016,.08);
  float tau=.065*rBand(r,1.16,1.265,w+.03);
  tau+=.22*rBand(r,1.26,1.528,w+.006);
  tau+=.42*rBand(r,1.535,1.91,w);
  tau+=.33*rBand(r,1.644,1.908,w+.003);
  tau+=.17*rBand(r,1.806,1.892,w+.005);
  tau+=.07*rBand(r,1.913,1.997,w+.002);
  tau+=.46*rBand(r,2.003,2.277,w);
  tau+=.15*rBand(r,2.024,2.154,w+.002);
  tau+=.26*rBand(r,2.302,2.310,w);
  tau+=.055*rBand(r,2.336,2.404,w+.03);
  tau+=.13*rBand(r,2.386,2.39,w);
  tau*=1.-.92*rBand(r,1.361,1.373,w)-.64*rBand(r,1.713,1.721,w)
     -.89*rBand(r,2.113,2.124,w)-.95*rBand(r,2.232,2.244,w)-.75*rBand(r,1.801,1.804,w);
  float roll=mix(.5,rNoise(r*52.3),1.-smoothstep(.008,.02,w));
  float wakes=mix(.5,rNoise(r*348.),1.-smoothstep(.001,.004,w));
  float fine=mix(.5,rNoise(r*1322.),1.-smoothstep(.00025,.001,w));
  tau*=.49+.44*roll+.41*wakes+.29*fine;
  return clamp(tau,0.,.98);
}
`;

export function makeSheet({THREE:T,sun,radius}) {
  const geo = new T.RingGeometry(1.10*radius,2.47*radius,512);
  geo.rotateX(-.5*Math.PI);
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
    uniforms:{sun:{value:sun},size:{value:radius}},
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec3 sun;
      uniform float size;
      varying vec3 p;
      varying vec3 star;
      varying vec3 sight;
      void main(){
        p=position/size;
        star=sun*mat3(modelMatrix);
        sight=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix)/size;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 p;
      varying vec3 star;
      varying vec3 sight;
      ${ringGLSL}
      float fleck(vec2 x){
        vec3 h=fract(x.xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 v=normalize(sight);
        float r=length(p.xz);
        float tau=ringOpacity(r);
        float px=max(fwidth(r),.000015);
        if (tau<.001) discard;
        vec3 l=normalize(star*vec3(1.,1./.935,1.));
        float k=max(0.,dot(-p,l));
        float dist=length(p+k*l);
        float edge=.0092*k+px+.00001;
        float lit=smoothstep(1.-edge,1.+edge,dist);
        float mu=max(abs(v.y),.035);
        float mu0=max(abs(star.y),.035);
        float count=1.-exp(-tau*.76/(mu+.095));
        float light=mu0/(mu+mu0);
        float phase=max(0.,-dot(v,star));
        float scatter=.84+.64*pow(phase,5.)+.47*pow(phase,38.);
        float dusk=star.y*v.y<0.? .24+.63*exp(-tau*1.65/mu0) : 1.;
        float visible=1.-smoothstep(.0008,.002,px);
        float wave=sin(11200.*r+24.*sin(172.*r))*.05*(1.-smoothstep(.0001,.00055,px));
        float filaments=wave+.29*(rNoise(1043.*r)-.5)*visible;
        float dust=.18+.4*rNoise(r*20.)+.24*rNoise(r*136.);
        vec3 color=mix(vec3(.83,.51,.23),vec3(.32,.56,.89),dust);
        color*=.29+filaments+.19*rNoise(r*70.)+.34*tau;
        float horizon=pow(max(dot(normalize(-p),star),0.),1.5);
        vec3 reflected=vec3(.082,.094,.152)+vec3(.39,.19,.085)*(1.-horizon)/(r*r);
        vec3 radiance=color*(lit*light*scatter*dusk*vec3(1.13,1.035,.94)+reflected);
        // Striated wakes and unresolved aggregates dim the light between the
        // dense ringlets. Hold the granules in the sheet's own polar frame.
        float phi=atan(p.z,p.x);
        float debris=fleck(floor(vec2(r*3184.,phi*1420.)));
        float clump=fleck(floor(vec2(r*864.,phi*421.)));
        float strength=clamp(1.45-length(sight)*.58,.17,1.);
        float density=(debris-.5)*.62+(clump-.5)*.25;
        radiance*=1.+strength*density;
        radiance+=vec3(.33,.42,.62)*lit*pow(debris,19.)*strength*.64;
        count=clamp(count*(1.+.44*strength*density),0.,1.);
        gl_FragColor=vec4(radiance,count);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const object=new T.Mesh(geo,material);
  object.name='Tidal comb';
  object.renderOrder=3;
  return {object,update(){}}
}
