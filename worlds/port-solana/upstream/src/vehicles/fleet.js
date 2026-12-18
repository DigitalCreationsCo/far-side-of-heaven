// Original chassis packages. All body and suspension stations in metres.
// Longitudinal stations run rear to front along game +Z. Track is centre-to-centre.
//       name                     W     L    H     WB   frontOH track tyre mm/%/in   gap  sill   belt nose  tail   rearGlass,rearHeader,header,cowl    inset  seatZ,seatY  kg   m/s  m/s²
const specs={
 sedan: ['Vela Mistral',          1.85,4.90,1.45,2.85,.949,1.60,[235,45,18],.031,.168,.959,.784,.945,[-1.774,-.982,.395,1.196],.164,.202,.558,1570,60,4.9],
 compact:['Arco Pica',           1.778,4.123,1.511,2.601,.825,1.548,[215,50,17],.034,.162,.927,.746,.971,[-1.947,-1.575,.421,1.143],.151,.152,.613,1190,49,4.5],
 taxi: ['Vela Mistral LX',        1.87,4.975,1.495,2.946,.962,1.633,[225,50,17],.037,.172,.978,.812,.973,[-1.777,-1.132,.408,1.218],.152,.226,.58,1670,53,4.6],
 police:['Bastion P6',            1.951,5.015,1.517,3.004,.954,1.691,[245,50,18],.037,.168,1.021,.865,1.006,[-1.784,-1.068,.349,1.203],.165,.158,.6,1950,70,6.8],
 suv: ['Maralto Cumbre',         1.972,4.915,1.783,2.911,.922,1.692,[265,50,20],.039,.229,1.116,.961,1.077,[-2.341,-1.947,.611,1.321],.129,.258,.749,2150,57,5.2],
 pickup:['Bastion Tor',           2.055,5.829,1.938,3.69,.952,1.761,[285,60,19],.04,.272,1.239,1.157,1.231,[-1.05,-.961,.597,1.297],.113,.246,.828,2380,53,4.9],
 sports:['Savina Caldera',        1.938,4.577,1.242,2.719,1.022,1.66,[265,35,19],.026,.119,.848,.576,.887,[-1.536,-.788,.528,1.39],.211,.159,.37,1430,78,8.5],
 muscle:['Talora Lancerne',       1.971,4.94,1.368,2.932,.862,1.681,[275,40,19],.032,.15,.989,.889,1.003,[-1.821,-1.085,.041,.808],.173,-.167,.477,1840,72,7.4],
 supercar:['Savina Sirocco',      2.024,4.656,1.171,2.771,1.044,1.728,[285,30,20],.024,.105,.818,.536,.857,[-1.388,-.661,.503,1.506],.238,.226,.313,1380,91,10.2],
 van:['Navo Cargo',               2.053,5.531,2.432,3.493,.999,1.794,[235,65,16],.038,.203,1.207,.918,1.229,[-2.704,-2.626,1.134,2.121],.097,1.267,.903,2450,45,3.8],
 bus:['Navo Litoral',             2.539,12.00,3.112,6.181,2.643,2.212,[305,70,22.5],.039,.253,1.235,1.196,1.214,[-5.915,-5.904,5.627,5.921],.06,4.932,1.049,12300,32,2.6],
 motorbike:['Orea 860',            .864,2.18,1.354,1.491,.341,0,[145,65,17],.028,.157,.799,.81,.86,null,0,-.14,.795,256,78,9.4],
 boat_speed:['Estela 24',         2.48,7.35,1.57,4.65,1.35,2.23,null,0,0,.77,.84,.656,null,0,.28,.81,1940,38,5.9],
 helicopter:['Oriva Kite',        2.09,9.35,3.49,2.45,3.45,1.81,null,0,0,.95,.95,.95,null,0,1.61,1.423,2060,68,6.2]
};

export const fleet={};
for(const [type,values] of Object.entries(specs)){
  const [name,width,length,height,base,frontOverhang,axleTrack,tyre,gap,floor,hip,noseY,tailY,cabin,inset,seatZ,seatY,mass,vmax,accel]=values;
  const w=width/2,l=length/2,bike=type==='motorbike',boat=type==='boat_speed',air=type==='helicopter';
  const bus=type==='bus',van=type==='van',truck=type==='pickup',suv=type==='suv',gt=type==='muscle';
  const exotic=type==='supercar',sport=type==='sports'||exotic,coupe=sport||gt;
  const r=tyre?tyre[2]*.0127+tyre[0]*tyre[1]*.00001:.34;
  const front=l-frontOverhang,rear=front-base,rearOverhang=l+rear;
  const seatX=bike?0:air ? .335:w*(bus ? .59:.473);
  const door=bus?5.547:van?1.298:cabin?Math.min(front-r-gap-.082,seatZ+(coupe ? .81:.668)):seatZ;
  const cowl=cabin?.[3]??0;
  const ratios=Array.from({length:bus?6:7},(_,i)=>vmax*(.12+.88*(i/(bus?5:6))**1.49));
  fleet[type]={name,type,width,length,height,base,frontOverhang,rearOverhang,track:axleTrack*.5,tyre,gap,floor,hip,noseY,tailY,cabin,inset,
    w,l,r,mass,vmax,accel,ratios,bike,boat,air,bus,van,truck,suv,gt,exotic,sport,coupe,front,rear,seatX,seatY,seatZ,door,
    dashToAxle:front-cowl,glazingRatio:(height-hip)/height,
    rake:cabin?Math.atan2(cowl-cabin[2],height-hip-.068)*180/Math.PI:0,
    halogen:van||type==='compact'||gt};
}

const colors=[0xe9e7df,0xd6dadb,0xe4e3da,0x171a20,0x21262b,0x10161c,0x929da3,0xa0a4a4,0x535961,
  0x373b3b,0x2c394a,0x222f4e,0x933032,0x155b75,0xab9e87,0x147a7a,0x85bdb3,0xe8cb95];
export function finish(s,random) {
  if(s.type==='police')return 0x132031;
  if(s.type==='taxi')return 0xf6b522;
  if(s.bus||s.air||s.boat)return 0xe6e9e5;
  if(s.van&&random()<.67)return 0xe3e2d8;
  if((s.coupe||s.bike)&&random()<.52)return [0xc1291c,0xe57920,0x127c96,0x22519d,0x98bf31][Math.floor(random()*5)];
  return colors[Math.floor(random()**1.24*colors.length)];
}
