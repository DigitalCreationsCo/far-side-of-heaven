import {plating} from './skin.js';
import {drive} from './drives.js';
import {radiators} from './radiators.js';

const signs=[1,-1];

export function build(k) {
  const skin=plating(k);
  shoulders(k);
  backbone(k);
  serviceDeck(k);
  for (const sy of signs) for (const sx of signs) drive(k,skin,sx,sy);
  for (const sx of signs) radiators(k,sx);
  skin.flush();
  // Temperature of every cell is driven centrally by shipyard.style.
  return {};
}

function shoulders(k) {
  // Continuous structural transition from the spindle into the four pods.
  k.hull([[286,76,57],[300,79,58],[331,88,61],[376,89,61],[411,74,55],
          [454,36,37],[534,28,32],[593,23,27],[621,14,21]], 'slate');
  k.hull([[287,76.8,57.8],[293,78.3,58.9],[296,78.8,59]],'cobalt');
  k.hull([[296,78.1,58.35],[299,79.6,58.9],[313,83.1,60.15]],'mist');
  k.hull([[314,83.5,60.34],[319,84.9,60.77],[333,89.1,62.14]],'ivory');

  for (const s of signs) {
    // Equipment galleries on either side, with individual shaded cabin panes.
    k.hull([[303,2,8,s*79],[330,8.1,15,s*84],[387,8.1,16,s*84],
            [423,6,12,s*74],[451,3,9,s*59]],'navy');
    for (let row=-2; row<=2;row++) {
      const z0=330+2*Math.abs(row);
      const len=55-3.5*Math.abs(row);
      k.chip([92.34*s,4.59*row,z0+len*.5],[.84,2.6,len],'iron');
      for (let j=0;j<19;j++) {
        const z=z0+(j+.5)*len/19;
        const lit=k.rand();
        k.chip([s*92.89,4.59*row,z],[.34,1.35,len/19-.61],
          lit<.23?'glass':lit<.53?'ice':'lamp',null,.53+k.rand()*.57);
        if (!(j%5)) k.chip([s*93.12,4.59*row,z-1.24],[.78,3.27,.44],'slate');
      }
    }
    for (const side of signs) {
      k.hull([[315,3,2,s*82,side*13],[338,6,3,s*90,side*14],
              [378,6,3,s*90,side*14],[407,5,2,s*84,side*13]],'ivory');
      k.pipe([94*s,16*side,334],[94*s,16*side,384],.68,'copper');
      k.pipe([94*s,14*side,334],[94*s,14*side,384],.44,'silver');
      for (let j=0; j<9; j++)
        k.box([s*95.7,side*14.1,338+j*5.32],[2.1,6.03,1.1],
          j%4 ? 'ivory':'ochre');
    }

    // Cartouche-shaped shield, interrupted by a sunken service deck in the middle.
    k.hull([[294,33,2,0,s*57],[319,47,5,0,s*59],[347,46,5,0,s*60],
            [390,38,5,0,s*59],[434,24,3.5,0,s*49]],'cobalt');
    for (const side of signs) {
      k.hull([[295.82,5,1,side*24,57*s],[322,16,4.8,side*27,s*61.4],
              [374,13,5,side*28,s*62.7],[393,10,4,side*27,s*61.6],
              [435,5,3,side*19,49*s]],s===1?'ivory':'mist');
      k.pipe([side*41,s*62,322],[side*39,s*65,381],.92,'ti');
      for (let j=0; j<7; j++) {
        const z=325+j*8.64;
        const x=32-.51*j,y=66.84+.18*j;
        k.box([x*side,y*s,z],[10.7,1.53,8.39],j===4?'cobalt':'ivory');
        k.chip([side*x,s*(y+.87),z],[6.1,.42,4.41],j===4?'navy':'mist');
        for (let q=-1;q<=1;q++)
          k.chip([side*(x+1.41*q),s*(y+1.19),z],[.84,.39,3.17],'slate');
      }
      for (let j=0; j<7; j++) {
        const z=300+2.4*j;
        k.chip([side*19,s*(58.95+.123*(z-297)),z],[21,.61,1.8],
          j===4 ? 'ochre' : 'iron',[-.12*s,0,0]);
      }
    }
    k.pod([s*25.5,67.1,341],[0,.9*s,0],1.08);
    k.pod([s*25.5,-67.1,341],[0,.9*s,Math.PI],1.08);
  }
}

