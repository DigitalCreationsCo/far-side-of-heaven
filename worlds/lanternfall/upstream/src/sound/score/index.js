// LANTERNFALL â€¢ original cue for antiphonal strings, horns, voices,
// bronze, three drum desks and a pulsing synthesizer. 32 bars in three.
// The raised sixth (D F E -> B A) and the answering Bb are the hinge
// between flight and pursuit. On the last ascent the minor third lifts.
import { orchestra } from './stage.js';

const chords = {
  d: [38,45,53,57,64],  // Dm add9
  g: [38,50,55,59,69],  // G add9 over D
  f: [33,41,48,57,65],  // F / A
  b: [34,41,50,57,65],  // Bb maj7
  m: [31,43,50,58,69],  // Gm add9
  a: [33,40,52,57,62],  // A sus4
  c: [36,43,52,55,59],  // C maj7
  F: [29,41,48,57,64],  // F maj7
  e: [31,43,50,59,64],  // G6
  C: [36,43,52,55,62],  // C add9
  G: [35,43,50,55,62],  // G / B
  s: [33,45,52,59,64],  // A sus2
  A: [33,40,52,57,61],  // A
  D: [38,45,54,57,66],  // D
  h: [38,43,50,59,67],  // G / D
};

// Harmony, intensity, choir, horn backing, pulsed strings, drum pattern.
// The final cell is the pickup to the first, played across the wrap.
const chart = [
  ['d',.82,.28,.54,1,1], ['g',.83,.32,.51,2,2], ['f',.77,.44,.46,1,3],
  ['b',.60,.30,.39,0,0], ['d',.82,.11,.39,3,4], ['m',.78,.10,.37,4,2],
  ['b',.73,.48,.22,2,3], ['a',.40,.45,0,0,0],
  ['c',.55,.74,.13,0,0], ['F',.63,.61,.27,2,2], ['d',.68,.12,.61,4,1],
  ['e',.68,.34,.24,3,4], ['b',.70,.40,.27,1,3], ['C',.72,.43,.47,2,2],
  ['G',.64,.72,.19,4,3], ['C',.56,.97,.18,0,0], ['s',.44,1,.05,0,0],
  null,
  ['d',1,.70,.82,3,1], ['g',.99,.68,.70,4,2], ['f',.96,.55,.76,3,1],
  ['b',.94,.62,.63,4,4], ['C',1,.62,.79,3,1], ['b',1.04,.74,.85,4,4],
  ['A',1.04,.78,.93,3,5], ['D',1.075,.99,.97,1,1], ['h',.93,.89,.71,2,3],
  ['d',.46,.46,.16,0,0], ['b',.52,.48,.21,0,0], ['m',.58,.3,.35,2,3],
  ['a',.69,.24,.49,1,2], ['A',.75,.24,.56,3,5]
];

// Seconds, relative shell size, weight. Offbeats turn the same three-beat
// bar into 3+3, 2+2+2, or a long/short chase rhythm.
const drums = [
  [],
  [[0,0,1],[.5,2,.42],[.75,1,.8],[1.25,2,.59]],
  [[0,1,.88],[.375,2,.48],[.75,0,.88],[1,2,.58],[1.25,1,.59]],
  [[0,0,.91],[.75,2,.47],[1,1,.66]],
  [[0,1,.75],[.25,2,.45],[.5,0,.98],[.875,2,.54],[1,1,.73],[1.25,2,.57]],
  [[0,0,.88],[.25,1,.63],[.5,2,.52],[.625,2,.48],[.75,1,.79],[1,1,.86],[1.25,2,.75]]
];
const bowing = [
  [],
  [[0,1,1],[.25,2,.67],[.5,3,.63],[.75,1,.88],[1,2,.66],[1.25,3,.73]],
  [[0,2,.88],[.25,1,.63],[.5,2,.66],[.75,3,1],[1,1,.71],[1.25,2,.74]],
  [[0,1,1],[.25,2,.73],[.375,3,.52],[.5,1,.85],[.75,2,1],[1,3,.74],[1.25,2,.69]],
  [[0,1,1],[.125,2,.52],[.25,3,.66],[.5,2,.74],[.75,1,.89],[.875,2,.6],[1,3,.76],[1.25,2,.71]]
];

