import { flash,footPulse } from './plankton.js';

// Phase-coherent shoreward advection. Three unrelated folded noise
// contours thin down into filaments as the water drains between uprushes.
// Keep the blue cellular channel out of the swash.
export const lace=`
${footPulse}
float froth(vec2 p,float phase,float sheet,float t) {
  vec2 q=vec2(p.y,p.x);
  float run=.24*sin(phase-.18);
  q.y+=run;
  vec4 wash=texture2D(ripple,q*vec2(.065,.12)+vec2(.008*t,.013*t));
  vec4 eddy=texture2D(ripple,mat2(.138,.113,-.207,.274)*q-vec2(.026*t,.011*t));
  q.y+=.36*(wash.a-.5)+.14*(eddy.a-.5);
  q.x+=.18*(eddy.a-.5)+.072*(wash.x-.5);
  q+=(eddy.xy-.5)*.027;
  vec4 folds=texture2D(ripple,mat2(.249,.201,-.522,.645)*q+vec2(-.021*t,.035*t));
  vec4 strands=texture2D(ripple,mat2(.17,1.13,-1.61,.37)*q+vec2(.082*t,-.043*t));
  vec4 spray=texture2D(ripple,q*vec2(3.54,5.84)+vec2(.049*t,.09*t));
  float turbulence=folds.a+.21*(strands.a-.5)+.142*(spray.a-.5);
  float density=sheet+.52*(wash.a-.5)+.49*(eddy.a-.5);
  float body=smoothstep(.49,.84,density+.6*(turbulence-.5));
  float line=abs(turbulence-.52+.28*(wash.a-.5));
  float thread=1.-smoothstep(.004,.034+.041*sheet,line);
  float wisps=1.-smoothstep(.003,.046,abs(strands.a-.53+.36*(turbulence-.5)));
  float frothiness=thread*(.58+.51*spray.a)+wisps*.53;
  float flakes=smoothstep(.52,.77,spray.a+.41*(strands.a-.5));
  float veil=smoothstep(.07,.5,density+.32*(turbulence-.5))*(frothiness+.32*flakes);
  return clamp(body*(.68+.4*spray.a)+veil,0.,1.);
}
// The film and ocean meet on separate meshes. Use the same optical depth
// and illumination on both sides of the last few millimetres of water.
${flash}
vec3 washColor(float crest,vec3 light){
  return mix(vec3(.235,.239,.228),vec3(.73,.79,.80),crest)*light;
}`;
