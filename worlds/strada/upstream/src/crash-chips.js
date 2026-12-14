import {chipVertices} from './debris.js'

// The same indexed fan supports a triangular glass sliver and a twisted
// return flange. All profiles use the same winding and centre point. Two
// nonnegative weights interpolate the outline without making extra draws.
export const chipProfiles={
  glassPoint:[
    -.981,.016,-.802, .152,-.007,-.626, .974,-.008,-.481, .203,.006,.183, -.358,.002,.366,
    -.211,.008,.959, .71,.015,-.492, -.621,-.01,-.115, -.048,.009,-.071
  ],
  foldedPoint:[
    -.898,-.11,-.619, .111,.131,-.828, .942,-.031,-.283, .812,.191,.631, -.687,.061,.874,
    -.096,-.052,.388, .498,-.107,-.357, -.963,-.021,.096, .071,.136,.005
  ]
}

// Store the actual local support points once when releasing the fragment.
// Contact with a verge, a roof or the ground uses the same dimensions,
// twist and broken lip as the instanced shader, including after pool reuse.
export function shapeChip(p,glass,folded){
  p.glass=glass
  p.folded=folded
  const {glassPoint:g,foldedPoint:f}=chipProfiles
  const {width:w,length:l,bend,contour}=p
  const base=1-glass-folded
  let thickness=0
  for(let i=0;i<chipVertices.length;i+=3){
    contour[i]=w*(base*chipVertices[i]+glass*g[i]+folded*f[i])
    contour[i+1]=w*bend*(base*chipVertices[i+1]+glass*g[i+1]+folded*f[i+1])
    contour[i+2]=l*(base*chipVertices[i+2]+glass*g[i+2]+folded*f[i+2])
    thickness=Math.max(thickness,Math.abs(contour[i+1]))
  }
  p.thickness=thickness
}