export function renderScore(cues=[], {sampleRate=48000,duration=48}={}) {
  const {play,drum,wash,glint,finish} = orchestra(duration,sampleRate);
  const story = (type, fallback, which=0) =>
    cues.filter(mark=>mark.type===type && (!mark.source || mark.source==='story'))[which]?.t ?? fallback;
  const ice=story('ice',.70), broadside=story('spinal',3.35), moon=story('moon',5);
  const strike=story('enemyHit',7.85), lava=story('lava',9.6), orbit=story('orbit',11);
  const trail=story('contrailEnd',22.883333), glow=story('airglow',23.983333), curtain=story('aurora',24.266667);
  const breath=story('breath',25.833333), reveal=story('battle',27), launch=story('launch',27.683333);
  const under=story('spinal',32.65,1), hit=story('driveHit',35.266667), fail=story('reactor',37.1);
  const split=story('breakup',37.3), back=story('return',41), danger=story('incoming',46);
  // The final dominant is cut short to meet the flash, then the resolution
  // broadens by the same amount. The conductor then rejoins the 120 bpm grid.
  const bar = i => i===25 ? split : i>=18 && i<25 ? reveal + (i-18)*1.5 : i*1.5;

  for(let i=0;i<chart.length;i++) {
    if(!chart[i]) continue;
    const [name,v,choir,horns,motion,beat]=chart[i];
    const chord=chords[name], t=bar(i), dt=bar(i+1)-t;
    const big=i>=18 && i<27;
    const lift=i>=14 && i<17, chase=i>=4 && i<=6;
    const overhang=(i===16 ? breath-.23 : bar(i+1)) - t;
    const legato=overhang-.067;
    const open=.28+.48*v;
    const arc = i===16 || i===26 ? -.76 : i===24 || lift ? .78 : i%2 ? .19 : .44;
    // Keep one desk in the middle of the inversion. Bow desks swap sides.
    for(let j=1;j<5;j++) {
      const level=[0,.024,.017,.016,.011][j]*v*(chase ? .6 : lift ? .67 : 1);
      play('string', t+(.018-.009*j), chord[j], legato, level, [0,.28,-.18,.44,-.47][j],open-.16,arc);
    }
    if(horns>0){
      play('horn',t,chord[1],legato-.068,.034*horns,.21,open,.58);
      play('horn',t+.014,chord[2],legato-.044,.023*horns,-.29,open-.07,.48);
    }
    // Inner voices only, with octave expansion on the battle's arrival.
    if(choir>0){
      for(let j=2;j<=4;j++){
        const note=chord[j] + (j===2 ? 12 : 0);
        play('choir',t-.052,note,legato-.07,choir*(j===2 ? .015 : .019),[0,0,-.29,.18,.34][j],big ? .88 : lift ? .75 : .34,arc);
      }
      if(big || lift) play('choir',t-.08,chord[3]+12,legato-.088,choir*.012,-.1,big ? .82 : lift ? .69 : .32,arc);
    }
    if(motion) {
      for(const [p,j,w] of bowing[motion]) {
        if(p>dt-.09)continue;
        const offset=p+(j===2 ? .008 : j===3 ? -.007 : 0);
        const weight=v*w*(chase ? 1.52 : big ? 1.20 : 1.08);
        play('bow', t+offset,chord[j],chase ? .112 : .145,.039*weight,.24,open+.2);
        play('bow', t+offset+.009,chord[j]+12,chase ? .10 : .12,.019*weight,-.41,open+.15);
      }
      for(const [p,k,w] of [[0,.39,1],[.5,.158,.71],[.75,.38,.9],[1.25,.155,.67]]){
        if(p>dt-.12) continue;
        play('bass',t+p,chord[0],Math.min(dt-p-.05,k),v*.073*w,0,big ? .77 : .5);
      }
    } else {
      play('bass',t,chord[0],dt-.22,v*(i===16 ? .023 : .042),0,.33,-.65);
    }
    for(const [p,k,w] of drums[beat]){
      if(p>dt-.095)continue;
      const f=[47.5,82,127][k], pan=[.02,-.28,.45][k];
      drum(t+p,f,w*v*[.205,.18,.149][k]*(chase ? 1.12 : 1),pan);
      if(k===0 && (big || i===0)) {
        drum(t+p+.014,98,w*v*.096,.24);
        wash(t+p+.021,.021,.34,w*v*.052,true);
      }
      if(k===2 && big) drum(t+p+.019,152,w*v*.069,-.48);
    }
  }

  // Each line is sung through its destination. Slight overlaps on the flowing
  // melody keep the short articulation separate from the divided strings.
  function line(events,end,amplitude,brass,high,low=0) {
    for(let i=0;i<events.length;i++){
      const [t,n,weight=1]=events[i], next=events[i+1]?.[0]??end;
      const d=next-t, level=weight*amplitude, bloom=d>.74 ? .27 : 0;
      play('horn',t,n,d*.92,.059*brass*level,-.065,.72+.13*brass,bloom);
      play('string',t+.004,n,d*.885,.039*level,-.13,.71,bloom);
      if(high>0)play('string',t+.013,n+12,d*.86,.022*high*level,.24,.52,bloom);
      if(low>0)play('horn',t+.009,n-12,d*.94,.036*low*level,.16,.71,bloom);
    }
  }
  function head(t,second,tutti) {
    const g=tutti ? 1.06 : .92;
    line([[t,62],[second,65,.94],[t+1,64,.94],[t+1.5,71,1.04],[t+2.5,69,.99],
        [t+3.5,65,.87],[t+4,67,.92],[t+4.5,69]],t+(tutti ? 5.25 : 4.965),
        g,tutti ? 1 : .88,tutti ? .87 : .38,tutti ? .77 : .38);
  }
  head(0,ice,false);
  head(reveal,launch,true);

  // The moon answers the open fifth with the softer, lower minor sixth.
  // Split the line between a falling horn and short antiphonal strings.
  line([[moon,62],[5.75,60,.87],[6,57,.92]],6.53,.76,.85,.25,.33);
  for(const [t,n,d,w] of [[6.75,53,.20,1],[7,52,.18,.88],[7.5,55,.31,1],
      [8.25,58,.14,.94],[8.5,57,.33,1],[9,53,.36,1],[9.75,50,.23,.76]]){
    play('bow',t,n,d,.046*w,-.37,.9);
    play('bow',t+.012,n+12,d,.026*w,.45,.81);
    play('horn',t,n-12,d,.028*w,.12,.72,-.35);
  }
  // The second fold leaves only harp and voices over a bass suspension.
  for(const [t,n] of [[orbit,69],[11.75,67],[12,64],[12.75,67],[13,71],[13.5,72]]){
    glint(t,n,.045,-.32,1.36);
    glint(t+.013,n-12,.035,.34,1.62);
  }
  play('choir',orbit,69,.82,.032,.15,.53);
  play('choir',12,64,1.25,.028,-.22,.46);
  play('string',12.73,67,.57,.021,.26,.26,.48);
  // Storm drums hand the line to the cellos as the sea opens.
  line([[13.5,72],[14.25,69],[14.5,65],[15,64,.89],[15.5,62,1.05]],16.21,.72,.36,.21,.31);
  line([[16.5,59],[17.25,62,.87],[17.5,64,.84],[18,69],[19,65,.89],[19.5,67],
        [20.25,64,.87],[20.5,67,.96]],21,.82,.71,.46,.38);
  // Ascent: the voices take over the last arpeggio. The breath mark
  // releases the top line and its open fifth together into the hall.
  play('choir',20.94,71,1.42,.048,-.17,.67,.58);
  play('string',21,71,.64,.025,.19,.61,.2);
  play('string',21.75,69,.23,.018,.19,.49);
  play('string',22,71,.39,.023,.19,.48);
  play('choir',22.42,72,1.45,.056,.21,.81,.22);
  play('string',22.5,72,1.11,.021,.19,.48,-.4);
  play('choir',glow-.09,76,breath-glow+.09,.032,-.16,.72,-.8);
  play('string',glow,76,breath-glow-.21,.013,-.28,.24,-.86);
  play('choir',curtain,69,breath-curtain,.044,.17,.56,-.87);

  // The refrain opens out, changes register and lands a major third above
  // the bass. Leave a falling countermelody behind the crystal cloud.
  line([[reveal+5.25,67,.95],[reveal+5.5,65,.89],[reveal+6,64],[reveal+6.75,67,.91],
        [reveal+7,69],[reveal+7.5,74,1.06],[hit,72],[reveal+8.5,70,.91],
        [reveal+9,69],[reveal+9.5,64],[reveal+9.75,69],[fail,73]],split,1.04,1,.65,.8);
  line([[split,74,.99],[39,71,.96],[39.75,69,.89],[40,67,.81]],40.66,1.04,.93,.47,.96);
  play('horn',split,57,1.55,.043,.34,.89,.24);
  play('string',split,69,1.49,.027,-.33,.79,.31);
  play('string',split+.71,66,.41,.024,.31,.72);
  play('string',split+1.16,64,.36,.02,.31,.71);

  // Return on the bare outline of the head. The last E is the anacrusis,
  // with the A pedal and bronze decaying over the downbeat at frame zero.
  line([[back,62],[41.75,65],[42,64],[42.5,69],[43.5,67],[44.5,62]],44.95,.58,.22,.62,.13);
  line([[45,57],[45.75,62,.94],[danger,64],[46.5,69],[47.25,67,.91],[47.5,64,.92]],
    48,.82,.82,.36,.44);

  // Film story cues. Accents are orchestral gestures, never exterior audio.
  // The corresponding instrument or swell peak starts on the marked frame.
  for(const [t,n,level,p,tail] of [
    [ice,77,.047,-.37,1.5],[ice+.09,81,.032,.4,1.18],[ice+.162,88,.022,.15,1.29],
    [moon,69,.044,.22,1.46],[moon+.25,65,.03,-.41,1.02],
    [strike,70,.044,-.34,1.36],[lava,62,.047,.31,1.4],
    [orbit,69,.039,-.23,2.1],[orbit+.24,76,.031,.35,1.61],[orbit+.5,81,.021,.04,1.5],
    [trail,67,.048,-.26,1.46],[trail+.37,72,.031,.35,1.4],[trail+.62,79,.032,-.32,1.55],
    [glow,76,.032,.2,1.36],[curtain,81,.039,-.23,1.83],[curtain+.23,83,.021,.4,1.6],
    [curtain+.48,88,.015,-.23,1.21],
    [launch,77,.047,.34,1.5],[launch+.11,81,.033,-.31,1.2],
    [hit,72,.047,.15,1.12],[fail,73,.049,-.25,.72],[split,86,.069,.25,2.8],
    [split+.18,81,.049,-.32,2.2],[split+.41,78,.034,.29,1.86],[split+.74,76,.032,-.12,1.81],
    [39.4,83,.041,.3,1.88],[39.65,79,.037,-.36,1.7],[39.9,74,.028,.22,1.6],
    [back,74,.038,.16,2.12],[42.5,77,.027,-.31,1.65],[43.5,70,.031,.19,1.5],
    [danger,76,.039,-.12,2.18],[47.56,76,.032,.29,1.95]
  ]) glint(t,n,level,p,tail);
  for(const [t,f,level,p] of [
    [broadside,78,.159,-.17],[moon,52,.141,.1],[strike,122,.123,.3],[lava,63,.161,-.15],
    [launch,128,.134,.27],[under,74,.171,.12],[hit,97,.172,-.17],[fail,129,.154,.17],
    [split+.048,65,.122,-.28],[split+.097,132,.098,.42],[danger,81,.129,.22]
  ])drum(t,f,level,p);
  for(const [t,r,d,level,low] of [
    [0,.58,1.85,.072],[broadside,.33,.77,.061,true],[moon,.39,.83,.054],
    [strike,.22,.53,.053,true],[lava,.35,1.23,.074,true],[orbit,.63,2.69,.054],
    [16.5,.48,1.12,.043],[20,.58,1.91,.052],[trail,.59,1.47,.042],
    [curtain,.62,1.6,.036],[reveal,.255,2.42,.104],[under,.28,.91,.091,true],
    [hit,.32,.91,.076,true],[fail,.76,.32,.079,true],[split,.36,3.06,.131],
    [split,.19,1.7,.137,true],[back,.68,2.36,.058],[danger,.38,.94,.053,true]
  ])wash(t,r,d,level,low);
  // The two tenor parts hold under the bright voices as they close to oo.
  play('choir',glow-.15,52,breath-glow+.15,.023,-.19,.59,-.51);
  play('choir',curtain,57,breath-curtain,.019,.21,.54,-.48);
  return finish(1.33);
}
