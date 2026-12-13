export const vertex = /* glsl */ `
uniform mat4 invProj;
varying vec3 vRay;
varying vec3 vCameraRay;

void main() {
    vec4 v = invProj * vec4(position.xy, 0.0, 1.0);
    vCameraRay = v.xyz / v.w;
    vRay = vCameraRay * mat3(viewMatrix);
    gl_Position = vec4(position.xy, 0.999999, 1.0);
}
`;

export const cloudDensityShader = /* glsl */ `
// March in km relative to mean sea level. The extra coordinate shift is
// physical advection (16 m/s, with a little shear at the anvil).
vec3 advect(vec3 p) {
    float h = max(p.y - 5.0, 0.0);
    return p - vec3(.016 * time + .015 * h * h, .004 * time, -.009 * time);
}

// Shallow broken trade cumulus, under a sheared squall and separate
// deep convective cells. The upper outflow spreads into anvil shelves.
float waterMass(vec3 p, float lod, bool shadow) {
    float h = p.y;
    if (h < .58 || h > 12.65) return 0.;
    vec3 q = advect(p);
    vec4 low = textureLod(water, q * vec3(.102, .138, .102) + vec3(.56,.25,.66), lod) - .5;
    vec4 broad = textureLod(water, q * vec3(.034,.018,.034) + vec3(.118,.694,.289), lod) - .5;
    float base = .79 + .30 * broad.b + .11 * low.b;
    float bottom = smoothstep(base - .18, base + .26, h);
    float shelf = smoothstep(7.6, 10.2, h);
    float fair = .88 * low.r + .21 * low.g + .42 * broad.b - .071;
    fair -= .40 * smoothstep(1.28, 2.95, h);
    fair -= .44 * (1. - bottom);
    fair = min(fair, (3.45 - h) * .55);

    float d = length((q.xz - vec2(-.6, 1.25)) * vec2(.64,1.));
    float core = 1. - smoothstep(.54, 2.76 + shelf * 1.6, d);
    float anvil = shelf * (1. - smoothstep(10.55, 12.5, h));
    float tower = .97 * broad.r + .32 * low.r + .155 * low.g;
    tower += mix(-.261, -.136, storm) + core * (.09 + .128 * storm)
           + .11 * anvil - .10 * smoothstep(2.8, 7.8, h);
    tower -= .38 * smoothstep(10.4, 12.55, h);
    tower -= .4 * (1. - bottom);
    // Convective downdraft. A ragged, wind-sheared tongue of dry air
    // entrained between cells keeps the interior readable in the dive.
    vec2 axis = vec2(.12*sin(2.52*h), .063*h-.11+.092*sin(1.2*h));
    float shear = length((q.xz-axis)*vec2(1.,.70)) + .32*low.b + .49*broad.g;
    float downdraft = (1.-smoothstep(.11,1.09,shear)) * storm;
    float m = max(fair,tower) - downdraft*(.355 + .22*low.a);
    // Upwind ice at the top of the cell unravels into swept filaments
    // above the broken deck. Density is in world space so the camera can
    // skim along the face of the rising cloud then cross the cirrus.
    float ice=0.;
    if(h>6.8){
        vec2 delta=q.xz-vec2(-3.85,-4.37);
        float flank=length(delta*vec2(.58,.39));
        float capTop=11.35+1.5*broad.b+.86*low.r;
        float cumulus=smoothstep(7.1,9.2,h)*(1.-smoothstep(capTop-.7,capTop+.49,h));
        float cell=(1.-smoothstep(.61,1.48,flank))*cumulus;
        float dry=1.-smoothstep(.39,.98,length(q.xz-vec2(0.,-4.2)));
        m=max(m,(.123+.21*low.g+.24*low.r)*cell-.14*dry-.24*(1.-cell));
        if(h>9.7) {
            vec3 tail=vec3(.20*q.x-.085*q.z,.19*h,.031*q.z);
            tail.x+=.053*broad.b+.044*low.b+.006*sin(.88*q.z);
            vec4 veil=textureLod(water,tail+.035*low.brg,lod)-.5;
            float iceBase=h-.37*low.b-.19*veil.r;
            float sheet=smoothstep(9.78,11.37,iceBase)*(1.-smoothstep(11.57,12.55,iceBase));
            vec4 tendril=textureLod(water,tail*vec3(4.13,1.57,2.9)+veil.rga*.064,lod)-.5;
            ice=sheet*.0123*smoothstep(.015,.421,veil.r+.14*veil.g+low.r*.54+.17*broad.g+.51*tendril.r);
        }
    } else if(h<2.75){
        // The ascent threads a pocket between the low decks.
        float hole=1.-smoothstep(.13,.96,length((q.xz-vec2(-.18,-2.03))*vec2(1.15,1.))+low.g*.52);
        m-=.345*hole;
    }
    if (m < -.10) return ice;
    float detail = 0.;
    if (!shadow) {
        vec4 billow = textureLod(water, q.zxy * .392 + .04 * low.brg, lod) - .5;
        detail = .29 * billow.r + .135 * billow.g + .065 * billow.a;
        #ifdef FINE
            vec4 tuft = textureLod(water, q.yzx * 1.68 + .07 * billow.bgr, lod) - .5;
            detail += .123 * tuft.r + .051 * tuft.a;
        #endif
    }
    return ice + bottom * (1. - smoothstep(12.10, 12.65, h)) *
           smoothstep(-.032, .26, m + detail);
}

`;

