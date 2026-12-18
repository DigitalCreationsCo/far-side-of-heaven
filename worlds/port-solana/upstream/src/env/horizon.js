// Shared radiance at the edge of the water mesh and in the lower sky dome.
// The same directional sky texel is evaluated at zero elevation. Use slant
// range to the sea for the weathered shelf beyond the 10 km geometry.
export const coastline = /* glsl */`
  vec3 openSea(vec3 ray,vec3 observer,vec3 horizon){
    float below=max(0.,-ray.y);
    float height=max(0.,observer.y);
    float dip=sqrt(height*.000000314);
    float water=smoothstep(.0,.045+dip,below);
    float deep=(1.-exp(-below*8.3))*water;
    float cloud=max(uSeaFog,stratus);
    float visibility=(1.-.89*cloud)*deep;
    // Aerial views resolve kilometre-scale swells and travelling cloud
    // shadows. Fade out the projected texture in the grazing footprint.
    float detail=smoothstep(.017,.126,below);
    float range=min(80000.,height/max(.0001,below));
    vec2 surface=observer.xz+ray.xz*range;
    float illumination=1.;
    if(detail>.001){
      vec3 pos=vec3(surface*.000082+vec2(.00031,-.00013)*uTime,.52);
      vec4 mass=textureLod(vapour,pos,0.);
      vec4 bands=textureLod(vapour,pos*vec3(2.6,6.3,1.)+mass.gar*.057,0.);
      illumination+=detail*(.54*(mass.r-.5)+.35*(bands.a-.5));
    }
    vec3 marine=uFogColor*vec3(.108,.206,.331)*illumination;
    float glitter=pow(max(0.,dot(vec3(ray.x,below,ray.z),uSunDir)),68.);
    marine+=uSunColor*(.114*glitter*illumination);
    vec3 shelf=mix(horizon,uFogColor,.61*water);
    return mix(shelf,marine,visibility);
  }
`;
