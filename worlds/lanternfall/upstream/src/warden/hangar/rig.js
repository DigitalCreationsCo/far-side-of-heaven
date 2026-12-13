const signs = [-1,1], up = [Math.PI/2,0,0];

// Bridge cars run on two high rails. The catches are parked over the service
// aisles, outside the flight envelope even with both doors open.
export function cranes({S,chip,box,pipe,beam,cyl}) {
  for(const d of signs) {
    for(const [z,l] of [[-223,58],[-144,92]]) {
      box([d*14.65,9.09,z],[.72,.6,l],'steel');
      cyl([d*14.65,9.45,z],.171,l,'silver');
      chip([d*14.38,8.85,z],[.28,.18,l],'ochre');
    }
  }
  // One trolley carries a pallet. Two are stowed together clear of the
  // pressure gate, and the last has just returned from the handling aisle.
  const cars=S>0 ? [[-250.15,12.87,2.35],[-205.83,-5.1,7.69],[-176.36,-12.86,.33],[-166.91,10.6,7.64]]
                 : [[-250.15,12.87,2.35],[-238.11,6.02,7.82],[-156.84,-13.16,1.72],[-111.53,-2.7,7.64]];
  for(const [z,x,lift] of cars) {
    const loading=z===-250.15, stowed=lift>5;
    for(const s of signs) {
      const w=z+1.06*s;
      for(const y of [9.63,11.41]) beam([-15,y,w],[15,y,w],.28,.28,y<10?'iron':0xd39232);
      for(let j=0;j<14;j++) {
        const a=-14+2*j;
        beam([a,9.63,w],[a+1,11.41,w],.18,.18,j%5===0?'steel':0xc08f4a);
        beam([a+1,11.41,w],[a+2,9.63,w],.18,.18,0xb07f3b);
        if(s<0) {
          chip([a+1,11.31,w-.111],[.49,.45,.087],'iron');
          cyl([a+1,11.31,w-.162],.096,.067,'ti');
          if(j%3===0)box([a,9.71,w-.16],[.65,.54,.195],'steel');
        }
        if(s===1 && j%2===0)beam([a,9.63,w],[a,9.63,z-1.06],.18,.18,'ti');
      }
      pipe([-14,11.86,w],[14,11.86,w],.083,'copper');
      pipe([-14,11.64,w],[14,11.64,w],.064,'steel');
      for(let i=0;i<=7;i++)box([-14+4*i,11.68,w],[.17,.54,.32],'ti');
      box([s*14.65,9.98,z],[1.64,1.48,3.72],0xbb8232);
      cyl([s*14.65,10.12,z-1.87],.46,.22,'iron');
      cyl([s*14.65,10.12,z-2.03],.19,.17,'amber');
      chip([s*6.63,9.43,w],[5.48,.24,.37],'lamp',null,.37);
      for(let i=-2;i<=2;i++)chip([s*6.63+i*1.15,9.4,w],[.084,.34,.45],'iron');
      for(const t of signs)pipe([x+s*.59,9.27,z+t*.31],[x+s*.44,lift-.15,z+t*.31],.054,'silver');
      if(stowed) {
        // Fold both hooks horizontally against the carrier. Nothing can
        // project below 7 m over the reserved central aisle.
        beam([x+s*.43,lift,z],[x+s*1.14,lift+.53,z],.19,.24,'steel');
        beam([x+s*1.14,lift+.53,z],[x+s*1.45,lift+1.33,z],.18,.28,'ochre');
        cyl([x+s*1.14,lift+.53,z],.21,.36,'ti');
      } else if(!loading) {
        beam([x+s*.36,lift-.21,z],[x+s*1.08,lift-1.1,z],.2,.25,'steel');
        beam([x+s*1.08,lift-1.1,z],[x+s*.9,lift-1.87,z],.19,.32,'ochre');
        beam([x+s*.9,lift-1.87,z],[x+s*.58,lift-1.92,z],.17,.34,'charcoal');
        cyl([x+s*1.08,lift-1.1,z],.217,.42,'ti');
      }
    }
    box([x,10.37,z],[2.93,2.38,2.98],0xc79434);
    box([x,8.96,z],[2.57,.86,2.62],'iron');
    box([x,10.62,z-1.44],[2.41,1.03,.52],'glass');
    for(let p=-1;p<=1;p++)chip([x+p*.72,10.62,z-1.73],[.615,.58,.08],p===0?'glass':'ice',null,.32);
    box([x,9.69,z-1.51],[2.27,.54,.21],'steel');
    for(let p=-5;p<=5;p++)chip([x+p*.175,9.69,z-1.64],[.08,.37,.073],'black');
    for(const s of signs) {
      cyl([x+s*.575,8.507,z],.262,.74,'copper');
      cyl([x+s*.575,8.507,z-.37],.311,.12,'silver');
      cyl([x+s*.575,8.507,z-.45],.19,.111,'iron');
    }
    box([x,lift,z],[1.52,.93,1.18],'ochre');
    for(let j=0;j<4;j++)
      chip([x-.54+j*.35,lift,z-.62],[.15,.69,.074],'black',[0,0,.48]);
    cyl([x,lift-.16,z-.67],.22,.27,'silver');
    const keeper=lift+(stowed?.64:1.42);
    box([x,keeper,z],[1.38,.38,.94],'iron');
    chip([x,keeper,z-.52],[1.03,.16,.17],'amber');
  }
}

