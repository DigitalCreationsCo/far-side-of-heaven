// Partly evaporated structures on the observer's side of the H II region.
// Kept in angular coordinates and evaluated at sensor resolution, beyond the
// resolution of the integrated volume. These clouds also occult distant stars.
export const foregroundGLSL = /* glsl */`
vec4 lfGrain(vec3 v, float fp) {
    return textureLod(skyNoise,(v+.5)/128.,max(0.,log2(max(fp,1.e-5))))*2.-1.;
}
vec4 lfTurbulence(vec3 p, float fp) {
    const mat3 spin = mat3(.36,.48,-.8, -.8,.6,0., .48,.64,.6);
    vec4 a = lfGrain(p,fp);
    p = spin*p*2.09+.48*a.gbr;
    vec4 b = lfGrain(p,fp*2.09);
    p = spin*p*2.13+.39*b.rgb;
    vec4 c = lfGrain(p,fp*4.46);
    p = spin*p*2.06+.28*c.abr;
    vec4 e = lfGrain(p,fp*9.17);
    return a+.69*b+.48*c+.31*e+.22*lfGrain(spin*p*2.13,fp*19.54);
}

// Tapering photoevaporation shadow downstream of a dense, rounded knot.
float lfTrunk(vec2 p, vec2 knot, vec2 base, float radius, float foot) {
    vec2 axis = base-knot;
    float t = clamp(dot(p-knot,axis)/dot(axis,axis),0.,1.);
    float head = .36*radius*exp2(-92.*t*t);
    return length(p-knot-axis*t) - mix(radius,foot,t*t) - head;
}
float lfErosion(vec2 p) {
    float dust = lfTrunk(p,vec2(.124,.092),vec2(.395,-.279),.029,.104);
    dust = min(dust,lfTrunk(p,vec2(.157,.097),vec2(.227,-.019),.011,.029));
    dust = min(dust,lfTrunk(p,vec2(.083,.025),vec2(.330,-.304),.021,.072));
    dust = min(dust,lfTrunk(p,vec2(.106,-.091),vec2(.313,-.301),.0095,.056));
    dust = min(dust,lfTrunk(p,vec2(.192,.056),vec2(.348,-.177),.014,.056));
    dust = min(dust,lfTrunk(p,vec2(.261,.078),vec2(.444,-.216),.020,.091));
    dust = min(dust,lfTrunk(p,vec2(.279,.105),vec2(.302,.011),.0075,.042));
    dust = min(dust,lfTrunk(p,vec2(.358,.003),vec2(.541,-.188),.029,.075));
    dust = min(dust,lfTrunk(p,vec2(.304,-.254),vec2(.792,-.491),.078,.180));
    return dust;
}

float lfGlobule(vec2 p, vec2 centre, float r, vec2 wind) {
    vec2 q = (p-centre)/r;
    float h = dot(q,wind);
    float core = length(q-.18*wind) - 1.;
    // Diffuse tail with a short, compact ionisation cap.
    float tail = length(q-wind*clamp(h,0.,2.4))-.56+.206*h;
    return r*min(core,tail);
}

void lfPillars(inout vec4 layer, vec3 ray, float px, float scale) {
    if(ray.z > -.57) return;
    vec2 uv = ray.xy / -ray.z * scale;
    if(uv.x < -.25 || uv.y > .33 || uv.y < -.94 || uv.x > 1.13) return;
    float fp = px*scale;
    vec3 offset = vec3(27.58,60.15,skySeed*77.);
    vec2 wind = normalize(uv-vec2(-.155,.435));
    vec2 q = uv;
    vec4 a = lfTurbulence(vec3(q*vec2(18.,14.),0.)+offset,fp*18.);
    q += .024*a.xy;
    vec4 b = lfTurbulence(vec3(q*59.,1.)+offset.yzx,fp*59.);
    q += .0067*b.xz;
    vec4 fine = lfTurbulence(vec3(uv*252.,3.)+offset.zxy+b.yzw*.49,fp*252.);
    q += .0019*fine.zx;
    float body = lfErosion(q);
    float lateral = lfErosion(q-.012*wind)-body;
    float rimLight = smoothstep(-.004,.011,lateral);

    vec2 g = uv+.0035*b.yw+.0011*fine.zy;
    float glob = lfGlobule(g,vec2(.072,.151),.011,wind);
    glob = min(glob,lfGlobule(g,vec2(.054,.131),.0049,wind));
    glob = min(glob,lfGlobule(g,vec2(.223,.129),.0077,wind));
    glob = min(glob,lfGlobule(g,vec2(.232,.145),.0039,wind));
    glob = min(glob,lfGlobule(g,vec2(.021,.042),.0058,wind));
    glob = min(glob,lfGlobule(g,vec2(.128,.196),.0036,wind));
    glob = min(glob,lfGlobule(g,vec2(.325,.197),.017,wind));
    glob = min(glob,lfGlobule(g,vec2(-.039,-.065),.0095,wind));
    float isGlob = 1.-smoothstep(-.010,.010,glob-body);
    float sd = min(body,glob);
    if(sd > .11) return;

    // Wisps flowing away from the UV source. Coarse turbulence determines
    // whether a column is optically thin, while dense cores stay cold.
    float incidence = mix(rimLight,.69,isGlob);
    float pr = mix(1.,.46,isGlob);
    float cap = mix(.67,1.,incidence);
    float inside = (1.-isGlob)*(1.-smoothstep(-.042,-.011,sd));
    float split = a.z + .74*b.y + (.61-.32*inside)*fine.w;
    float spine = exp2(-93.*abs(sd+.016*pr)/pr);
    float depth = (1.-smoothstep(-.031*pr,.014*pr,sd))
                * exp2(clamp(1.42 + .9*split + .86*spine,-2.1,3.8));
    depth += exp2(-93.*abs(sd)/pr)*(.25+.34*abs(fine.x));
    // Differential extinction and the thin line-emitting skin of the front.
    vec3 T = exp2(-vec3(.98,1.31,1.61)*depth);
    float haze = exp2(-66.*abs(sd-.008*pr)/pr);
    float glow = exp2(-252.*abs(sd-.005*pr)/pr);
    float edge = exp2(-863.*abs(sd-.003*pr+.001*fine.z)/pr);
    float fleck = exp2(clamp(.76*b.w+.72*fine.y+.45*a.w,-2.2,1.9));
    vec3 warm = mix(vec3(.39,.096,.049),vec3(.98,.56,.219),
                    smoothstep(-.81,.96,fine.y+b.x+.63*a.w));
    vec3 ion = mix(vec3(1.,.31,.164),vec3(.78,.95,1.0),
                   smoothstep(-.63,1.63,a.w+.38*b.z+.65*fine.x));
    vec3 core = vec3(.003,.0042,.0107)+.008*vec3(.47,.68,1.)*fleck;
    core += warm*exp2(clamp(.88*fine.r+.84*a.y,-1.96,1.82)) *
            (.010+.043*spine+.025*max(0.,split));
    // Cold opaque interiors have less contrast than the evaporating skin.
    vec3 cold = vec3(.006,.007,.014)+vec3(.014,.008,.004)*exp2(.73*a.y+.39*b.z);
    core = mix(core,cold,.62*inside);
    float light = cap*fleck*(.16+.84*incidence)*(.60+.40*smoothstep(-.26,.16,uv.y));
    vec3 emission = light*(warm*(.18*haze+.32*glow)+ion*(.11*glow+.51*edge));
    vec3 scatter = .024*haze*fleck*vec3(.39,.73,1.);
    float fade = smoothstep(.58,.73,-ray.z)
               * smoothstep(-.21,-.12,uv.x)*(1.-smoothstep(.249,.316,uv.y));
    layer.rgb = mix(layer.rgb,layer.rgb*T+core*(1.-T)+emission+scatter,fade);
    layer.a *= mix(1.,T.g,fade);
}

// Resolve faint fine structure between the wider volume samples.
vec4 lfFront(vec4 layer, vec3 d,float pixel) {
    vec4 grains = lfTurbulence(d*177.+vec3(skySeed*73.,47.,0.),pixel*177.);
    float thread = exp2(-6.*abs(grains.y-.4*grains.x));
    float scatter = exp2(clamp(.168*grains.x+.078*grains.w,-.56,.54));
    layer.rgb *= scatter*(.975+.116*thread);
    lfPillars(layer,d,pixel,1.);
    return layer;
}
`;