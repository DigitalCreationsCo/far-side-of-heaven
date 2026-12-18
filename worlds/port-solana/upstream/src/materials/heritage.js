// Until the city supplies a more detailed boundary use the deco_beach bounds.
export function inHeritage(g,x,z){
  return g.city?.isHeritage?.(x,z)??(x>=850&&x<=1260&&z>=-1520&&z<=1530);
}
export const heritageMask=/* glsl */ `
#ifndef PS_HERITAGE
#define PS_HERITAGE
bool psHeritage(vec3 P){
  if(P.x<=790.||abs(P.z)>1520.||P.x>1262.)return false;
  // Early out over the entire inhabited middle of the Key.
  if(P.x>=885.&&P.x<1238.)return true;
  float z=P.z;
  float shore=1250.+8.*sin(z/207.)+2.6*sin(z/59.)+1.3*sin(z/28.);
  float west=840.+12.*sin(z/325.)+5.*sin(z/156.)+4.*sin(z/72.)
    +19.*sin(z/186.)-12.*sin(z/87.)-13.*exp(-(z+986.)*(z+986.)/38000.);
  return P.x>=west&&P.x<=shore;
}
#endif
`;