// Flight-line servicing platform. Worktop, hose cart and webbing are modelled
// at body scale for views from the end of the night launch track.
export function crews({k,P,S,box,chip,pipe,cyl}) {
  const floor=-5.87;
  const point=(d,x,h,z)=>[d*x,floor+h,z];
  for(const d of signs) {
    const at=(...p)=>point(d,...p);
    box(at(14.53,-.28,-261.59),[8.95,.44,12.71],'charcoal');
    for(let i=0;i<5;i++)for(let j=0;j<8;j++) {
      const u=11+i*1.75, z=-267.08+j*1.58;
      chip(at(u,-.067,z),[1.73,.133,1.55],i===1||i===4?'slate':j%3===0?'ti':'steel');
      if(j<=2) {
        for(const a of signs)for(const b of signs) {
          cyl(at(u+a*.746,.002,z+b*.651),.046,.008,'black',up);
          cyl(at(u+a*.746,.013,z+b*.651),.029,.02,'silver',up);
        }
      }
    }
    for(const x of [10.46,11.03,17.64]) {
      chip(at(x,.006,-261.46),[.076,.013,12.51],x===17.64?'ivory':'ochre');
    }
    for(let i=0;i<22;++i) {
      const z=-267.39+i*.55;
      chip(at(10.75,.011,z),[.57,.019,.2],'ochre',[0,.64*d,0]);
      if(i<8)chip(at(13.33,.011,z),[.44,.02,.053],'ivory');
    }
    for(let j=0;j<7;j++) {
      const z=-267.5+j*1.96;
      cyl(at(10.32,.57,z),.054,1.18,'silver',up);
      cyl(at(10.32,.12,z),.118,.24,'ochre',up);
      cyl(at(10.32,1.17,z),.082,.11,'steel',up);
      cyl(at(10.32,1.24,z),.074,.055,j%2?'amber':'ice',up);
    }
    for(const y of [.42,.74,1.12])pipe(at(10.32,y,-267.5),at(10.32,y,-255.74),.048,y>1?'ochre':'ti');
    // Gas handling cart with head guards, fill couplings and service manifold.
    box(at(16.54,.17,-265.1),[1.48,.34,1.68],'iron');
    for(const a of signs) {
      const x=16.54+a*.352;
      cyl(at(x,.872,-265.13),.31,1.04,a<0?'cobalt':'mist',up);
      k.ball(P(...at(x,1.385,-265.13)),[.62,.43,.62],a<0?'cobalt':'mist');
      for(const t of [.49,.664,1.213,1.34]) cyl(at(x,t,-265.13),.324,.052,'silver',up);
      cyl(at(x,1.64,-265.13),.112,.21,'gold',up);
      cyl(at(x,1.76,-265.13),.146,.078,'oxide',up);
      pipe(at(x,1.7,-265.13),at(x+.15,1.7,-264.78),.043,'copper');
      pipe(at(x+.15,1.7,-264.78),at(x+.15,.58,-264.68),.043,'black');
      pipe(at(16.54+.68*a,.24,-265.73),at(16.54+.68*a,1.92,-265.73),.038,'ochre');
    }
    pipe(at(15.86,1.92,-265.73),at(17.22,1.92,-265.73),.038,'ochre');
    // A canted bank of guarded switches. Only status lights, no lettering.
    box(at(15.24,.11,-266.02),[.76,.22,.84],'navy');
    box(at(15.24,.55,-266.02),[.32,.82,.37],'steel');
    box(at(15.24,.31,-266.02),[.405,.21,.465],'iron');
    box(at(15.24,.78,-266.02),[.361,.18,.412],'black');
    box(at(15.24,.741,-266.02),[.38,.043,.442],'ochre');
    for(const s of signs){
      for(const l of signs) {
        cyl(at(15.24+s*.28,.22,-266.02+l*.298),.039,.019,'black',up);
        cyl(at(15.24+s*.28,.23,-266.02+l*.298),.028,.017,'ti',up);
      }
      chip(at(15.24+s*.11,.539,-266.214),[.037,.275,.021],'ti');
      cyl(at(15.24+s*.063,.59,-266.222),.04,.057,'iron');
      cyl(at(15.24+s*.063,.59,-266.25),.027,.022,'copper');
      pipe(at(15.24+s*.063,.59,-266.263),at(15.24+s*.067,.504,-266.32),.019,'black');
      pipe(at(15.24+s*.067,.504,-266.32),at(15.24+s*.083,.339,-266.316),.019,'black');
      pipe(at(15.24+s*.083,.339,-266.316),at(15.24+s*.084,.307,-266.242),.019,'black');
    }
    box(at(15.24,1.01,-266.02),[.68,.51,.39],0xd49535,[-.28,0,0]);
    box(at(15.24,1.088,-266.21),[.62,.381,.074],'iron',[-.28,0,0]);
    box(at(15.15,1.12,-266.248),[.347,.207,.048],'glass',[-.28,0,0]);
    for(let j=0;j<5;j++) {
      const y=1.065+j*.031;
      chip(at(15.079+j*.013,y,-266.267-(y-1.12)*.28),[.161+j*.026,.013,.017],
        j===0?'amber':'aqua',[-.28,0,0],.53);
    }
    for(let q=0;q<3;q++) {
      const h=1.016+q*.089;
      cyl(at(15.418,h,-266.244-(h-1.12)*.28),.037,.066,'ti',[-.28,0,0]);
      cyl(at(15.418,h,-266.274-(h-1.12)*.28),.029,.026,q===1?'red':'ice',[-.28,0,0],.68);
    }
    for(const s of signs)pipe(at(15.24+s*.29,.879,-266.141),at(15.24+s*.29,1.269,-266.259),.018,'silver');
    for(const s of signs) {
      box(at(15.24+s*.344,1.037,-266.037),[.032,.469,.286],'iron',[-.28,0,0]);
      for(let j=0;j<7;j++) {
        chip(at(15.24+s*.361,.91+j*.041,-266.04-.012*j),[.012,.021,.175],
          j===6?'copper':'black',[-.28,0,0]);
      }
      for(let l=0;l<2;l++) {
        const h=.932+l*.311;
        cyl(at(15.24+s*.249,h,-266.262-(h-1.115)*.28),.014,.018,'iron',[-.28,0,0]);
        cyl(at(15.24+s*.249,h,-266.274-(h-1.115)*.28),.009,.011,'silver',[-.28,0,0]);
      }
    }
    // Umbilical and a short safety line to the magnetic heel point.
    const wire=[[15.25,.93,-265.81],[15.37,.78,-265.62],[15.42,.44,-265.56],[15.57,.19,-265.54],
      [15.69,.112,-265.56],[15.93,.108,-265.59],[16.07,.22,-265.55],[16.1,.48,-265.41]];
    for(let j=1;j<wire.length;j++)pipe(at(...wire[j-1]),at(...wire[j]),.022,'black');
    for(let j=0;j<3;j++) {
      const r=.26+j*.041;
      k.ring(P(...at(15.59,.025,-264.82)),r,.021,j===1?'oxide':'ochre',up);
    }
    const crewPos=at(14.45,0,-266);
    k.crew(P(...crewPos),[0,S*d*.26,0],1);
    pipe(at(14.55,1.1,-265.66),at(14.73,.65,-265.27),.016,'ochre');
    pipe(at(14.73,.65,-265.27),at(14.73,.19,-265.17),.016,'ochre');
    cyl(at(14.73,.088,-265.17),.074,.176,'steel',up);
    if(d===1) {
      k.crew(P(...at(14.24,0,-262.76)),[0,-S*2.11,0],1.018);
      k.drone(P(...at(15.96,0,-261.91)),[0,-S*.28,0],.79);
      k.crew(P(...at(16.43,0,-260.26)),[0,S*.36,0],.959);
    } else {
      k.crew(P(...at(11.45,0,-259.27)),[0,-S*1.17,0],.987);
    }
  }
}


