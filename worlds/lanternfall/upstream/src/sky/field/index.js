// Each magnitude bin uses a different orientation of a pair of equal-area
// hemispheres. Position, colour and flux belong to a star, never to a pixel.
export const fieldGLSL = /* glsl */`
uint sfMix(uint x) {
    x ^= x >> 16u;
    x *= 0x7feb352du;
    x ^= x >> 15u;
    x *= 0x846ca68bu;
    return x ^ (x >> 16u);
}
vec2 sfPair(uint x) {
    return (vec2(x & 65535u, x >> 16u) + .5) * (1. / 65536.);
}

// Linear sRGB at equal Y along the Planckian locus. The quantiles interpolate
// 2400, 3900, 6100, 10000 and 25000 K. OB associations skew toward hot stars.
vec3 sfSpectrum(float u) {
    vec3 c = mix(vec3(2.138,.751,.115), vec3(1.441,.918,.508), min(1.,u/.18));
    c = mix(c,vec3(1.078,.980,.970),clamp((u-.18)/.32,0.,1.));
    c = mix(c,vec3(.873,.994,1.431),clamp((u-.50)/.29,0.,1.));
    return mix(c,vec3(.727,.987,1.927),clamp((u-.79)/.21,0.,1.));
}

// A warped galactic disc, diffuse halo and compact open clusters. Use the
// reconstructed direction of the *source* so all points in a PSF agree.
vec2 sfPopulation(vec3 s) {
    float z = dot(s,vec3(-.493,.864,.087)) + .13*s.x*s.z + .047*sin(8.*s.x+2.*s.y);
    vec3 v = s * 4.8 + 53. * skySeed;
    uvec3 i = uvec3(ivec3(floor(v)));
    uint key = sfMix(i.x*0xe7862d51u ^ i.y*0x9456a3a5u ^ i.z*0xb5297a4du);
    vec3 jitter = vec3(uvec3(key,key >> 10u,key >> 20u) & 1023u) / 1024. - .5;
    vec3 dv = fract(v) - .5 - .32*jitter;
    float r2 = dot(dv,dv);
    float cluster = (.59*exp2(-97.*r2)+.41*exp2(-25.*r2)) * (1.-smoothstep(.05,.11,r2));
    float disc = .165*exp2(-10.*z*z) + .15*exp2(-115.*z*z);
    return vec2(.161 + disc + .54*cluster, cluster);
}

vec3 sfChart(vec3 d, mat3 frame, float side, float px, float dust, vec3 axis,
             uint seed, float scale, float margin, vec2 fluxRange) {
    vec3 local = frame*d;
    vec2 uv = local.xy * sqrt(2./(1.+side*local.z)) * scale;
    vec2 tile = floor(uv);
    uvec2 cell = uvec2(ivec2(tile));
    uint id = sfMix(seed ^ (cell.x*0x9e3779b9u) ^ (cell.y*0x85ebca6bu)
                          ^ (side > 0. ? 0x6a09e667u : 0xbb67ae85u));
    vec2 pos = mix(vec2(margin),vec2(1.-margin),sfPair(id));
    vec2 delta = (fract(uv) - pos) / scale;
    // Limit work on blank cells before reconstructing spherical positions.
    float radius = fluxRange.x < .1 ? 2.35 : (fluxRange.x < .5 ? 5.4 :
                   (fluxRange.x < 2. ? 9. : 19.));
    // Leave room for companions to separate when the camera zooms in.
    if (fluxRange.x >= .1) radius = max(radius,2.35+.00168/px);
    if (dot(delta,delta) > 2.22*radius*radius*px*px) return vec3(0.);
    vec2 q = (tile + pos) / scale;
    float h = 1.-.5*dot(q,q);
    if (h <= -.04) return vec3(0.);
    vec3 star = vec3(q*sqrt(.5*(1.+h)), side*h) * frame;
    vec3 offset = (d-star)/px;
    float r2 = dot(offset,offset);
    if (r2 > radius*radius) return vec3(0.);
    vec2 census = sfPopulation(star);
    vec2 draw = sfPair(sfMix(id ^ 0x51ed270bu));
    float density = fluxRange.x < .5 ? 1.21 : 1.;
    if (draw.x > min(.99,census.x*density)*smoothstep(-.04,.04,h)) return vec3(0.);

    // Cumulative star counts N(<m) proportional to 10^(0.4 m). Sampling
    // reciprocal flux makes the many dim stars continuous with the rare OBs.
    float flux = 1./mix(1./fluxRange.x,1./fluxRange.y,draw.y);
    vec2 type = sfPair(sfMix(id ^ 0x1b56c4e9u));
    vec3 tint = sfSpectrum(type.x + .96*census.y*(1.-type.x));
    // A small number of hot, high-luminosity members pick out the densest
    // associations. Keep the nearby, already bright population unchanged.
    if (fluxRange.x < .5) flux *= 1.+3.7*census.y*census.y;
    float foreground = .018 + .39*flux/(flux+1.3);
    float t = type.y < foreground ? 1. : dust;
    vec3 extinct = t*vec3(1.+.24*(1.-t), 1., .66+.34*t);

    // Gaussian pixel-integrated footprint approximation plus Moffat wings.
    // A sigma >= .61 pixel keeps subpixel motion steady through downsampling.
    float sigma = .61 + .205*flux/(flux+.76);
    float psf = exp2(-.7213475*r2/(sigma*sigma));
    float wing = 1./(1.+.18*r2);
    psf += (.011 + .033*flux/(flux+1.))*wing*wing;
    if (flux > 10.) {
        // The aperture is fixed to the camera. Only the brightest stars
        // resolve these faint blades beyond the core.
        vec2 p = vec2(dot(offset,axis),dot(offset,cross(d,axis)));
        p = abs(mat2(.985,-.172,.172,.985)*p);
        float blade = min(p.x,p.y);
        psf += .024*smoothstep(10.,22.,flux)*exp2(-3.5*blade*blade-.29*max(p.x,p.y));
    }
    // Preserve colour through the film's highlight rolloff. Most of the
    // chroma lives in the outer skirt where the photosite hasn't saturated.
    float chroma = 1.21 + .53*smoothstep(.5,6.5,r2);
    vec3 light = max(vec3(.06),1.+chroma*(tint-1.))*psf;
    vec2 edge = min(pos,1.-pos);
    float support = .69*min(edge.x,edge.y)/scale;
    if (fluxRange.x >= .1 && type.y > .865) {
        // Resolved pairs have fixed angular separation, even while zooming.
        vec2 b = sfPair(sfMix(id ^ 0x68bc21ebu));
        vec3 tangent = normalize(cross(star,abs(star.y)<.9 ? vec3(0,1,0) : vec3(1,0,0)));
        float a = b.x*6.2831853;
        vec3 binary = cos(a)*tangent + sin(a)*cross(star,tangent);
        vec3 bOff = offset - binary*(min(.00061+.00107*b.y,.68*support)/px);
        light += sfSpectrum(b.y)*(.15+.33*draw.x)*exp2(-1.72*dot(bOff,bOff));
    }
    // Compact support within this cell. The minimum singular value of
    // inverse Lambert in the overlap is sqrt((1-.04)/2) > .69.
    float extent = min(radius,support/px);
    float gate = 1.-smoothstep(.66*extent*extent,extent*extent,r2);
    return light * (flux*gate) * extinct;
}

vec3 sfBin(vec3 d, mat3 frame, float px, float dust, vec3 axis,
           uint seed, float scale, float margin, vec2 fluxRange) {
    // Two Lambert charts extend a few degrees past the equator. The source
    // acceptance probabilities sum to one throughout the overlap.
    float z = (frame*d).z;
    float side = z < 0. ? -1. : 1.;
    vec3 c = sfChart(d,frame,side,px,dust,axis,seed,scale,margin,fluxRange);
    if (abs(z)<.085)
        c += sfChart(d,frame,-side,px,dust,axis,seed,scale,margin,fluxRange);
    return c;
}

// A small association embedded in the blue scattering shell. These young
// stars sit on the near face, so they can be seen through their own reflection
// nebula. The cluster has no connection to the system's primary light source.
vec3 sfMember(vec3 d, vec2 direction, vec3 axis, float px, float flux, vec3 colour) {
    vec3 delta = d - normalize(vec3(direction, -1.));
    vec3 q = delta / px;
    float r2 = dot(q,q);
    float shoulder = 1./(1.+.129*r2);
    float intensity = exp2(-1.08*r2)+.045*shoulder*shoulder;
    if(flux>10.) {
        vec2 xy = vec2(dot(q,axis),dot(q,cross(d,axis)));
        xy = abs(mat2(.985,-.172,.172,.985)*xy);
        float pupil = min(xy.x,xy.y);
        intensity += .013*exp2(-3.5*pupil*pupil-.246*max(xy.x,xy.y));
    }
    float scattering = .016/(1.+310000.*dot(delta,delta));
    return colour*(flux*intensity+sqrt(flux)*scattering);
}
vec3 sfNursery(vec3 d,vec3 axis,float px) {
    const vec2 origin = vec2(-.0095,.330);
    vec3 delta = d-normalize(vec3(origin,-1.));
    float r2 = dot(delta,delta);
    if (r2 > .0064) return vec3(0.);
    vec3 cool = vec3(.59,.99,2.23);
    vec3 light = sfMember(d,origin,axis,px,21.4,cool);
    light += sfMember(d,origin+vec2(-.0062,.0045),axis,px,5.7,cool);
    light += sfMember(d,origin+vec2(.0032,.0012),axis,px,4.9,vec3(.85,.96,1.6));
    light += sfMember(d,origin+vec2(-.0013,-.0074),axis,px,3.1,vec3(1.51,.87,.51));
    light += sfMember(d,origin+vec2(.0119,.0053),axis,px,7.6,cool);
    light += sfMember(d,origin+vec2(.0197,.0094),axis,px,1.9,cool);
    light += sfMember(d,origin+vec2(.0183,-.0136),axis,px,1.2,cool);
    light += sfMember(d,origin+vec2(-.0093,-.0038),axis,px,.92,cool);
    light += sfMember(d,origin+vec2(-.0143,.0151),axis,px,2.74,cool);
    return light*(1.-smoothstep(.0025,.0064,r2));
}

vec3 skyStars(vec3 d, float pixel, float transmission) {
    const mat3 rot = mat3(.36,.48,-.8, -.8,.6,0., .48,.64,.6);
    vec3 dx = dFdx(d);
    vec3 axis = dx*inversesqrt(max(dot(dx,dx),1.e-18));
    float px = max(pixel,1.e-7);
    float dust = clamp(transmission,0.,1.);
    uint seed = sfMix(uint(skySeed*16777216.));
    // Bin populations scale with the interval in reciprocal flux.
    vec3 result = sfBin(d,rot,px,dust,axis,seed,141.,.195,vec2(.033,.13));
    result += sfBin(d,rot*rot,px,dust,axis,seed^0x46a8fe31u,73.,.17,vec2(.13,.57));
    result += sfBin(d,rot*rot*rot,px,dust,axis,seed^0x7b95e891u,34.,.16,vec2(.57,2.5));
    result += sfBin(d,mat3(1.),px,dust,axis,seed^0x0ea193fbu,18.,.19,vec2(2.5,42.));
    return result + sfNursery(d,axis,px);
}
`;