export const fragment = /* glsl */ `
uniform highp sampler3D water;
uniform vec3 origin, sun, strike;
uniform vec2 projectionZW;
uniform float storm, flash, time, opacity;
varying vec3 vRay;
varying vec3 vCameraRay;
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    uniform float logDepthBufFC;
#endif

${cloudDensityShader}

// Cone integration with increasing mip footprint and spacing. A shorter
// scale height for successive scattering orders models light penetrating
// deep into the cloud from adjacent sunlit lobes.
float sunlight(vec3 p, float density) {
    float tau = .036 * density;
    tau += .105 * waterMass(p + sun * .070, 0., true);
    tau += .272 * waterMass(p + sun * .240, .68, true);
    tau += .605 * waterMass(p + sun * .685, 1.27, true);
    tau += 1.120 * waterMass(p + sun * 1.55, 1.79, true);
    #ifdef FINE
        tau += 1.930 * waterMass(p + sun * 3.18, 2.14, true);
    #endif
    return tau * 8.6;
}

float hg(float mu, float g) {
    float r = 1. + g*g - 2.*g*mu;
    return (1. - g*g) * inversesqrt(r*r*r);
}

float dither(vec2 p) {
    return fract(52.982 * fract(dot(p, vec2(.06711056,.00583715))));
}

void main() {
    vec3 rd = normalize(vRay);
    float mu = clamp(dot(rd, sun), -1., 1.);
    float vy = abs(rd.y) < 1.e-5 ? 1.e-5 : rd.y;
    float bottom = (.58 - origin.y) / vy;
    float top = (12.65 - origin.y) / vy;
    float start = max(.054, min(bottom, top));
    float reach = 44.0 + max(origin.y - 9., 0.) * 1.8;
    float stop = min(reach, max(bottom, top));
    float jitter = dither(gl_FragCoord.xy + vec2(3.111,2.417)*floor(time*180.));
    vec3 solar = vec3(1.0, .867, .686) * smoothstep(-.12, .18, sun.y);
    float forwardScatter = min(hg(mu, .78), 27.);
    float direct = (.87 * hg(mu, -.16) + .28 * hg(mu, .49) + .16 * forwardScatter);
    vec3 horizon = mix(vec3(.36, .565, .84), vec3(.094, .16, .28), storm);
    vec3 scatter = vec3(0.);
    float tr = 1.;
    float front = 1.e4;

    // Resolve shafts by projecting the water field along the star at
    // successive points beneath the deck, including through horizon gaps.
    float beamEnd = min(5.8, (1.22 - origin.y) / max(.001, vy));
    if (vy < -.001) beamEnd = min(beamEnd, -origin.y / vy);
    if (beamEnd > 0. && sun.y > .02 && mu > .15) {
        float lit = 0.;
        for (int i = 0; i < SHAFT_STEPS; i++) {
            float t = (float(i) + jitter) * (beamEnd / float(SHAFT_STEPS));
            vec3 p = origin + rd * t;
            vec3 hit = p + sun * ((1.49 - p.y) / sun.y);
            lit += exp(-7.3 * waterMass(hit, .2, true));
        }
        lit /= float(SHAFT_STEPS);
        float optical = beamEnd * .029 * smoothstep(.15, .84, mu) * lit;
        scatter += solar * optical * (.63 + .22 * forwardScatter);
        tr = exp(-optical * .65);
    }
    // A horizontal view through rain below cloud base has kilometres
    // of wet air even when the ray misses every cloud and the ocean.
    float rainBank = (1.-smoothstep(.68,1.20,origin.y))*smoothstep(.28,.54,storm);
    rainBank *= 1.-smoothstep(.015,.175,abs(rd.y-.010));
    if (stop <= start && tr >= .999 && rainBank < .001) discard;

    // Quadratic spacing favours the first kilometre. Integrate analytic
    // Beer-Lambert transmittance over the length represented by each tap.
    float span = max(0., stop - start);
    float last = start;
    for (int i = 0; i < STEPS; i++) {
        if (span <= .0 || tr < .008) break;
        float x = (float(i) + 1.) / float(STEPS);
        float end = start + span * x * (.179 + .821 * x);
        float ds = end - last;
        float dist = last + ds * fract(jitter+.618034*float(i));
        last = end;
        vec3 p = origin + dist * rd;
        // Slight local curvature extends distant tops below the horizon.
        float lateral2 = dist * dist * (1. - rd.y * rd.y);
        p.y += lateral2 / 12400.;
        float rho = waterMass(p, clamp(.032 * dist - .08, 0., 1.85), false);
        if (rho < .002) continue;
        float aerial = 1. - smoothstep(.63 * reach, reach, dist);
        float optical = rho * 10.5 * aerial * ds * mix(1.,smoothstep(.065,.42,dist),storm);
        float weight = tr * (1. - exp(-optical));
        if (weight < .00001) continue;
        if (weight > .002 && front > 1000.) front = dist;

        float tau = sunlight(p, rho);
        float up = smoothstep(.6, 3.1, p.y);
        float cap = smoothstep(5.7, 11.8, p.y);
        float silver = 1. + .66 * (1. - rho) * (.57 + .43 * mu);
        vec3 sunlit = .81 * solar * (direct * exp(-tau) * silver
            + .54 * exp(-.32 * tau) + .225 * exp(-.078 * tau));
        vec3 diffuse = mix(vec3(.115,.181,.244), vec3(.276,.409,.612), up);
        diffuse *= (1. - .71 * storm) * (1. - .37 * rho);
        diffuse += vec3(.048,.049,.067) * cap;
        float inside = storm * (1.-smoothstep(8.5,13.6,origin.y));
        vec3 light = diffuse + sunlit*(1.-.84*inside);
        light *= vec3(1.-.50*inside,1.-.27*inside,1.);
        if (flash > .0) {
            vec3 toArc = (p - strike) * vec3(1.,.59,1.);
            float r2 = dot(toArc, toArc);
            float pulse = flash * (.28 / (.064 + 4.3 * r2) + .021 * exp(-.27 * r2));
            light += vec3(.565, .684, 1.51) * pulse * (1. - .32 * rho);
        }
        // Above the layer there is little air along the ray until its end.
        float column = dist * exp(-.128 * min(p.y, origin.y)) /
                       (1. + .14 * abs(origin.y - p.y));
        float haze = 1. - exp(-column * (.038 + .021 * storm));
        vec3 air = (horizon + .032 * solar * forwardScatter) * (1.-.43*inside);
        scatter += mix(light, air, haze) * weight;
        tr -= weight;
    }
    if (rainBank > .001) {
        float gust = textureLod(water,(origin + rd*3.5)*.29 + vec3(time*.025,0.,0.),1.).x;
        float obscured = rainBank*(.88+.11*gust);
        vec3 mist = mix(vec3(.40,.55,.72),vec3(.145,.232,.34),storm);
        mist *= .87+.29*gust+.33*flash;
        scatter = mix(scatter,mist,obscured);
        tr *= 1.-obscured;
        front = min(front,3.4);
    }
    float alpha = 1. - tr;
    if (alpha < .0006) discard;
    float z = max(.24, front) * 1000. * abs(normalize(vCameraRay).z);
    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        gl_FragDepth = min(.999999, .5 * log2(1. + z) * logDepthBufFC);
    #else
        gl_FragDepth = min(.999999, .5 * (1. - projectionZW.x + projectionZW.y / z));
    #endif
    gl_FragColor = vec4(scatter / alpha, alpha * opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

