const header = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uAge, uScale, uPower, uPhase, uHeight;
attribute vec4 birth;
attribute vec4 motion;
attribute vec4 grain;
const vec3 key = vec3(.6796, .4598, -.5697);
const vec3 warm = vec3(1., .91, .80);
const vec3 blue = vec3(.43, .72, 1.);
const vec3 chill = vec3(.16, .40, .87);

vec3 freeFlight(float age) {
    float shift = sin(grain.w*39. + uPhase);
    return birth.xyz + motion.xyz * (max(age, 0.) * (1. + .028 * shift));
}

vec3 skyDir(vec3 view) {
    return inverseTransformDirection(view, viewMatrix);
}
`;

// Project each anisotropic Gaussian parcel onto the plane perpendicular to
// the eye ray, with the long axis following its three-dimensional velocity.
// The same closed-form trajectory works for every shutter sample.
export const streamVertex = header + /* glsl */`
varying vec3 vGlow;
varying vec2 vPoint;

void main() {
    float age = uAge - birth.w;
    float dt = max(age,0.);
    vPoint = position.xy;
    vec3 centre = (modelViewMatrix * vec4(freeFlight(dt),1.)).xyz;
    vec3 eye = -normalize(centre + vec3(0.,0.,.0001));
    vec3 v = normalize(mat3(modelViewMatrix) * motion.xyz);
    vec3 tangent = v - eye * dot(v,eye);
    float foreshortening = length(tangent);
    vec3 along = (foreshortening > .00001) ? tangent / foreshortening :
                 normalize(cross(eye,vec3(0.,1.,0.)));
    vec3 side = cross(eye,along);
    float metresPerPixel = max(.00001, 2.*abs(centre.z) / (uHeight * projectionMatrix[1][1]));
    float w = motion.w * uScale;
    float h = w;
    float fade = uPower * grain.y;
    vec3 view = skyDir(eye);
    float ahead = max(dot(-key,view),0.);
    float phase = .59 + .26*dot(view,key)*dot(view,key) + 1.96*pow(ahead,9.);

    #ifdef JET
        // Initially brilliant metal-line emission, cooling into a thin
        // rose/cobalt corona. The ionised flow thins quickly in vacuum.
        float tau = dt * (.86 + .42*grain.w);
        fade *= smoothstep(0.,.081,age) * (1. - smoothstep(.32,.96,tau));
        float knots = .55+.45*pow(.5+.5*cos(41.*dt+birth.w*18.+grain.w*6.),2.);
        fade *= 1.24*knots / (1. + 9.7*tau*tau);
        w *= 1.+1.43*dt;
        h = grain.x * (1.+.82*dt) * uScale;
        float temperature = smoothstep(.045,.72,tau);
        vec3 line = mix(vec3(.33,.68,1.2), vec3(1.27,.26,.083), grain.z);
        vec3 outer = mix(vec3(.32,.25,.8), vec3(1.17,.205,.042), grain.z);
        vGlow = mix(mix(vec3(1.1,1.12,1.16),line,.47+.45*grain.w),outer,temperature);
    #endif

    #ifdef VEIL
        // Frozen mist. Column density falls as the free stream widens.
        // Multi-scale fans leave narrow threads interleaved with clear space.
        w *= 1. + dt * (.61 + grain.w * .34);
        h = grain.x * w;
        fade *= smoothstep(.026,.286,age) * .061 / (1.+.34*dt*dt);
        float hot = (1.-smoothstep(.22,1.45,uAge)) * exp(-.002*length(freeFlight(dt)));
        vec3 hue = mix(blue,chill,.24+.56*grain.z);
        vGlow = hue * phase + warm * .22 + hot*vec3(1.6,.78,.33);
    #endif

    #ifdef GLITTER
        // Each unresolved, spinning plate has a basal face and three
        // distinct side-face directions. The star and eye choose the glint.
        float spin = grain.x + dt * grain.z + uPhase;
        float heading = grain.w*84.2;
        vec3 radial = vec3(cos(heading),0.,sin(heading));
        vec3 axis = vec3(-radial.z,0.,radial.x);
        vec3 basal = cos(spin)*radial + sin(spin)*vec3(0.,1.,0.);
        vec3 tangentFace = cross(axis,basal);
        vec3 halfVector = normalize(view + key + vec3(0.,.0001,0.));
        vec2 angles = vec2(dot(axis,halfVector),dot(tangentFace,halfVector));
        float sideA = abs(angles.x*.5)+abs(angles.y*.866025);
        float brightness = max(abs(dot(halfVector,basal)), sideA);
        float glint = pow(saturate(brightness),143.);
        float density = smoothstep(.031,.13,age) / (1.+.15*dt);
        float thermal = 1.-smoothstep(.15,.95,uAge);
        float projected = max(.001, w/metresPerPixel);
        float pixelRadius = max(1.46,projected) + 1.45*glint;
        w = metresPerPixel * pixelRadius;
        h = w * (1. + grain.w*.5);
        fade *= density * min(1.,.114 + .83*pow(projected,1.27));
        vGlow = blue*(.75+.37*phase)+thermal*warm*.87+warm*(12.1*glint);
    #endif

    float yRadius = max(1.36*metresPerPixel,w);
    float xRadius = max(yRadius,mix(w,h,foreshortening));
    float viewLimit = max(0., -centre.z) / projectionMatrix[1][1];
    fade *= smoothstep(0.,3.7*w,viewLimit) * min(w/yRadius,1.);
    vGlow *= fade;
    vec3 viewPosition = centre + side * (vPoint.y * yRadius) + along * (vPoint.x * xRadius);
    gl_Position = fade > .00001 ? projectionMatrix * vec4(viewPosition,1.) : vec4(2.,2.,2.,1.);
    #include <logdepthbuf_vertex>
}
`;

export const streamFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vGlow;
varying vec2 vPoint;
void main() {
    #include <logdepthbuf_fragment>
    float d = dot(vPoint,vPoint);
    if(d >= 1.) discard;
    float core = exp(-5.24*d);
    #ifdef JET
        // Broad, faint sheath surrounding the bright streamlines.
        core = .42 * exp(-4.1*d) + .91 * exp(-3.8*d - 24.*vPoint.y*vPoint.y);
    #endif
    vec3 radiance = vGlow * core * (1.-smoothstep(.72,1.,d));
    float coverage = clamp(max3(radiance),.0001,1.);
    gl_FragColor = vec4(radiance/coverage,coverage);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

export const prismVertex = header + /* glsl */`
varying vec3 vN, vEye, vCell;
varying float vDensity;
varying float vGrain;

