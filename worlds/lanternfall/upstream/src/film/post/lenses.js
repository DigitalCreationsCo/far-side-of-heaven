// Three's normal WebGL2 shader prefix provides the sRGB transfer function and ACES.
// No tone mapping or display transfer until the last pass.
export const screen = /* glsl */`
varying vec2 filmUV;
void main(){
    filmUV = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
}`;

export const accumulate = /* glsl */`
varying vec2 filmUV;
uniform sampler2D radiance, zBuffer;
uniform vec2 texel;
uniform float focus, cocInf, limitPx, nearClip, farClip, logFar, phase, threshold, sampleWeight;

float defocus(vec2 uv) {
    float d = texture(zBuffer, uv).r;
    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        float z = exp2(d * logFar) - 1.;
    #else
        float z = nearClip * farClip / mix(farClip, nearClip, d);
    #endif
    return cocInf * (1. - focus / max(z, nearClip));
}

// A weighted shutter sum of positive excess in A keeps subpixel flashes and
// thin moving lines eligible for halation even when the average falls below white.
vec4 plate(vec2 uv) {
    vec3 c = clamp(texture(radiance, uv).rgb, vec3(0.), vec3(2048.));
    float p = max(c.r, max(c.g, c.b));
    float e = max(0., p - threshold);
    return vec4(c, e * smoothstep(0., .62, e));
}

vec4 expose() {
    vec4 centre = plate(filmUV);
    float coc = defocus(filmUV);
    float radius = min(limitPx, abs(coc));
    if (radius <= .49) return centre;
    // A disk of equal-area samples, rotated between shutter bins. The jitter is
    // fixed on the sensor so that static out-of-focus areas don't swim over time.
    float xi = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    float theta = 6.2831853 * fract(phase + xi);
    vec2 axis = vec2(cos(theta), sin(theta));
    const mat2 golden = mat2(-.7373689, .6754903, -.6754903, -.7373689);
    int count = radius < 1.65 ? 6 : (radius < 3.8 ? 14 : APERTURE_TAPS);
    float mass = 1. - .78 * smoothstep(1.8, 5., radius);
    vec4 sum = centre * mass;
    for(int i = 0; i < APERTURE_TAPS; ++i) {
        if (i >= count) break;
        float reach = radius * sqrt((float(i) + .5) / float(count));
        // Lock the colour and depth taps to the same sample. Interpolating
        // radiance across an occluder gives false hot slivers at silhouettes.
        vec2 uv = (floor(gl_FragCoord.xy + axis * reach) + .5) * texel;
        // A nearer sample can cover this pixel only if its own blur disk
        // reaches it. Keep in-focus hard silhouettes against the nebula.
        float occluder = defocus(uv);
        float w = 1.;
        if (occluder < coc) {
            w = smoothstep(reach - .55, reach + .45, abs(occluder));
            w *= smoothstep(.0, .19, abs(occluder) / radius);
        }
        sum += w * plate(uv);
        mass += w;
        axis = golden * axis;
    }
    return mix(centre, sum / mass, smoothstep(.49, 1.35, radius));
}

void main(){
    gl_FragColor = expose() * sampleWeight;
}`;

export const lensing = (glsl) => /* glsl */`
varying vec2 filmUV;
uniform sampler2D image;
uniform vec2 origin;
uniform float aspect, progress;
${glsl}
void main() {
    // The sky team integrates its ray map over a curved shutter path. The
    // regular plate underneath has already integrated the moving geometry.
    gl_FragColor = skyFoldExposure(image, filmUV, origin, aspect, progress);
}`;

export const isolate = /* glsl */`
varying vec2 filmUV;
uniform sampler2D image;
uniform vec2 texel;
vec3 emitter(vec2 d) {
    vec4 tap = texture(image, filmUV + texel * d);
    float peak = max(max(tap.r, tap.g), tap.b);
    // A soft shoulder on very hot pixels avoids a white wash around the star.
    return tap.rgb * (tap.a / (max(.0001, peak) * (1. + tap.a / 32.)));
}
void main() {
    vec3 sum = emitter(vec2(-.5,-.5)) + emitter(vec2(.5,-.5))
             + emitter(vec2(-.5, .5)) + emitter(vec2(.5, .5));
    gl_FragColor = vec4(sum * .25, 0.);
}`;