function backbone(k) {
  // The air gap between the pods is intentional. Cargo spines, cryogenic feed
  // runs and diagonal braces bridge it back to the narrow pressure vessel.
  for (const s of signs) {
    k.hull([[352,15,4,0,s*61.1],[388,19,9,0,s*60],[418,19,8,0,s*55],
            [460,14.8,7.5,0,s*47],[541,12,7,0,s*44],
            [583,7.4,5,0,s*43],[603,4,2,0,s*38]],s>0?'ivory':'mist');
    k.hull([[387,10,2,0,s*67],[408,11,2.8,0,s*64.5],
            [452,7,3,0,s*56],[512,6,3,0,s*53],[566,3,1,0,s*50]],'cobalt');
    for (const side of signs) {
      for (let i=0; i<3; i++) {
        const x=side*(10.87+5.5*i), y=s*(46-6*i);
        k.pipe([x,y,401],[x,y,579-i*5],2.32,['iron','ti','copper'][i]);
        for (let n=0; n<9; n++)
          k.cyl([x,y,422+n*17.56],2.71,n%3?1.23:2.62,n%3?'ti':'navy');
      }
      const lo=(z)=>[side*19,s*34.2,z], hi=(z)=>[side*43,s*61,z];
      k.pipe(hi(419),hi(586),2.15,'ti');
      k.pipe(lo(414),lo(594),2.51,'steel');
      for (let i=0; i<7; i++) {
        const a=421+i*23.6;
        k.pipe(lo(a),hi(a+11.8),1.48,'mist');
        k.pipe(hi(a+11.8),lo(a+23.6),1.37,'iron');
        k.pipe([side*13,s*48,a],hi(a+11.8),1.01,'slate');
        k.box(lo(a),[6.3,6.3,5.1],'navy');
        k.chip([side*17,s*37.3,a],[2.6,1.15,2.47],i%3?'ochre':'lamp');
      }
      // Tapered tanks glimmer through each cutout in the truss.
      k.cyl([side*30,s*29.4,554],6.6,67,'foil');
      k.ball([side*30,s*29.4,588],[13.2,13.2,14],'gold');
      for (let j=0;j<6;j++) k.cyl([side*30,s*29.4,522+12.7*j],7.04,j%2?1.33:3.4,'iron');
      k.pipe([side*27,s*37,574],[side*55,s*50,605],2.34,'ti');
      k.pipe([side*15,s*14,611],[side*48,s*33,627],3.76,'steel');
      k.pipe([side*13,s*23,609],[side*46,s*41,624],1.35,'copper');
      // Parallel tendon structures are visible between upper and lower engines.
      k.pipe([side*68,s*8,380],[side*68,s*9.6,593],2.66,'iron');
      k.pipe([side*79,s*8,380],[side*79,s*9.6,593],1.37,'gold');
      for (let j=0;j<17;j++) {
        const z=392+j*12.3;
        k.pipe([side*76,s*11,z],[side*76,0,z+5.9],.97,j%3?'ti':'ochre');
        k.box([side*76,s*10.3,z],[13.47,4.4,3.13],'navy');
      }
    }
    for (let n=0; n<14; n++) {
      const z=422+n*11.16;
      const y=z<452 ? 64.54-(z-422)*.191:58.96-(z-452)*.054;
      k.box([0,s*y,z],[7.4,.88,10.7],n%4?'cobalt':'navy',[s*.047,0,0]);
      if (n%4===0) {
        k.chip([0,s*(y+.68),z],[4.97,.57,6.14],'iron');
        for (let l=0;l<4;l++) k.chip([0,s*(y+1.04),z-1.9+l*1.21],[4.51,.3,.57],'silver');
      }
    }
  }
  // Aft maintenance lock set between the four massive bells.
  k.hull([[565,15,24],[610,17,30],[625,15,28],[633,11,22]],'navy');
  k.hull([[621,17,29],[630,17,28],[635,14,25]],'ivory');
  k.cyl([0,0,636],11.61,5.19,'iron');
  k.cyl([0,0,639],10.05,1.78,'ti');
  k.cyl([0,0,640],8.61,1.52,'slate');
  k.cyl([0,0,641],6.74,1.64,'navy');
  k.cyl([0,0,642],5.66,1.31,'steel');
  k.ring([0,0,642.47],4.24,.29,'ochre');
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    k.chip([9.47*Math.cos(a),9.47*Math.sin(a),640],
           [.64,1.67,.58],i%3?'iron':'ice',[0,0,a]);
  }
  for (const s of signs) {
    k.box([0,16.7*s,635.4],[19.52,7.1,3.15],'slate');
    for (let j=0;j<8;j++) {
      k.chip([-7.42+j*2.11,16.7*s,637.18],[1.68,5.38,.77],'iron');
      k.chip([-7.42+j*2.11,16.7*s,637.57],[1.17,1.53,.28],j%3?'glass':'amber');
    }
  }
}

