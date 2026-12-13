// UV origin is the bottom left. Angles are measured on a screen-height focal plane.
// Film passes a combined, scene-linear exposure. The far pass may use just the ray
// map and spectral response when it is rendered on its own.
export const foldGLSL = /* glsl */`
float sfAmount(float p) {
    float s = max(0., 4. * p * (1. - p));
    return s*s*s;
}

struct SFRay {
    vec2 source;
    float envelope;
    float phase;
    float offset;
    float leading;
    float across;
    float core;
};

// The inverted image can reach outside the film gate. Compress the last few
// degrees continuously, so a single border texel never becomes a radial streak.
vec2 sfGate(vec2 sampleUV, float strength) {
    float width = .048 * strength;
    vec2 edge = max(abs(sampleUV - .5) - (.5 - width), 0.);
    return sampleUV - sign(sampleUV - .5) * edge * (edge / (edge + width + 1e-8));
}

SFRay sfInverse(vec2 uv, vec2 centre, float aspect, float p) {
    float s = max(0., 4. * p * (1. - p));
    float a = sfAmount(p);
    vec2 scale = vec2(aspect, 1.);
    vec2 q = (uv - centre) * scale;
    float r2 = dot(q,q);
    float r = sqrt(r2);
    vec2 n = q * inversesqrt(r2 + .000025*a*a + 1e-10);
    vec2 flight = vec2(.38461538, .92307692);
    float f = dot(n,flight);
    float h = dot(n,vec2(flight.y, -flight.x));

    // A finite core gives an inverted inner image without a singular black hole.
    // beta = theta - M theta/(theta^2 + c^2), M = R_E^2 + c^2.
    // Add a small tidal quadrupole and shear. At the critical curve these
    // resolve different points of the source into long, unequal counter-images.
    float radius = .259 * a * (1. + .052*(h*h - f*f) - .024*f);
    float einstein2 = radius * radius;
    float core2 = .265 * einstein2;
    float inv = 1. / (r2 + core2 + 1e-10);
    float deflection = (einstein2 + core2) * inv;
    float shear = (.064*f + .016)*h + .045*(2.*p - 1.);
    vec2 drift = (q + vec2(-q.y,q.x)*shear) * deflection;
    return SFRay(uv - drift / scale, a, s, r - radius, f, h, core2 * inv);
}

vec2 skyFoldUV(vec2 uv, vec2 centre, float aspect, float p) {
    if (p <= 0. || p >= 1.) return uv;
    SFRay ray = sfInverse(uv, centre, aspect, p);
    return sfGate(ray.source, ray.envelope);
}

float sfWing(float distanceToArc, float width) {
    float x = distanceToArc / width;
    return 1. / (1. + x*x);
}

vec3 sfSpectrum(vec3 rgb, SFRay ray, float p) {
    float a = ray.envelope;
    float f = ray.leading;
    float h = ray.across;
    float d = ray.offset;
    float closePass = 1. - smoothstep(.012,.078,abs(p - .5));
    // The slowly moving outer field remains visible through conjunction.
    // Confine veil and chromatic scattering to the major images.
    closePass *= 1. - .91*smoothstep(.014,.117,d);

    // Broadband Doppler approximation. Move the *spectrum* of a ray without
    // separating the positions of red, green and blue high-contrast edges.
    float velocity = a * f * (.29 + .71*sfWing(d, .19));
    vec3 colour = rgb * exp2(velocity * vec3(-1.04,.11,1.47));
    vec3 light = mix(vec3(1.12,.43,.21), vec3(.28,.68,1.21), .5 + .5*f);

    // Only for the few frames in which the worlds change places, the wide
    // scattered wings dominate. Leave a low-contrast view of the source inside.
    float energy = dot(rgb, vec3(.2126,.7152,.0722));
    vec3 scatter = mix(vec3(.67,.76,.94),light,.46);
    colour = mix(colour, .39*colour/(1. + 1.1*energy)
        + scatter*(.018 + .077*sfWing(d,.072)), closePass);

    // The critical image has a thin sharp edge and a wider one-sided shoulder.
    // Its gain follows the brightness of the deflected source, including stars.
    float tilt = .986*f + .167*h;
    float knot = max(0.,tilt);
    knot *= knot;
    float opposite = max(0., -.65*f - .76*h);
    opposite *= opposite;
    float weight = .014 + .24*tilt*tilt + 1.31*knot*knot*knot
                 + .36*opposite*opposite*opposite*opposite;
    float response = energy/(.12 + energy);
    float width = .00068 + .00138*a*(1. + .32*h);
    float caustic = sfWing(d,width);
    float shoulder = sfWing(d + width*(1.8 - f), width*(2.6 - f));
    float halo = sfWing(d,.001 + .025*a);
    float arc = weight * (caustic + .26*shoulder + .073*halo);
    float gain = mix(.33 + 3.53*response, .51 + 2.94*response, closePass);
    vec3 incident = rgb/(.16 + energy);
    return colour + a*a*arc*gain*mix(light, incident, .20+.18*response);
}

vec3 skyFoldColour(vec3 rgb, vec2 uv, vec2 centre, float aspect, float p) {
    if (p <= 0. || p >= 1.) return rgb;
    return sfSpectrum(rgb, sfInverse(uv,centre,aspect,p), p);
}

// Both render paths sample the same trajectory in the image plane.
mat2 sfShutter(SFRay ray, vec2 uv, float aspect, float p) {
    float a = ray.envelope;
    // Integrate ray motion over the shutter. The first term differentiates
    // the softened deflection with respect to p for a 1/120 s exposure. A
    // tangential component dominates as the radial velocity changes sign.
    float rate = .11 * (1. - 2.*p) * (1. - ray.core) / max(.001,ray.phase);
    float ridge = 1. - smoothstep(.036,.126,abs(ray.offset)/max(a,.001));
    float turn = a * (.0018 + .041*ridge * (1. - smoothstep(.0,.127,abs(p - .5))));
    rate *= .28 + .72*ridge;
    vec2 scale = vec2(aspect,1.);
    vec2 deflect = (ray.source - uv) * scale;
    vec2 tangent = vec2(-deflect.y,deflect.x);
    vec2 velocity = (deflect*rate + tangent*turn) / scale;
    vec2 curvature = deflect * (.5*turn*turn) / scale;

    return mat2(velocity,curvature);
}

// Alpha in Film's shutter buffer is integrated emissive energy. Both channels
// must take exactly the same path, even for a thin moving engine or star.
vec4 skyFoldExposure(sampler2D frame, vec2 uv, vec2 centre, float aspect, float p) {
    SFRay ray = sfInverse(uv,centre,aspect,p);
    float a = ray.envelope;
    vec2 src = sfGate(ray.source,a);
    vec4 sharp = textureLod(frame,src,0.);
    vec4 exposure = sharp;

    mat2 motion = sfShutter(ray,uv,aspect,p);
    vec2 velocity = motion[0], curvature = motion[1];
    // One sample per texel of shutter travel, capped on very long arcs.
    // Fixed sensor jitter suppresses coherent replicas above the cap.
    float reach = length(velocity * vec2(textureSize(frame,0)));
    if (reach > .5) {
        int taps = int(min(72.,ceil(2.*reach)));
        float xi = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float phase = .5 + (xi - .5)*smoothstep(30.,56.,reach);
        vec4 sum = vec4(0.);
        float norm = 0.;
        for (int i = 0; i < 72; ++i) {
            if (i >= taps) break;
            float t = (float(i) + phase) * (2. / float(taps)) - 1.;
            float w = 1. - .86*t*t;
            vec2 pos = ray.source + t * (velocity - t*curvature);
            sum += w * textureLod(frame,sfGate(pos,a),0.);
            norm += w;
        }
        exposure = mix(sharp, sum/max(.001,norm), .83*smoothstep(.0,.46,a));
    }
    vec3 rgb = sfSpectrum(exposure.rgb,ray,p);
    return vec4(rgb,exposure.a);
}

vec3 skyFoldFrame(sampler2D frame, vec2 uv, vec2 centre, float aspect, float p) {
    return skyFoldExposure(frame,uv,centre,aspect,p).rgb;
}
`;