export const scatter = /* glsl */`
varying vec2 filmUV;
uniform sampler2D image;
uniform vec2 stride;
uniform float weight;
void main(){
    vec2 d = stride;
    vec3 s = texture(image, filmUV).rgb * 4.;
    s += 2. * (texture(image, filmUV + vec2(d.x,0.)).rgb + texture(image, filmUV - vec2(d.x,0.)).rgb
             + texture(image, filmUV + vec2(0.,d.y)).rgb + texture(image, filmUV - vec2(0.,d.y)).rgb);
    s += texture(image, filmUV + d).rgb + texture(image, filmUV - d).rgb
       + texture(image, filmUV + vec2(d.x,-d.y)).rgb + texture(image, filmUV - vec2(d.x,-d.y)).rgb;
    gl_FragColor = vec4(s * (weight * .0625), 0.);
}`;

// Evaluate visibility only three times (one fullscreen triangle). The central
// dot and four shoulders of the projected source all test the *unbloomed* plate.
export const gate = /* glsl */`
varying vec2 filmUV;
varying float visibility;
uniform sampler2D image;
uniform vec3 source;
uniform vec2 sampleRadius;
float visibleAt(vec2 uv) {
    return smoothstep(.18, 2.6, textureLod(image, uv, 0.).a);
}
void main() {
    filmUV = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
    visibility = 0.;
    if (source.z > 0.) {
        vec2 o = source.xy * .5 + .5;
        float v = visibleAt(o) * 2.;
        v += visibleAt(o + sampleRadius) + visibleAt(o - sampleRadius);
        v += visibleAt(o + vec2(sampleRadius.x,-sampleRadius.y));
        v += visibleAt(o - vec2(sampleRadius.x,-sampleRadius.y));
        float edge = max(abs(source.x), abs(source.y));
        visibility = source.z * (v / 6.) * (1. - smoothstep(.94,1.0,edge));
    }
}`;

export const print = /* glsl */`
varying vec2 filmUV;
varying float visibility;
uniform sampler2D image, diffusion;
uniform vec3 source;
uniform float aspect, fringe, scatterGain, grain, vignette;
uniform int frameIndex;

float ghost(vec2 delta, float r) {
    float q = length(delta) / r;
    float rim = 1. - smoothstep(.01, .17, abs(q - .88));
    return .38 * (1. - smoothstep(.48, 1., q)) + .62 * rim;
}
vec3 reflections(vec2 sensor) {
    vec2 light = source.xy * vec2(aspect,1.) * .5;
    vec2 d = abs(sensor - light);
    float line = exp(-d.x * 8. - d.y * 460.);
    float glow = 1. / (1. + 470. * dot(d,d));
    vec3 f = vec3(.078,.111,.138) * line + vec3(.085,.056,.028) * glow;
    f += vec3(.006,.016,.014) * ghost(sensor + .42 * light, .038);
    f += vec3(.012,.007,.003) * ghost(sensor + .73 * light, .019);
    f += vec3(.005,.003,.008) * ghost(sensor + 1.27 * light, .094);
    return visibility * f;
}

// Integer hash, deterministic across seeks. Triangular grain is almost
// monochromatic and strongest in midtones. Applied after display transfer.
float noiseValue(uint x) {
    x ^= x >> 16u;
    x *= 0x7feb352du;
    x ^= x >> 15u;
    x *= 0x846ca68bu;
    x ^= x >> 16u;
    return float(x >> 8u) / 16777216.;
}
void main(){
    vec2 sensor = (filmUV - .5) * vec2(aspect,1.);
    float r2 = dot(sensor,sensor) * (4. / (1. + aspect*aspect));
    vec2 shift = (filmUV - .5) * (fringe * r2);
    vec3 c = vec3(texture(image, filmUV + shift).r,
                  texture(image, filmUV).g,
                  texture(image, filmUV - shift).b);
    c += texture(diffusion,filmUV).rgb * scatterGain;
    if (visibility > .0001) c += reflections(sensor);
    // Lens falloff and a low, slightly cool toe, without crushing the voids.
    c *= 1. - vignette * r2 * (.60 + .40 * r2);
    c += vec3(.00135,.00165,.00215);
    gl_FragColor = vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    uint salt = uint(gl_FragCoord.x) + 65536u * uint(gl_FragCoord.y) + uint(frameIndex) * 0x9e3779b9u;
    float n = noiseValue(salt) - noiseValue(salt ^ 0x8da6b343u);
    float brightness = dot(gl_FragColor.rgb, vec3(.2126,.7152,.0722));
    gl_FragColor.rgb += n * grain * (.0028 + .034 * brightness * (1. - brightness));
}`;
