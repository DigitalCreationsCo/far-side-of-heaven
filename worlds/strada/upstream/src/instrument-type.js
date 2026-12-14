// Officina. Centreline drawings for the backlit legends and etched indices.
// All ordinates refer to a 100-unit cap. A number occupies the same advance
// through a gear change, including the '1', so it never wobbles sideways.
const drawings={
  0:[65,'M32.5 0 C55 0 62 12 62 34 L62 66 C62 88 55 100 32.5 100 C10 100 3 88 3 66 L3 34 C3 12 10 0 32.5 0 Z'],
  1:[65,'M8 22 L37 1 L40 1 L40 100'],
  2:[65,'M3 27 C4 8 15 0 33 0 C53 0 61 10 61 25 C61 37 56 44 43 54 L10 82 C5 86 4 91 4 97 L4 99 L64 99'],
  3:[65,'M3 1 L59 1 L59 4 L26 43 L35 43 C53 43 62 52 62 70 C62 90 53 100 32 100 C13 100 3 92 2 76'],
  4:[65,'M41 0 L2 67 L2 70 L68 70 M52 36 L52 100'],
  5:[65,'M60 1 L9 1 L6 49 C13 42 21 39 33 39 C53 39 62 47 62 69 C62 90 53 100 33 100 C14 100 4 93 3 78'],
  6:[65,'M60 21 C58 7 49 0 33 0 C11 0 3 12 3 39 L3 66 C3 90 12 100 33 100 C53 100 62 90 62 69 C62 49 52 40 34 40 C17 40 9 46 3 58'],
  7:[65,'M2 1 L63 1 L63 4 L21 100'],
  8:[65,'M33 46 C53 46 62 56 62 73 C62 92 51 100 33 100 C13 100 3 92 3 73 C3 56 13 46 33 46 Z M33 46 C51 46 59 38 59 23 C59 7 50 0 33 0 C14 0 6 7 6 23 C6 38 15 46 33 46 Z'],
  9:[65,'M5 79 C7 93 16 100 32 100 C54 100 62 88 62 61 L62 34 C62 10 53 0 32 0 C12 0 3 10 3 31 C3 51 13 60 31 60 C48 60 56 54 62 42'],
  A:[73,'M0 100 L35 0 L38 0 L73 100 M12 70 L61 70'],
  B:[65,'M3 1 L3 99 L35 99 C55 99 63 91 63 73 C63 56 54 48 36 48 L3 48 M36 48 C52 48 60 40 60 24 C60 9 51 1 36 1 L3 1'],
  C:[67,'M64 28 C62 9 52 0 34 0 C14 0 3 10 3 36 L3 64 C3 89 13 100 34 100 C53 100 62 92 64 72'],
  D:[69,'M3 1 L3 99 L31 99 C55 99 66 88 66 62 L66 38 C66 12 55 1 31 1 Z'],
  E:[58,'M58 1 L3 1 L3 99 L58 99 M3 48 L53 48'],
  F:[58,'M58 1 L3 1 L3 100 M3 48 L50 48'],
  G:[69,'M64 26 C62 9 52 0 34 0 C14 0 3 11 3 37 L3 63 C3 89 13 100 34 100 C56 100 65 88 65 67 L65 54 L35 54'],
  H:[69,'M3 0 L3 100 M3 48 L66 48 M66 0 L66 100'],
  I:[10,'M5 0 L5 100'],
  J:[53,'M0 79 C3 95 11 100 23 100 C42 100 50 90 50 71 L50 0'],
  K:[68,'M3 0 L3 100 M65 0 L3 67 M29 39 L68 100'],
  L:[57,'M3 0 L3 99 L57 99'],
  M:[87,'M3 100 L3 1 L6 1 L43 74 L44 74 L81 1 L84 1 L84 100'],
  N:[70,'M3 100 L3 0 L5 0 L65 100 L67 100 L67 0'],
  O:[69,'M34 0 C57 0 66 11 66 36 L66 64 C66 89 57 100 34 100 C12 100 3 89 3 64 L3 36 C3 11 12 0 34 0 Z'],
  P:[65,'M3 100 L3 1 L33 1 C53 1 62 9 62 30 C62 50 53 59 33 59 L3 59'],
  Q:[70,'M34 0 C57 0 66 11 66 36 L66 64 C66 89 57 100 34 100 C12 100 3 89 3 64 L3 36 C3 11 12 0 34 0 Z M43 76 L72 104'],
  R:[67,'M3 100 L3 1 L33 1 C53 1 62 9 62 29 C62 48 53 56 33 56 L3 56 M36 56 L66 100'],
  S:[64,'M60 19 C54 5 45 0 31 0 C13 0 4 8 4 24 C4 39 11 44 32 49 C54 54 61 59 61 74 C61 92 51 100 32 100 C14 100 6 94 1 81'],
  T:[67,'M0 1 L67 1 M33.5 1 L33.5 100'],
  U:[68,'M3 0 L3 67 C3 89 13 100 34 100 C55 100 65 89 65 67 L65 0'],
  V:[70,'M0 0 L34 100 L36 100 L70 0'],
  W:[100,'M0 0 L23 100 L25 100 L49 8 L51 8 L75 100 L77 100 L100 0'],
  X:[68,'M1 0 L67 100 M67 0 L1 100'],
  Y:[68,'M0 0 L34 56 L68 0 M34 56 L34 100'],
  Z:[63,'M1 1 L61 1 L61 4 L2 96 L2 99 L62 99'],
  '°':[35,'M17 0 C38 0 38 31 17 31 C-4 31 -4 0 17 0 Z'],
  '%':[87,'M17 0 C38 0 38 35 17 35 C-4 35 -4 0 17 0 Z M70 65 C91 65 91 100 70 100 C49 100 49 65 70 65 Z M9 100 L78 0'],
  '.':[12,'M6 85 L6 100'],':':[12,'M6 24 L6 39 M6 75 L6 90'],
  "'":[14,'M10 0 L5 26'],'/':[42,'M0 108 L42 -8'],
  '+':[60,'M0 50 L60 50 M30 20 L30 80'],'-':[53,'M0 52 L53 52'],
  '!':[13,'M6 0 L6 69 M6 86 L6 100'],
  '(':[26,'M24 -7 C7 10 3 29 3 50 C3 71 7 90 24 107'],
  ')':[26,'M2 -7 C19 10 23 29 23 50 C23 71 19 90 2 107'],
  '×':[57,'M3 29 L54 80 M54 29 L3 80'],
  ' ':[28,'']
}
const normalize=value=>String(value).toUpperCase().replace(/[–−]/g,'-').replace(/’/g,"'")
const glyph=key=>drawings[key]??drawings[' ']
export function measureLegend(str,tracking=27){
  const text=normalize(str)
  let length=0
  for(let i=0;i<text.length;i++)length+=glyph(text[i])[0]+(i?tracking:0)
  return length
}
// Keep the independent layout exporter's editable labels. On the dashboard
// each path is parsed just once, then reused at the current optical size.
export function label(c,txt,x,y,size,color='#f4f3ec',weight=500,align='center',style='',limit=999){
  const italic=String(weight).startsWith('italic')||style==='race'
  const bold=parseInt(String(weight).replace('italic ',''),10)||500
  const stroke=8.5+(bold-400)*.017+(size<20?1:0)
  const tracking=style==='wide'?46:style==='race'?22:size<24?30:26
  const scale=size*(style==='race'?.718:.699)/100
  const cap=normalize(txt)
  const advance=measureLegend(cap,tracking)
  const shear=italic?.151:0
  const breadth=Math.min(scale,limit/(advance+stroke+shear*100))
  if(typeof Path2D==='undefined'||typeof c.transform!=='function'){
    // The headless Blender studio exporter records the *nominal* face size.
    c.textAlign=align;c.textBaseline='middle'
    c.font=(italic?'italic ':'')+bold+' '+size+'px Officina'
    c.fillStyle=color;c.fillText(String(txt),x,y,limit)
    return
  }
  c.save()
  const origin=align==='center'?-advance*.5:align==='right'?-advance-stroke*.5:stroke*.5
  c.translate(x,y)
  c.transform(breadth,0,-shear*breadth,scale,0,0)
  c.translate(origin,-50)
  c.lineCap='butt'
  c.lineJoin='round'
  c.strokeStyle=color
  c.lineWidth=stroke
  for(let i=0;i<cap.length;i++){
    const mark=glyph(cap[i])
    if(mark[1])c.stroke(mark[2]??=new Path2D(mark[1]))
    c.translate(mark[0]+tracking,0)
  }
  c.restore()
}
