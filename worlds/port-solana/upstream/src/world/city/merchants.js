// Six independent traders share space below the station sign on the
// existing 2048 atlas. Each mark is a ring of sliced fruit or petals.
const shops=[
 ['GLASS ORCHARD','CITRUS  /  COLD PRESS','#722f2c','#ffbf6d',6],
 ['MICA ROAST','BAY COFFEE  /  SMALL BATCH','#38251c','#f1a154',3],
 ['CIRRUS','ICE  /  MINERAL WATER','#133743','#64e4dd',5],
 ['SUN MILK','NECTAR  /  DAWN BLEND','#dc6e2e','#fff1bd',10],
 ['BLOOM BAR','FLOWER TEA  /  DAILY CUT','#673946','#ffcec9',7],
 ['LAST RAIN','INFUSIONS  /  RAIN HARVEST','#284841','#c6df8e',4]
]
export function merchants(ctx){
 for(const [i,[name,product,base,ink,count]] of shops.entries()){
  ctx.save();ctx.translate(i%3*504,1728+Math.floor(i/3)*160)
  ctx.fillStyle=base;ctx.fillRect(0,0,504,160)
  ctx.strokeStyle=ink;ctx.lineWidth=2.5;ctx.strokeRect(6,6,492,148)
  ctx.save();ctx.translate(82,80)
  ctx.fillStyle=ink
  const w=Math.PI*2/count
  for(let j=0;j<count;j++){
   ctx.rotate(w);ctx.beginPath();ctx.moveTo(11,0)
   ctx.bezierCurveTo(17,-45/count,47,-92/count,53,0)
   ctx.bezierCurveTo(47,92/count,17,45/count,11,0);ctx.fill()
  }
  ctx.beginPath();ctx.arc(0,0,59,0,Math.PI*2);ctx.stroke()
  ctx.restore()
  ctx.fillStyle='#fff5d9';ctx.font='700 47px Arial';ctx.textBaseline='middle';ctx.textAlign='center'
  ctx.letterSpacing='1px';ctx.fillText(name,318,64,321)
  ctx.fillStyle=ink;ctx.font='bold 19px Arial';ctx.letterSpacing='2px';ctx.fillText(product,318,111,319)
  ctx.restore()
 }
}
