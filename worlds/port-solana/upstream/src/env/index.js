import * as T from 'three';
import { wetVerticalGLSL, waterGLSL } from './wet.js';
import { createRain } from './rain.js';
import { createLightning } from './lightning.js';
import { createSky } from './sky.js';
import { createCamera } from './camera.js';
import { frontState, createGusts, curtainX } from './front.js';

const { sin, cos, PI, max, min, exp, floor } = Math;
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
const mix = T.MathUtils.lerp;
const hours = t => t < 0 ? (t % 24 + 24) % 24 : t % 24;
const minuteOfDay = t => floor(t * 60 + 1e-8);
// Fraction of sky covered, overcast, precipitation, storm activity, wind in m/s, sea fog.
const climates = {
  clear:    [0.24, 0,    0,    0, 3.2, 0],
  cloudy:   [0.55, 0.18, 0,    0, 5.1, 0],
  overcast: [0.85, 0.85, 0,    0, 6.0, 0],
  rain:     [0.95, 0.94, 0.64, 0, 8.0, 0],
  storm:    [1.00, 1,    1,    1, 14,  0],
  fog:      [0.39, 0.22, 0,    0, 1.8, 1],
};
const kinds = Object.keys(climates);

function addShots(debug) {
  const shots = {
    ring_dawn: [[1210,3.53,31],[1284,52,143],6.35,'clear'],
    ring_noon: [[1210,3.53,31],[1284,52,143],12.5,'clear'],
    ring_golden: [[1210,3.53,31],[1284,52,143],17.8,'clear'],
    ring_sky_night: [[1210,3.53,31],[1284,52,143],22,'clear'],
    // The engine's standard night shot is a wider, south-facing view.
    // Preserve this matched lens for the four beach lighting comparisons.
    ring_beach_night: [[1210,3.53,31],[1284,52,143],22,'clear'],
    ring_flight: [[694,300,-1117],[746,372,-961],22,'clear'],
    storm_lattice: [[605,105,-656],[753,355,487],17.4,'storm'],
    storm_curtains: [[821, 18, -138], [268, 108, -230], 17.5, 'storm'],
    drying_street: [[1096.5, 2.55, -71], [1091, 3.36, -31], 17.8, 'rain'],
    clearing_east: [[1091, 2.87, -63], [1180, 26, -30], 17.8, 'clear'],
    lamplight: [[1094, 4.9, -52.4], [1089.5, 6.77, -44], 22, 'clear'],
    palm_shafts: [[1100, 10.1, -41.8], [1087, 12.2, -47.2], 17.8, 'clear'],
    rain_facade: [[1091.8, 3.5, -52], [1082, 5.9, -44], 19.84, 'rain'],
    foggy_dawn: [[789, 7.6, -144], [350, 36, -171], 6.42, 'fog'],
    tropical_noon: [[1101, 3.65, -75], [1088, 6, -42], 12.5, 'clear'],
    overcast_noon: [[1101, 3.65, -75], [1088, 6, -42], 12.5, 'overcast'],
    sunrise_ocean: [[1210, 3.4, 31], [1450, 28, -69], 6.52, 'clear'],
    noon_beach: [[1155, 5, 75], [1215, 4, -52], 12.5, 'clear'],
    golden_hour_avenue: [[1112.6, 3.6, -49.9], [1076, 8.2, -76], 17.8, 'clear'],
    morning_avenue: [[1102, 3.6, -70], [1080, 8, -5], 7.6, 'clear'],
    blue_hour_skyline: [[876, 18, -165], [315, 60, -220], 19.21, 'clear'],
    night_neon: [[1102.8, 3.52, -74], [1086, 7.5, -39], 22.3, 'clear'],
    storm_bay: [[804, 5.8, -202], [310, 91, -279], 17.5, 'storm'],
    rain_night_street: [[1102.4, 2.9, -73.4], [1088, 5.8, -41], 22.6, 'rain'],
  };
  for (const [name, [pos, target, time, weather]] of Object.entries(shots))
    debug.addShot(name, { pos, target, time, weather });
  // Fixed comparison lenses share a viewpoint and the same exposure meter
  // with free flight. No sky layers are hidden for these compositions.
  function view(name,pos,target,time,fov,phase) {
    debug.addShot(name,{pos,target,time,weather:phase===undefined?'clear':'storm',setup(g){
      g.camera.fov=fov;
      g.camera.updateProjectionMatrix();
      if(phase!==undefined)g.env.seekTimeline(phase);
    }});
  }
  view('spire_sunbreak',[870,311,701],[237,325,-167],17.8,48);
  view('palm_sunbreak',[1159.5,6.2,3.9],[1145.6,10.6,-1.2],17.38,56);
  view('aperture_horizon',[1840,2990,168],[108,2600,583],18.51,54);
  view('aperture_reel',[1755,2400,240],[108,2555,583],18.51,23.5);
  view('spire_distance',[3490,100,-380],[70,510,355],17.8,45);
  view('lattice_shafts',[603,115,-656],[948,331,478],17.4,70,.54);
  view('ring_arc_beach',[1226,5.8,-53],[1271,56,68],12.5,69);
  view('ring_arc_flight',[857,300,-749],[905,349,-635],22,68);
  view('ring_horizon',[1280,300,1450],[1280,328,1550],22,132);
  view('thread_terminal',[820,182,-531],[7150,175,3890],19.35,8.5);
  view('terminal_golden',[820,225,-531],[7150,225,3890],17.8,8.7);
  view('terminal_night',[820,225,-531],[7150,225,3890],22,8.7);
  view('terminal_slips',[577,523,-1078],[7150,128,3890],17.8,5.6);
  view('ring_panorama',[1228,4,1408],[1228,30,1508],12.5,132);
  view('lumen_stars',[681,41,-133],[809,188,-46],21.4,74);
  view('rain_boundary',[686,3.14,60.9],[686,1.7,73.3],21.6,66,.51);
  view('retreating_edge',[686,3.14,60.9],[686,1.7,73.3],21.6,66,.806);
  const moon={pos:[1220,300,10],target:[1300,340,20],time:2,weather:'clear',
    setup(g) {
      g.time.day=9;
      g.env.setTime(g.time.hours);
      const dir=g.uniforms.uMoonDir.value;
      moon.target=moon.pos.map((v,i)=>v+dir.getComponent(i)*500);
      g.camera.fov=2.85;g.camera.updateProjectionMatrix();
    }};
  debug.addShot('lunar_cities',moon);
}

