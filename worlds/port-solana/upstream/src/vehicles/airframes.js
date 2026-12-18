// Airframe dimensions are full span, fuselage length and canopy height above
// deployed feet, in metres. Fairing radius and lift stations are real dimensions.
//                         span  len    ht   beam  sill  deck  seatZ  kg   m/s acc   cabin rear/front (fraction of half length)  lift pairs [z,x,r,y]
const packages={
 skimmer:['Sirocco K7',    5.68, 5.96, 1.526,2.08, .798,.237,.238, 1320, 94,19, -.618,.746, [[-.482,1.684,.797,.671]], [0xf0792d,0xc33d26,0x177380,0xd9dfdc,0x384558]],
 family_pod:['Cala V',     5.58, 4.76, 2.06, 2.22,1.08, .39, .59, 1820, 63,12, -.82,.863,[[-1.42,2.033,.757,1.26],[1.40,2.033,.757,1.045]], [0x8dbaae,0xe5e2d7,0x365766,0x7897b1,0xc55136]],
 cruiser:['Ione Sable',    4.14, 7.68, 1.99, 2.39,1.05, .39, .79, 2460, 86,16, -.76,.747,[[-1.756,1.233,.452,.808],[1.375,1.203,.373,.809]], [0x202d3d,0xc3a27c,0xe4e3da,0x472933,0x636563]],
 air_taxi:['Relay 18',     6.28, 5.78, 2.28, 2.34,1.15, .41, .93, 2150, 66,13, -.78,.89, [[-2.06,1.781,.827,2.138],[0,2.187,.953,2.394],[2.06,1.781,.827,2.138]], [0xf1a934,0xf0ac38,0xf5bc42]],
 hauler:['Gantry H8',      8.04, 9.52, 4.54, 2.86,2.51,1.637,3.09,8200, 49, 8, .355,.967,[[-3.531,2.864,1.156,3.97],[-1.176,2.864,1.156,3.97],[1.176,2.864,1.156,3.97],[3.531,2.864,1.156,3.97]], [0xb65832,0xc2bbae,0x4d716b]],
 air_bus:['Lumen Arc',     11.76,14.42, 3.04, 3.29,1.54, .62, 4.75,9200, 55, 9, -.893,.911,[[-4.07,2.195,.643,1.51],[-4.274,3.609,.69,1.51],[-4.471,5.084,.707,1.51]], [0xeceae0,0xcbd7d9]],
 medevac:['Vigil M3',      7.72, 7.40, 2.74, 2.61,1.42, .53, 1.83,3400, 82,16, -.191,.929,[[.242,2.438,1.215,1.339]], [0xe8e9e2]],
 interceptor:['Meridian Interceptor',6.90,6.83,1.81,1.91, .985,.366,.509,1570,109,23,-.48,.713,[[-.788,1.483,.485,.839]], [0x192e36]],
 hover_pod:['Step One',    1.77, 2.81, 1.93, 1.77, .89, .301,.09, 463, 12,5.1,-.882,.861,[],[0xd6d8cb,0x638e97,0xe7bc73,0x676c73]],
 bike:['Lark',             1.21, 2.97, 1.25, .65, .763,.32,-.19, 216, 79,21, -.12,.78,[],[0xe56132,0xa2bac6,0x1b3146]],
 courier:['Parcel 04',     1.82, 1.61, .81, .774,.47,.175,0,38,39,14,-.32,.6,[[-.414,.605,.305,.58],[.414,.605,.305,.58]],[0xf3bc41,0xd8ddd3]],
 observer:['Meridian Eye', 1.13, 1.04,.796, .89,.43,.13,0,21,53,22,-.44,.6,[],[0xe2ede9]],
 heavy_lift:['Port Atlas',4.36,4.41,2.09,1.864,1.11,.239,0,1130,40,10,-.49,.48,[[-1.19,1.46,.72,1.67],[1.19,1.46,.72,1.67]],[0xb87334,0xd1cec3]],
 maglev:['Spine Express',  3.34,18.0, 3.60, 3.34,1.59,.24,6.48,21000,93,5,-.96,.97,[],[0xd8d9d0]]
};
export const skyFleet={};
export const legacyAlias={sedan:'family_pod',compact:'hover_pod',taxi:'air_taxi',police:'interceptor',suv:'family_pod',pickup:'hauler',
 sports:'skimmer',muscle:'cruiser',supercar:'skimmer',van:'hauler',bus:'air_bus',motorbike:'bike',boat_speed:'cruiser',helicopter:'interceptor',
 sport_skimmer:'skimmer',luxury_cruiser:'cruiser',cargo_hauler:'hauler',meridian_interceptor:'interceptor',antigrav_bike:'bike',
 drone_courier:'courier',drone_observer:'observer',drone_heavy:'heavy_lift',pod:'hover_pod'};
for(const [type,a] of Object.entries(packages)){
 const [name,width,length,height,beam,hip,floor,seatZ,mass,vmax,accel,aft,bow,fans,colors]=a;
 const bike=type==='bike',bus=type==='air_bus',rail=type==='maglev',groundPod=type==='hover_pod';
 const drone=['courier','observer','heavy_lift'].includes(type);
 const w=width/2,l=length/2,B=beam/2;
 // These are centres of the gimbals, not the exit planes.
 const engines=type==='skimmer'?[[0,.622,-2.718,.281]]:type==='interceptor'?
   [[-.635,.764,-3.124,.322],[.635,.764,-3.124,.322]]:bike?[-1,1].map(k=>[B*k*.53,.568,-l*.932,.084]):[];
 const tilt=type==='family_pod'?1.301:0;
 const fx=fans.length?fans.map(([z,x,r,y])=>[-1,1].map(k=>[k*x,y-r*.243,z,r])).flat():
   rail?[]:bike?[[0,.33,.897,.395],[0,.33,-.81,.44]]:groundPod?[[0,.311,.63,.61],[0,.311,-.63,.61]]:[[0,.174,0,.374]];
 skyFleet[type]={name,type,width,length,height,w,l,B,hip,floor,seatZ,mass,vmax,accel,fans,colors,engines,fx,tilt,
   aft:aft*l,bow:bow*l,bike,bus,rail,drone,groundPod,air:true,flying:!rail,
   rescue:type==='medevac',seatX:bike||drone?0:groundPod?.316:Math.min(.53,B*.421),seatY:bike?.789:floor+(hip-floor)*.518,
   front:l*.68,rear:-l*.61,track:B*.72,base:l*1.29,r:0,halogen:false,ratios:[vmax]};
}
export const types=Object.keys(skyFleet).filter(t=>t!=='maglev');
