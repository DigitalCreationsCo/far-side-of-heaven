// Coordinates are survey control points. Shared endpoints become intersections,
// intermediate handles only change a road's shape. Arterials keep their names
// and have separate directional lane sets through the district boundaries.
const {hypot,ceil,abs}=Math
function curve(a,b,via){
 const pts=[[a.x,a.z],...via,[b.x,b.z]],out=[]
 for(let j=1;j<pts.length;j++){
  const p=pts[j-2]||pts[j-1],q=pts[j-1],r=pts[j],s=pts[j+1]||r
  const dist=(u,v)=>hypot(u[0]-v[0],u[1]-v[1])
  const L=dist(q,r),N=ceil(L/12)
  const tangent=(u,v,k)=>(v[k]-u[k])*L/(dist(u,v)||1)
  for(let i=0;i<N;i++){
   const t=i/N,h=t*t*(3-2*t)
   const axis=k=>q[k]*(1-h)+r[k]*h+t*(1-t)*((1-t)*tangent(p,r,k)-t*tangent(q,s,k))
   out.push([axis(0),a.y,axis(1)])
  }
 }
 out.push([b.x,b.y,b.z])
 return out
}
export function districts({junction,street,lot}){
 const at=p=>Array.isArray(p)?junction(...p):p
 const road=(name,kind='street',opts={})=>(A,B,...via)=>{
  const a=at(A),b=at(B)
  return street(a,b,name,kind,via.length?{...opts,points:curve(a,b,via)}:opts)
 }
 const line=(fn,...controls)=>controls.slice(1).map((to,i)=>fn(controls[i],to))
 const av=name=>road(name,'avenue')
 const st=name=>road(name)
 const cargo=name=>road(name,'service',{walk:2.55})
 const local=name=>road(name,'street',{suburb:true,walk:2.65,park:false})
 const routes=[[-700,-1440],[-700,1330]],ramps=[[-700,-500],[-700,950]]
 const crossings=[-1440,-1210,-889,-500,-125,125,470,700,950,1330]
 const west=[[-790,-1440],[-783,-1210],[-806,-889],[-790,-500],[-803,-308],[-811,-125],[-788,125],[-779,289],[-796,470],[-805,700],[-790,950],[-781,1152],[-790,1330]]
 const east=[[-620,-1440],[-606,-1210],[-627,-889],[-620,-760],[-620,-665],[-620,-580],[-620,-500],[-617,-410],[-611,-322],[-608,-223],[-605,-125],[-605,-40],[-611,48],[-620,125],[-620,277],[-611,470],[-585,700],[-620,950],[-599,1132],[-620,1330]]
 const byZ=(r,z)=>r.find(p=>p[1]===z)
 const names=['Kestrel Blvd','Crosswind St','Harbor Blvd','Coral Gate Blvd','Calle Marisol','Saffron St','Grove St','Sunray Blvd','Sabal St','Indigo Blvd']
 for(let i=0;i<crossings.length;i++){
  const z=crossings[i],k=i===0||i===9||i===2||i===3||i===4||i===7?'avenue':'street'
  const cross=road(names[i],k,{park:false}),a=byZ(west,z),b=byZ(east,z)
  const mid=[...routes,...ramps].find(p=>p[1]===z)
  if(mid)line(cross,a,mid,b)
  else cross(a,b)
 }
 line(av('Ibis Ave'),...west)
 line(av('Jacaranda Ave'),...east)

 // Port Solana. A customs ring, two truck gates, closed warehouse access
 // lanes and independent quay aprons leave the secure yards uninterrupted.
 const quay=road('Cutter Quay','avenue',{district:'port'})
 const apron=line(quay,[425,-1440],[425,-1110],[425,-1000],[425,-760])
 lot('port','landmark',{edge:apron[0],side:'left'},14,318,107,{label:'cruise'})
 lot('port','container_yard',{edge:apron[1],side:'left'},10,99,107)
 for(const [lo,hi] of [[11,113],[135,225]])lot('port','container_yard',{edge:apron[2],side:'left'},lo,hi,107)
 const ring=road('Customs Loop','street',{park:false,district:'port'})
 line(ring,[-620,-1440],[-322,-1440],[26,-1440],[425,-1440])
 line(ring,[-322,-1440],[-322,-1210],[-322,-1000],[-322,-889],[-322,-760])
 const dock=line(cargo('Harbor Gate Rd'),[-322,-1000],[26,-1000],[185,-1000],[425,-1000])
 const gantry=cargo('Tern Gate Rd')([26,-1440],[26,-1000])
 const westApron=cargo('Osprey Yard')([-322,-1210],[-186,-1210])
 const container=(edge,side,lo,hi,depth)=>lot('port','container_yard',{edge,side},lo,hi,depth)
 container(gantry,'left',16,215,220)
 container(gantry,'left',222,426,220)
 container(gantry,'right',18,426,179)
 for(const [lo,hi] of [[17,158],[167,314]])lot('port','warehouse',{edge:apron[0],side:'right'},lo,hi,139)
 lot('port','warehouse',{edge:apron[1],side:'right'},12,97,139)
 for(const side of ['left','right'])lot('port','warehouse',{edge:westApron,side},13,131,176)
 container(dock[0],'right',14,338,203)
 container(dock[2],'right',10,223,205)
 const gate=cargo('Tide Gate')([185,-1000],[185,-760])
 lot('port','warehouse',{edge:gate,side:'right'},14,222,133)
 line(av('Harbor Blvd'),[-627,-889],[-469,-889],[-322,-889])
 line(st('Crosswind St'),[-606,-1210],[-451,-1210],[-322,-1210])
 st('Scupper Rd')([-451,-1210],[-469,-889],[-422,-1102],[-459,-997])
 st('Keel Close')([-451,-1210],[-523,-1366],[-448,-1314])
 cargo('Intermodal Way')([-469,-889],[-459,-760])
 const rail=[
  [[-348,284],[-348,690],[-346,755],[-327,799],[-290,821],[-190,822]],
  [[-600,350],[-438,350],[-402,355],[-371,375],[-348,421]],
  [[-348,468],[-352,502],[-372,539],[-408,558],[-486,558]],
  [[-348,607],[-335,646],[-312,667],[-257,678],[-138,678]]
 ]

 // The old market was laid out in narrow shop blocks. Two diagonal tram
 // boulevards interrupt the short lanes, with stepped alleys behind the shops.
 const rz=[-760,-665,-580,-500,-410,-322,-223,-125,-40,48,125]
 const palms=[
  [-620,-550,-459,-389,-322,-206,-111,0],
  [-620,-508,-421,-347,-280,-179,-85,0],
  [-620,-470,-387,-304,-238,-146,-68,0],
  [-620,-435,-351,-267,-202,-110,-53,0],
  [-617,-391,-311,-225,-159,-81,0],
  [-611,-353,-272,-188,-119,-60,0],
  [-608,-307,-254,-200,-70,0],
  [-605,-262,-200,-103,0],
  [-605,-224,-132,-61,0],
  [-611,-185,-98,0],
  [-620,-150,-63,0]
 ].map((xs,j)=>xs.map(x=>[x,rz[j]]))
 const extra=[
  [],[[-565,-665]],[[-543,-580]],[[-522,-500]],[[-522,-410],[-457,-410]],
  [[-522,-322],[-438,-322]],[[-522,-223],[-435,-223],[-370,-223]],
  [[-522,-125],[-435,-125],[-369,-125]],[[-525,-40],[-441,-40],[-366,-40],[-296,-40]],
  [[-531,48],[-451,48],[-371,48],[-290,48]],[[-537,125],[-457,125],[-375,125],[-292,125],[-216,125]]
 ]
 const rowNames=['Port Line Rd','Manila St','Camellia St','Coral Gate Blvd','Matador St','Luna St','Cordoba St','Calle Marisol','Plata St','Orchid St','Saffron St']
 for(let j=0;j<rz.length;j++){
  const row=[palms[j][0],...extra[j],...palms[j].slice(1)]
  if(!j)row.push([185,-760],[425,-760])
  if(j===5)row.splice(row.findIndex(p=>p[0]===-188),1,[-200,-322])
  line([0,3,7].includes(j)?av(rowNames[j]):st(rowNames[j]),...row)
 }
 const alley=name=>road(name,'alley',{park:false})
 line(av('Avenida Naranja'),...palms.map(r=>r[1]))
 line(av('Alameda Ave'),...palms.slice(0,5).map(r=>r[4]),[-119,-322],[-70,-223])
 line(alley('Mango Alley'),...palms.slice(0,6).map(r=>r[2]))
 line(st('Sol Way'),...palms.slice(0,5).map(r=>r[3]),[-200,-322],[-200,-223],[-200,-125],[-132,-40],[-98,48],[-63,125])
 line(st('Mercado Way'),[-206,-760],[-179,-665],[-146,-580],[-110,-500],[-81,-410],[-60,-322])
 line(alley('Flor Alley'),[-111,-760],[-85,-665],[-68,-580],[-53,-500])
 alley('Balsa Passage')([-254,-223],[-272,-322])
 line(st('Calusa Ave'),...extra.slice(1).map(r=>r[0]))
 line(st('Mariposa St'),...extra.slice(4).map(r=>r[1]))
 line(alley('Tamarind Ln'),...extra.slice(6).map(r=>r[2]))
 line(st('Corazon Way'),[-296,-40],[-290,48],[-292,125])
 line(st('Limón St'),[-70,-223],[-103,-125],[-61,-40])
 line(av('Solana Ave'),...rz.map(z=>[0,z]))

 // Centro's survey rotates toward the water. The eastern boulevard follows
 // the indentation of the yacht basin, then sweeps back along the park.
 const centro=[
  [[0,-760],[125,-752],[251,-746],[343,-744],[425,-760]],
  [[0,-665],[116,-655],[239,-643],[338,-634],[455,-624]],
  [[0,-500],[108,-493],[227,-486],[329,-483],[472,-500]],
  [[0,-410],[98,-401],[218,-390],[322,-381],[451,-370]],
  [[0,-322],[90,-310],[213,-284],[317,-278],[426,-268]],
  [[0,-223],[84,-211],[211,-197],[310,-188],[416,-181]],
  [[0,-125],[78,-117],[207,-109],[305,-102],[425,-125]],
  [[0,-40],[72,-29],[202,-20],[298,-11],[425,0]],
  [[0,125],[87,125],[213,125],[320,125],[464,125]]
 ]
 // Keep the port perimeter uninterrupted. Local lanes start at its gates.
 const crossNames=['','Lantern St','Coral Gate Blvd','Flagleria St','Harbour St','Sunset St','Marisol St','Citrine St','Saffron St']
 for(let j=1;j<centro.length;j++)line(j===2||j===6?av(crossNames[j]):st(crossNames[j]),...centro[j])
 const col=i=>centro.slice(1).map(r=>r[i])
 line(road('Beacon Way','street',{fwd:2,back:0}),...col(1))
 line(av('Aurora Ave'),[185,-760],...col(2))
 line(road('Arcade Way','street',{fwd:0,back:2}),...col(3))
 const bay=av('Bayfront Blvd')
 bay([425,-760],[455,-624],[435,-691])
 bay([455,-624],[472,-500],[471,-560])
 bay([472,-500],[451,-370],[467,-433])
 bay([451,-370],[426,-268],[436,-316])
 bay([426,-268],[416,-181],[417,-225])
 bay([416,-181],[425,-125])
 const marina=bay([425,-125],[425,0])
 lot('downtown','marina',{edge:marina,side:'left'},14,112,41)
 bay([425,0],[464,125],[438,61])
 // South of the expressway the parcel rhythm changes. Long sheds occupy
 // the former orange-packing yards. Rail sidings end at loading courts.
 const kiln=st('Kiln Arts Walk'),south=av('Aurora Ave')
 const plaza=south([213,125],[213,200])
 south([213,200],[213,277])
 lot('midtown','plaza',{edge:plaza,side:'left'},11,110,81)
 line(south,[213,277],[213,470],[213,700],[213,866],[186,1012])
 const southBay=av('Bayfront Blvd')
 southBay([464,125],[487,277],[481,202])
 southBay([487,277],[454,470],[482,368])
 southBay([454,470],[425,700],[426,592])
 southBay([425,700],[478,910],[451,802])
 southBay([478,910],[461,1120],[490,1016])
 southBay([461,1120],[393,1330],[415,1236])
 line(st('Amber St'),[-620,277],[-457,277],[-248,277],[-105,277],[0,277],[213,277],[339,277],[487,277])
 line(st('Grove St'),[-611,470],[-513,470],[-427,470],[-248,470],[-105,470],[0,470],[213,470],[334,470],[454,470])
 line(av('Sunray Blvd'),[-585,700],[-487,700],[-248,700],[-105,700],[0,700],[213,700],[425,700])
 const bowl=av('Arena Ave')([0,470],[0,700])
 lot('midtown','landmark',{edge:bowl,side:'left'},12,214,184,{label:'stadium'})
 line(st('Sculpture Rd'),[-457,125],[-457,277],[-513,470],[-487,700])
 line(st('Copper Rd'),[-216,125],[-248,277],[-248,470],[-248,700])
 line(kiln,[-63,125],[-105,277],[-105,470],[-105,700])
 line(av('Solana Ave'),[0,125],[0,277],[0,470])
 line(st('Workshop Row'),[320,125],[339,277],[334,470],[334,591])
 const yard=cargo('Foundry Rd')
 yard([-427,470],[-422,531])
 cargo('Trackside Rd')([-427,470],[-428,388])
 line(st('Sabal St'),[-620,950],[-491,940],[-307,945],[-106,946],[53,981],[186,1012],[325,980],[478,910])
 line(st('Indigo Blvd'),[-620,1330],[-415,1305],[-220,1311],[38,1330],[227,1330],[393,1330])
 line(st('Laurel St'),[-599,1132],[-415,1133],[-251,1112],[-34,1120],[164,1164],[313,1148],[461,1120])
 const sun=st('Sunset Park Dr')
 sun([-487,700],[-491,940],[-466,828])
 sun([-491,940],[-415,1133],[-462,1053])
 sun([-415,1133],[-415,1305],[-402,1222])
 st('Depot Lane')([-248,700],[-245,801])
 st('Bassett Ct')([-307,945],[-346,861])
 st('Porcelain Ln')([-307,945],[-251,1112],[-299,1036])
 st('Clove Ct')([-251,1112],[-220,1311],[-211,1203])
 kiln([-105,700],[-106,946])
 kiln([-106,946],[-34,1120],[-75,1044])
 line(st('Bayside Dr'),[0,700],[53,981])
 st('League Way')([213,866],[363,825],[279,844])
 st('Satin Way')([-34,1120],[38,1330],[-14,1206])
 const glen=st('Coconut Grove Dr')
 glen([186,1012],[164,1164],[175,1098])
 glen([164,1164],[227,1330],[191,1257])
 glen([325,980],[313,1148],[342,1060])
 glen([313,1148],[306,1244])

 // Canal subdivisions. Each lock has its own collector loop. Only the
 // parkway crosses every channel. Other streets turn back at the docks.
 const bend=local('Cypress Bend')
 const bridge=road('Cypress Bend','street',{suburb:true,bridge:true,walk:2.7,park:false})
 const loops=['Plover','Roseate','Curlew','Anhinga','Spoonbill','Kingfisher']
 const banks=[
  [[-1077,-1440],[-1118,-1282],[-1066,-1112]],
  [[-1066,-998],[-1138,-817],[-1178,-622]],
  [[-1178,-508],[-1145,-316],[-1077,-119.5]],
  [[-1077,-5.5],[-1014,171],[-1085,358]],
  [[-1085,472],[-1156,674],[-1111,830.5]],
  [[-1111,944.5],[-1059,1147],[-1103,1330]]
 ]
 for(let i=0;i<banks.length;i++){
  const [a,b,c]=banks[i]
  bend(a,b,[a[0]+(i%2?-3:8),a[1]+59])
  bend(b,c,[c[0]+(i%2?-10:5),c[1]-57])
  if(i)bridge(banks[i-1][2],a)
 }
 const [[a,b,c],[d,e,f],[g,h,i],[j,k,l],[m,n,o],[p,q,r]]=banks
 function loop(index,A,M,C,split,turn,exit){
  const outer=local(loops[index]+' Dr'),inner=local(loops[index]+' Ct')
  outer(A,split,[split[0]+98,split[1]-7])
  outer(split,turn,[turn[0]+23,split[1]+42])
  outer(turn,exit,[turn[0]+17,exit[1]-38])
  outer(exit,C,[exit[0]+83,exit[1]+8])
  inner(M,[(split[0]+turn[0])*.5+23,turn[1]+11],[split[0]+110,M[1]+6])
 }
 loop(0,a,b,c,[-1320,-1453],[-1457,-1303],[-1303,-1116])
 local('Seaglass Ct')([-1320,-1453],[-1320,-1368])
 local('Plumosa Ct')([-1303,-1116],[-1298,-1201])
 local('Kestrel Blvd')(a,west[0],[-940,-1425])
 local('Crosswind St')(b,[-948,-1210],[-1024,-1274])
 local('Crosswind St')([-948,-1210],west[1])
 local('Reed Ct')([-948,-1210],[-913,-1121])
 const cove=local('Mangrove Cove')
 cove(d,[-1267,-965],[-1163,-990])
 cove([-1267,-965],[-1462,-920],[-1404,-986])
 cove([-1462,-920],[-1339,-798],[-1439,-828])
 cove([-1339,-798],e)
 cove([-1339,-798],[-1433,-642],[-1381,-710])
 cove([-1433,-642],f,[-1312,-619])
 local('Oyster Ct')([-1267,-965],[-1265,-890])
 local('Shell Ct')([-1339,-798],[-1282,-702])
 const harbor=local('Harbor Dr')
 harbor(e,[-971,-847],[-1053,-808])
 harbor([-971,-847],west[2])
 harbor([-971,-847],[-920,-661],[-929,-762])
 local('Cobalt Ct')(f,[-1025,-641],[-1082,-656])
 local('Topaz Ct')(d,[-905,-970])
 loop(2,g,h,i,[-1362,-484],[-1470,-295],[-1303,-133])
 local('Fig Ct')([-1362,-484],[-1380,-401])
 local('Alder Ct')([-1303,-133],[-1311,-220])
 local('Coral Gate Pkwy')(g,[-980,-473],[-1083,-477])
 local('Coral Gate Pkwy')([-980,-473],west[3])
 const palmsDr=local('Royal Palm Dr')
 palmsDr([-980,-473],[-956,-305],[-925,-392])
 palmsDr([-956,-305],[-966,-166],[-984,-242])
 palmsDr([-966,-166],west[5])
 palmsDr(i,[-966,-166])
 local('Driftwood Ct')(h,[-1038,-321])
 local('Jade Ct')(west[4],[-868,-308])
 const lago=local('Lago Vista')
 lago(j,[-1280,24],[-1178,7])
 lago([-1280,24],[-1449,97],[-1400,17])
 lago([-1449,97],[-1361,223],[-1433,175])
 lago([-1361,223],[-1211,159],[-1286,205])
 lago([-1211,159],k,[-1098,177])
 lago([-1361,223],[-1441,340],[-1440,260])
 lago([-1441,340],[-1228,323],[-1350,357])
 lago([-1228,323],l)
 local('Calico Ct')([-1228,323],[-1198,241])
 local('Lily Ct')([-1280,24],[-1293,110])
 local('Oriole Ct')(j,[-909,40])
 local('Saffron Way')(k,west[6],[-902,164])
 local('Emerald Way')(l,west[7],[-951,308])
 loop(4,m,n,o,[-1301,499],[-1456,625],[-1317,826])
 local('Waxwing Ct')([-1301,499],[-1312,570])
 local('Ibis Ct')([-1317,826],[-1283,743])
 local('Grove St')(m,west[8],[-957,504])
 local('Sunray Pkwy')(n,[-987,683],[-1078,680])
 local('Sunray Pkwy')([-987,683],west[9],[-904,710])
 local('Blossom Ct')([-987,683],[-932,581])
 local('Basin Ct')(o,[-917,795],[-1011,815])
 const vale=local('Sunset Vale')
 vale(p,[-1290,958])
 vale([-1290,958],[-1454,1083],[-1416,978])
 vale([-1454,1083],[-1401,1282],[-1482,1180])
 vale([-1401,1282],[-1230,1312],[-1323,1316])
 vale([-1230,1312],r)
 vale([-1290,958],[-1267,1110],[-1250,1021])
 vale([-1267,1110],q,[-1164,1146])
 local('Satin Ct')([-1267,1110],[-1303,1205])
 local('Sabal Rd')(p,west[10],[-957,972])
 local('Laurel Way')(q,west[11],[-907,1102])
 local('Indigo Blvd')(r,west[12],[-929,1297])
 return {routeNodes:routes.map(at),ramps:ramps.map(at),bays:[at([472,-500]),at([425,700])],rail}
}