function createEnvironment(game) {
  const { time, uniforms: u, scene, camera, events, params } = game;
  const light = new T.DirectionalLight();
  light.name = 'Solar / lunar key';
  scene.add(light, light.target);
  const lightDirection = new T.Vector3();
  const sun = u.uSunDir.value, moon = u.uMoonDir.value;
  for (const name of ['uSeaFog','uGust','uStorm','uSteam','uRainbow','uAfterRain','uLattice']) u[name] = { value: 0 };
  // Independent radiance controls for sun, canopy, Aperture and cell discharge.
  u.uVolumeGains = {value:new T.Vector4(1,1,1,1)};
  const district = new T.Vector4(curtainX,0,0,0);
  u.uDistrictWet = {value:district};
  const gusts = createGusts(game);
  const rainFX = createRain(game);
  const lightning = createLightning(game);
  const lens = createCamera(game);
  const sky = createSky(game, rainFX.projectors);
  game.debug.addToggle?.('Lightning strike', lightning.strike);
  const clock = time.hours ?? params.time ?? 17.8;
  time.hours = Number.isFinite(+clock) ? hours(+clock) : 17.8;
  time.scale ??= 1;
  time.day ??= 0;
  let minute = minuteOfDay(time.hours);
  let weather = Object.hasOwn(climates, params.weather) ? params.weather : 'clear';
  const climate = climates[weather].slice(), start = climate.slice();
  let blend = 1, speed = 0, elapsed = 0, flash = 0;
  let wet = min(1, climate[2] * 1.7), pools = climate[2];
  let westWet=weather==='storm'?0:wet,westPools=weather==='storm'?0:pools;
  let phase = 0, duration = 240, running = false, shower = 0, autoDelay = Infinity, swing = 0;
  const surface = { wet, pools, shower };
  const sunRGB = new T.Color(), moonRGB = new T.Color(0.42, 0.62, 1.0);
  const haze = new T.Color(), twilight = new T.Color(), grey = new T.Color();

  function illuminate(dt, snap) {
    const [cover, overcast, rain, storm, wind, seaFog] = climate;
    u.uSeaFog.value = seaFog;
    u.uStorm.value = storm;
    // All phases of a scheduled cell carry a control signal. The manual
    // rain preset has no storm component and remains city-wide.
    u.uLattice.value = smooth(0,.16,rain) * smooth(0,.22,storm);
    u.uAfterRain.value = shower;
    // Northern summer. Ease apparent solar time to retain the playable
    // dawn/dusk window, preserving 13.3 degrees of elevation at 17.8.
    const local = (time.hours - 12.5) * PI / 12;
    const angle = local + .113 * sin(local);
    const lat = 25.7 * PI / 180, tilt = 23.2 * PI / 180 * cos(2*PI*(time.day+time.hours/24-.5)/365.242);
    sun.set(-cos(tilt) * sin(angle), sin(lat) * sin(tilt) + cos(lat) * cos(tilt) * cos(angle),
      sin(lat) * cos(tilt) * cos(angle) - cos(lat) * sin(tilt));
    // Approximate synodic orbit. The shader uses the same light vector to
    // determine the terminator on the lunar disc.
    const age = (time.day + time.hours / 24) * (2 * PI / 29.53) - .68;
    const hourAngle = angle - PI - age;
    const declination = -tilt * cos(age) + .087 * sin(age * 1.08);
    moon.set(-cos(declination) * sin(hourAngle),
      sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(hourAngle),
      sin(lat) * cos(declination) * cos(hourAngle) - cos(lat) * sin(declination));
    const h = sun.y;
    const night = 1 - smooth(-0.135, 0.075, h);
    const day = smooth(-0.164, 0.059, h);
    const glow = exp(-Math.abs(h) * 4.7);
    const sunset = exp(-Math.abs(h) * 3.1);
    const noon = smooth(0, 0.82, h);
    const warm = 1 - smooth(0.045, 0.625, h);
    // Normalize the red channel to hold a warm rim against cooler skylight.
    const power = (5.1 + 1.13 * warm + .28 * smooth(.32, .92, h)) * smooth(-0.005, 0.025, h)
      * (1 - 0.92 * exp(-max(h, 0) * 6.1)) * (1 - overcast);
    const phase = .5 - .5 * moon.dot(sun);
    const lunar = .126 * phase * phase * smooth(.01, .38, moon.y) * (1 - overcast * .96) * night;
    sunRGB.setRGB(1, 0.955 - warm * (0.53 + 0.26 * glow), 0.875 - warm * (0.854 + 0.022 * glow));
    const dawn = smooth(0, .85, sun.x) * (1 - smooth(.028, .32, h));
    sunRGB.g += .077 * dawn;
    sunRGB.b += .103 * dawn;
    u.uSunColor.value.copy(sunRGB).multiplyScalar(power);
    // Buildings and streetlights come on under a dense cumulonimbus even
    // when the solar clock is still in the afternoon.
    u.uNight.value = max(night, .42 * smooth(.25, .92, storm));
    lightDirection.copy(power > lunar ? sun : moon);
    light.color.copy(power > lunar ? sunRGB : moonRGB);
    if (flash > .01) {
      light.color.lerp(moonRGB, flash / (flash + power + lunar));
      if (flash > .075) lightDirection.copy(u.uLightningDir.value);
    }
    light.intensity = max(power, lunar) + flash * 4.7;
    light.target.position.copy(camera.position);
    light.position.copy(camera.position).addScaledVector(lightDirection, 650);
    light.target.updateMatrixWorld();

    const ambient = u.uSkyAmbient.value;
    ambient.setRGB(.030, .047, .078);
    twilight.setRGB(0.17, 0.24, 0.45).multiplyScalar(glow);
    ambient.add(twilight.multiplyScalar(0.45 * night));
    haze.setRGB(0.245 + noon * 0.08, 0.35 + noon * 0.14, 0.51 + noon * 0.16);
    grey.setRGB(0.47, 0.535, 0.61).multiplyScalar(1 - 0.52 * rain - 0.17 * storm);
    ambient.lerp(haze.lerp(grey, overcast), day * (1 - 0.52 * glow));

    const fog = u.uFogColor.value;
    // Artificial skyglow fades through the mangrove belt and offshore.
    const urban = smooth(-1680, -1170, camera.position.x) * (1 - smooth(1240, 1820, camera.position.x));
    fog.setRGB(.021 + (.034 - .009 * overcast) * urban, .031 + .02 * urban, .054 + .009 * overcast + .006 * urban);
    twilight.setRGB(.128, .178, .28);
    fog.lerp(twilight, glow * night * .69);
    // Warm light is directional. Keep diffuse scatter cool on the sea side
    // and let the materials' forward phase add amber towards the sun.
    haze.setRGB(.295 + .053 * sunset, .42 - .056 * sunset, .597 - .128 * sunset);
    grey.setRGB(0.77, 0.85, 0.92).multiplyScalar(1 - 0.48 * rain - 0.24 * storm);
    fog.lerp(haze.lerp(grey, overcast), smooth(-0.1, 0.04, h));
    haze.setRGB(.41, .437, .49).multiplyScalar(.2 + .8 * day);
    fog.lerp(haze, .52 * seaFog);
    fog.b += .09 * day * dawn;
    fog.multiplyScalar(1 - day * storm * .24);
    // Meteorological range at 2% contrast: 3.912 / extinction per metre.
    // The post pass adds another 0.013/km near the water on long paths.
    const thick = max(overcast, seaFog);
    const clearAir = .000072 + .000009 * day + .00001 * glow;
    const humidAir = .00026 + .00006 * day + .000069 * glow;
    u.uFogDensity.value = mix(clearAir, humidAir, thick) + .00035 * overcast
      + .00074 * rain * (1 - .86 * storm) + .00065 * seaFog;
    u.uHazeHeight.value = 118 + 74 * thick + 140 * overcast - 182 * seaFog - 161 * storm;
    const exposure = mix(2.21 - rain * .22, .82 + glow * .48 + overcast * .14 - .048 * smooth(.32, .92, h) * (1 - overcast), day);
    lens.update(dt, snap, exposure, day, dawn, glow, overcast, rain);
    u.uSteam.value = shower * smooth(.015,.2,h) * (1 - overcast) * (1 - smooth(.01,.21,rain));
    u.uRainbow.value = shower * smooth(.012,.1,h) * (1-smooth(.31,.65,h)) * (1-overcast);
    u.uRain.value = rain;
    // On the retreating front warm dry air eats in from the open side.
    const edgeDry=(1-smooth(.005,.16,rain))*smooth(0,.94,wet-westWet)*(1-wet*.89)*28;
    district.set(curtainX,westWet,westPools,edgeDry);
    u.uWetness.value = wet;
    u.uPuddles.value = pools;
    const gust = wind * (1 + .14 * sin(elapsed * .73) * cos(elapsed * .27) + u.uGust.value * .59);
    u.uWind.value.set(-gust * (.9 + .42*swing), gust * (.42 + .13 * sin(elapsed * .41) - .9*swing));
    sky.update(dt, cover, overcast, storm, flash, urban, snap);
    // Keep the millisecond lightning pulse out of the cloud history and PMREM.
    ambient.addScalar(flash * .105);
    fog.addScalar(flash * .039);
  }

  function notifyTime() {
    minute = minuteOfDay(time.hours);
    events.emit('env:time', { hours: time.hours });
  }

  function setTime(value) {
    if (!Number.isFinite(+value)) return;
    time.hours = hours(+value);
    illuminate(0, true);
    notifyTime();
  }

  function sampleTimeline() {
    const state = frontState(phase, climate, surface);
    westWet = westPools = 0;
    wet = surface.wet;
    pools = surface.pools;
    shower = surface.shower;
    if (state !== weather) {
      weather = state;
      events.emit('env:weather', {weather});
    }
  }
  function stopTimeline() {
    autoDelay = Infinity;
    running = false;
    speed = 0;
    blend = 1;
  }
  function startTimeline(seconds = 240) {
    stopTimeline();
    duration = Number.isFinite(+seconds) ? max(5, +seconds) : 240;
    phase = 0;
    running = true;
    sampleTimeline();
    illuminate(0, true);
  }
  function seekTimeline(t) {
    if (!Number.isFinite(+t)) return;
    stopTimeline();
    phase = T.MathUtils.clamp(+t, 0, 1);
    sampleTimeline();
    illuminate(0, true);
  }
  function setWeather(value, transitionSeconds = 0) {
    if (value === 'timeline') return startTimeline();
    if (!Object.hasOwn(climates, value)) return;
    stopTimeline();
    weather = value;
    speed = transitionSeconds > 0 ? 1 / transitionSeconds : 0;
    blend = speed ? 0 : 1;
    for (let i = 0; i < climate.length; i++) {
      start[i] = climate[i];
      if (!speed) climate[i] = climates[weather][i];
    }
    if (!speed) {
      wet = max(wet, min(1, climate[2] * 1.7));
      pools = max(pools, climate[2]);
      if (value==='rain'){ westWet=wet; westPools=pools; }
      if (climate[2] > .14) shower = 1;
      illuminate(0, true);
    }
    events.emit('env:weather', { weather });
  }

  function advance(dt) {
    const { input } = game;
    if (game.state === 'paused' || game.state === 'map') dt = 0;
    if (input.pressed('KeyT')) setTime(time.hours + (input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? -1 : 1));
    if (input.pressed('KeyY')) setWeather(kinds[(kinds.indexOf(weather) + 1) % kinds.length], 9);
    if (!time.paused) {
      time.hours += dt * time.scale / 60;
      if (time.hours >= 24 || time.hours < 0) {
        time.day += floor(time.hours / 24);
        time.hours = hours(time.hours);
      }
    }
    elapsed += dt;
    if (autoDelay !== Infinity && game.state === 'playing' && (autoDelay -= dt) <= 0) startTimeline(480);
    if (running) {
      phase = (phase + dt / duration) % 1;
      sampleTimeline();
    } else if (blend < 1) {
      blend = min(1, blend + dt * speed);
      const t = smooth(0, 1, blend);
      for (let i = 0; i < climate.length; i++) climate[i] = mix(start[i], climates[weather][i], t);
    }
    if (!running) {
      wet = T.MathUtils.clamp(wet + dt * (climate[2] * 0.09 - 0.0045), 0, 1);
      pools = T.MathUtils.clamp(pools + dt * (climate[2] * wet * 0.035 - 0.006), 0, wet);
      const westRain=climate[3]>0?0:climate[2];
      westWet=T.MathUtils.clamp(westWet+dt*(westRain*.09-.0045),0,wet);
      westPools=T.MathUtils.clamp(westPools+dt*(westRain*westWet*.035-.006),0,min(westWet,pools));
      shower = climate[2] > .14 ? 1 : max(0, shower - dt / 52);
    }
    swing = gusts(dt, climate[3]);
    flash = lightning.update(dt, climate[3]);
    illuminate(dt, false);
    rainFX.update(dt);
    if (minute !== minuteOfDay(time.hours)) notifyTime();
  }

  illuminate(0, true);
  if (params.weather === 'timeline') startTimeline(params.cycle ?? 240);
  else if (!params.bench && !params.shot && !params.has('weather')) autoDelay = 150;
  return {
    camera:lens, startTimeline, stopTimeline, seekTimeline, curtainX,
    waterGLSL,
    wetnessAt(x) { return mix(westWet,wet,smooth(district.x-.4,district.x+.4+district.w,x)); },
    puddlesAt(x) { return mix(westPools,pools,smooth(district.x-.4,district.x+.4+district.w,x)); },
    rainAt(x) {
      return u.uRain.value * (u.uLattice.value > 0 ? smooth(curtainX-.4,curtainX+.4,x) : 1);
    },
    get timeline() { return running; }, get phase() { return phase; },
    wetVerticalGLSL, setTime, setWeather, strike: lightning.strike, light, lightDirection, sunDirection: sun, advance,
    isNight: () => u.uNight.value >= 0.5,
    get weather() { return weather; },
  };
}

export default {
  name: 'env',
  async init(game) {
    game.loading.progress('env', 0, 'Calibrating daylight');
    game.env = createEnvironment(game);
    addShots(game.debug);
    game.loading.progress('env', 1, 'Sky and weather');
  },
  update(dt, game) { game.env.advance(dt); },
};