function serviceDeck(k) {
  const deck=72.5;
  // Pressure galleries and the externally accessible crane inspection dock.
  k.hull([[306,7,3,0,61],[324,17,6,0,64],[346,18,7,0,64],
          [370,16,5,0,65],[384,10,4,0,65]],'slate');
  k.hull([[311,7,3,0,65],[330,13.5,8,0,72],[345,13.5,8,0,72],
          [348,12,7.53,0,72]],'ivory');
  k.hull([[317,8,1,0,71],[329,14.5,1.82,0,76.2],[346,14.5,1.82,0,76.2],
          [348.2,11.7,1.82,0,76.2]],'navy');
  k.hull([[321,5,1,0,75],[330,13.8,1,0,79.6],[345,13.8,1.3,0,79.6],
          [349,9,1,0,79.4]],'mist');
  k.dish([0,80.8,335],[0,.37,0],1.44);
  k.box([0,70,359],[30,4.41,23.69],'iron');
  for (const s of signs) {
    for (let n=0;n<7;n++) {
      k.chip([s*14.59,76.39,330.5+n*2.39],[.25,1.53,1.87],n%4?'ice':'glass',null,.81);
      k.chip([s*14.58,75.02,330.5+n*2.39],[.29,.55,1.62],n%3?'lamp':'glass',null,.61);
    }
    k.pipe([s*14.27,78.12,329],[s*14.27,78.12,346],.19,'silver');
    for (let n=0;n<5;n++) {
      const x=s*(2.27+1.93*n);
      k.box([x,76.38,348.24],[1.8,2.25,.27],'black');
      k.chip([x,76.5,348.41],[1.62,1.47,.17],n%3?'glass':'lamp',null,.56);
      k.chip([x,75.61,348.41],[1.48,.19,.18],n%3?'lamp':'glass',null,.66);
    }
    for (let i=0;i<16;i++) {
      const z=348.4+i*1.376;
      for (let j=0;j<4;j++) {
        const x=s*(1.81+j*3.62);
        k.chip([x,deck-.188,z],[3.59,.376,1.351],j===3?'steel':j===1?'mist':'slate');
        if (j===0) {
          k.chip([s*.52,deck+.01,z],[.19,.024,1.345],i%5?'ochre':'ivory');
          k.chip([s*3.21,deck+.013,z],[.57,.03,1.25],'iron');
          for (let l=0;l<8;l++) k.chip([s*3.21,deck+.032,z-.53+l*.149],[.49,.022,.06],'ti');
        }
        if (j===3) k.chip([s*13.87,deck+.01,z],[.37,.031,.95],i%3?'ochre':'lamp');
      }
    }
    for (let i=0;i<6;i++) {
      const z=349+i*3.92;
      k.pipe([s*14.03,deck+.075,z],[s*14.03,deck+1.1,z],.067,'ochre');
      k.box([s*14.03,deck+.1,z],[.36,.2,.36],'iron');
      k.box([s*14.03,deck-.8,z],[2.8,2.71,.5],'cobalt');
    }
    for (const h of [.45,1.06])
      k.pipe([s*14.03,deck+h,349],[s*14.03,deck+h,368.61],.048,'silver');
    for (const x of [5.6,9.42,12.1]) {
      const z=363-s*(x-6.1);
      k.box([s*x,deck+.51,z],[1.64,1.01,1.47],'steel');
      k.box([s*x,deck+.995,z],[1.68,.17,1.49],'mist');
      k.chip([s*x,deck+.36,z+.756],[1.34,.29,.055],'navy');
      for (const dx of [-.55,.55]) {
        k.chip([s*x+dx,deck+.59,z+.71],[.16,.93,.13],'ochre');
        k.chip([s*x+dx,deck+1.07,z],[.141,.058,1.41],'iron');
      }
    }
  }
  k.box([0,74.06,348.2],[3.04,3.56,.47],'iron');
  k.box([0,74,348.46],[2.54,3.02,.33],'mist');
  k.chip([0,74,348.67],[.19,2.91,.13],'slate');
  k.chip([0,75.63,348.59],[1.88,.13,.15],'aqua');
  k.crew([1.42,deck+.047,367.52],[0,Math.PI-.45,0],1);
  k.crew([-.84,deck+.047,365.95],[0,-1.72,0],.945);
  k.crew([-4.86,deck+.048,362.54],[0,1.65,0],1.015);
  k.crew([4.46,deck+.048,351.14],[0,.18,0],1);
  k.drone([6.64,75.4,368.62],[.11,.53,-.12],.81);
  k.drone([-17.38,77.15,355.37],[.21,-.74,.1],1.1);
}