vec3 whirl(vec3 v,vec3 axis, float spin) {
    float c = cos(spin);
    return v*c + cross(axis,v)*sin(spin) + axis*dot(axis,v)*(1.-c);
}

void main() {
    float age = uAge - birth.w;
    vec3 centre = freeFlight(age);
    float spin = grain.x + grain.z*age + uPhase;
    vec3 axis = normalize(vec3(sin(grain.w*143.),cos(grain.w*71.),sin(grain.w*47.)));
    vec3 shape = vec3(.55 + .53*grain.w,1.,grain.y);
    float growth = smoothstep(.016,.165,age);
    vec3 point = centre + whirl(position * shape,axis,spin) * motion.w * growth;
    vec3 view = (modelViewMatrix * vec4(point,1.)).xyz;
    vEye = skyDir(-view);
    vN = normalize(mat3(modelMatrix) * whirl(normal / shape,axis,spin));
    vDensity = uPower * growth;
    vCell = position;
    vGrain = grain.w;
    gl_Position = projectionMatrix * vec4(view,1.);
    #include <logdepthbuf_vertex>
}
`;

export const prismFragment = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vN, vEye, vCell;
varying float vDensity, vGrain;
uniform float uAge;
const vec3 key = vec3(.6796,.4598,-.5697);

void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vN);
    vec3 eye = normalize(vEye);
    vec3 reflectDir = reflect(-eye,n);
    vec3 halfVec = normalize(key+eye+vec3(0.,.00001,0.));
    float frost = pow(1.-saturate(dot(n,eye)),4.);
    float diffuse = abs(dot(key,n));
    float gleam = pow(saturate(dot(n,halfVec)),840.);
    float hue = (.5 + .5 * reflectDir.y);
    vec3 sky = mix(vec3(.034,.079,.144),vec3(.56,.83,1.0),hue);
    vec3 sheen = vec3(1.,.95,.88)*(8.*gleam+.16*diffuse);
    vec3 colour = mix(vec3(.043,.151,.215),sky,.17+.57*frost+.18*diffuse);
    colour += sheen + vec3(.73,.31,.13) * (1.-smoothstep(.2,1.3,uAge));

    // Closest pieces resolve basal growth lines and internal cleavage.
    vec3 p = vCell + vec3(0.,0.,vGrain*4.);
    float band = dot(p,vec3(.07,.13,1.)) * 83.;
    float resolved = 1.-smoothstep(.29,2.9,fwidth(band));
    float ridges = pow(.5+.5*cos(band),8.) * resolved;
    float plane = dot(vCell,normalize(vec3(.78,-.57,.31))) + .12*sin(vCell.z*5. + vGrain*67.);
    float fault = (1.-smoothstep(0.,.024,abs(plane))) * resolved;
    colour += vec3(.3,.56,.68)*(.29*ridges+.67*fault);
    gl_FragColor = vec4(colour,clamp(vDensity*(.42+.39*diffuse+.31*frost+gleam),0.,.98));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;
