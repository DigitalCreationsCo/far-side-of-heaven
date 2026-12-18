// World-space reservoirs for the two sides of MERIDIAN's rain curtain.
// During clearing the old edge dries first, followed by deeper pools.
export const waterGLSL = /* glsl */`
  uniform vec4 uDistrictWet;
  vec2 psLocalWater(float worldX,float wet,float pools){
    float edge=smoothstep(uDistrictWet.x-.4,uDistrictWet.x+.4+uDistrictWet.w,worldX);
    return mix(uDistrictWet.yz,vec2(wet,pools),edge);
  }
`;

// Appended by prepareMaterial after its puddle code. Work in world metres,
// preserving normal maps and the material's original maximum smoothness.
export const wetVerticalGLSL = /* glsl */`
  if(psE_wet>.002) {
    vec3 wetN=normal*mat3(viewMatrix);
    float sideWet=(1.-smoothstep(.36,.79,abs(wetN.y)))*psE_wet;
    if(sideWet>.001) {
      float dist=length(cameraPosition-psE_pos);
      float stream=0., sheen=.62;
      if(dist<72.){
        // Continuous horizontal coordinate around a post, planar on walls.
        float x=psE_pos.x+.873*psE_pos.z;
        float y=psE_pos.y;
        vec2 lane=vec2(x*6.1,y*.51);
        float runoff=psE_noise(lane);
        float bend=psE_noise(lane*vec2(.44,.63)+.12);
        float flow=psE_clock*(.84+.45*psE_rain);
        vec2 film=vec2(x*34.+bend*1.72,(y+flow)*2.17);
        float drops=psE_noise(film);
        float detailFade=1.-smoothstep(19.,71.,dist);
        float stripe=smoothstep(.59,.88,psE_noise(vec2(film.x,y*.77+flow*.21)));
        stream=(stripe*(.37+.63*drops)+.4*smoothstep(.71,.86,drops))*detailFade;
        sheen+=.48*(runoff-.5)*detailFade;
        vec3 tangent=normalize(vec3(wetN.z,0.,-wetN.x));
        wetN+=tangent*(drops-.44)*stream*sideWet*.21;
        wetN.y+=sideWet*stream*(bend-.36)*.13;
        normal=normalize(mat3(viewMatrix)*wetN);
      }
      float water=sideWet*clamp(sheen+stream*.78,.15,1.);
      diffuseColor.rgb*=1.-.38*water;
      roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.18-.088*stream),water);
    }
  }
`;
