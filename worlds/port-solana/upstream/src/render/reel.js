// Offline cinematography. Sample the linear HDR negative before bloom so a
// defocused lamp becomes an aperture disc rather than a blurred white pixel.
export const exposure=`
uniform float shutter, focusM, aperture;
float circleOfConfusion(float z){
  // Negative values cover foreground, positive values cover background.
  return focusM>0.?clamp((1.-focusM/max(.03,z))*aperture*16.,-20.,20.):0.;
}
void main(){
  float raw=texture2D(depthTex,st).x,z=viewZ(raw);
  vec4 old=previous(st,raw);
  vec2 trail=old.w>0.?(old.xy-st)*shutter:vec2(0.);
  float speed=length(trail/pixel);
  trail*=min(1.,44./max(speed,.01));
  float coc=circleOfConfusion(z),r=abs(coc);
  vec3 center=texture2D(source,st).rgb;
  if(r<.45&&speed<.4){gl_FragColor=vec4(center,1.);return;}
  vec3 sum=center;
  float norm=1.;
  // Fixed, stratified shutter intervals decorrelated from the golden-angle
  // aperture samples. No frame-varying grain and no smearing across a cut.
  int n=r>6.?64:r>.45?40:16;
  vec2 axis=vec2(.707107,.707107);
  for(int i=0;i<64;i++){
    if(i>=n)break;
    float t=(float(i)+.5)/float(n);
    float exposureTime=r<.45?t:fract(t*13.);
    vec2 q=st+trail*(exposureTime-.5)+pixel*sqrt(t)*axis*r;
    float other=readZ(q);
    float w=smoothstep(.77,.98,other/z);
    // A close object must not borrow the colour of a distant backdrop.
    if(coc<-.45)w*=1.-smoothstep(1.03,1.28,other/z);
    sum+=textureLod(source,q,0.).rgb*w;norm+=w;
    axis=mat2(-.737369,.675490,-.675490,-.737369)*axis;
  }
  gl_FragColor=vec4(sum/norm,1.);
}`;
