import { ImageLoader } from 'three'
import { label, random } from './parts'
import { rect, txt, ink, mincho, white, orange, type Page } from './stationArt'

function paper(c: Page) {
  const rand = random(207)
  const v = c.createLinearGradient(0,40,792,0)
  for (let i = 0; i <= 31; i++) v.addColorStop(i/31, i%7 === 0 ? '#ffffff1b' : '#2818050c')
  c.fillStyle = v
  c.fillRect(0,0,800,1100)
  for (let i = 0; i < 7000; i++) {
    rect(c, i%3 === 0 ? '#ffffff35' : '#301a1018',rand()*790,rand()*1100,rand()*2+1,1)
  }
}

function vertical(c: Page, str: string, x: number, y: number, size: number, color: string) {
  Array.from(str).forEach((ch,i) => txt(c,ch,x,y+i*size*1.12,size,color,700,mincho))
}

function fareMap() {
  return label(800, 1100, c => {
    const blue = '#172f54'
    rect(c, white, 0, 0, 800, 1100)
    rect(c, blue, 0, 0, 800, 94)
    txt(c,'首都圏  鉄道路線図',238,49,44,white)
    txt(c,'Tokyo Railway Network',615,48,26,white)
    const lines = [
      [orange, 0, 380, 420,380, 492,452, 642,452, 687,407, 687,256],
      ['#f8bf04', 0, 394, 412,394, 484,466, 760,466, 800,426],
      ['#569ecb', 555,100,555,194, 662,301,662,716,780,834,780,931],
      ['#57a347', 368,370,368,602,461,695,648,695,648,306,539,197,442,197,368,271,368,370],
      ['#e34842',800,250,734,250,585,399,505,399,473,367,301,367,280,388,280,597],
      ['#19549d', 0, 725,155,725,326,554,504,554,615,443,615,223,727,111],
      ['#be5199',0,809,138,809,301,646,457,646,740,363,800,363],
      ['#8856b3',260,922,260,867,557,570,675,570,769,664,800,664],
      ['#066961',162,94,162,155,700,693,700,926],
      ['#ec8121',0,288,260,288,443,105],
      ['#66ac96',0,553,211,553,531,233,800,233],
      ['#9e493b',112,96,112,505,0,617],
      ['#ddba83',56,925,220,761,493,761,619,887,800,887],
      ['#2486a5',0,199,268,199,382,313,610,313,800,123],
    ] as const
    for (const [color, ...points] of lines) {
      c.beginPath()
      c.moveTo(points[0],points[1])
      for (let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1])
      c.strokeStyle=color
      c.lineWidth=8
      c.stroke()
      for(let i=2;i<points.length;i+=2) {
        const x=points[i-2], y=points[i-1], dx=points[i]-x, dy=points[i+1]-y
        const n=Math.ceil(Math.hypot(dx,dy)/50)
        for(let j=0;j<n;j++) {
          const px=x+dx*j/n, py=y+dy*j/n
          rect(c,ink,px-6,py-6,12,12,5)
          rect(c,white,px-4,py-4,8,8,4)
        }
      }
    }
    const names: [string,number,number][] = [
      ['新宿',368,393],['渋谷',395,642],['中野',268,379],['吉祥寺',84,378],['秋葉原',665,451],
      ['東京',662,576],['池袋',404,236],['上野',650,288],['品川',611,697],['原宿',367,569],
      ['横浜',292,826],['大崎',497,696],['飯田橋',541,397],['大塚',474,195],['阿佐ケ谷',144,381],
    ]
    for (const [name,x,y] of names) {
      rect(c,white,x-37,y-16,74,30,3)
      txt(c,name,x,y,18)
    }
    rect(c,'#d1212c',158,302,118,49,9)
    txt(c,'高円寺',217,326,31,white)
    rect(c,'#d1212c',211,339,12,45)
    rect(c, blue, 0, 935, 800, 165)
    txt(c,'中央線  快速',173,991,36,white)
    txt(c,'のりかえ案内    Transfer Guide',536,989,28,white)
    txt(c,'中央・総武線（各駅停車）は１・２番線です',387,1052,24,white)
    paper(c)
  },.16)
}

function festival() {
  return label(800,1100,c => {
    const blue='#113462',red='#eb4417'
    rect(c,'#f9e9ce',0,0,800,1100)
    for(const x of [87,226,350,462,591,735]) {
      const y = 230+70*Math.sin(x*2)
      rect(c,blue,x-6,0,12,y)
      rect(c,ink,x-48,y-137,96,279)
      rect(c,red,x-61,y-116,122,234,53)
      for(let i=-8;i<=8;i++) rect(c,'#712a224c',x-51,y+i*13,102,3)
      vertical(c,'高円寺',x,y-52,45,'#ffebc5')
    }
    txt(c,'TOKYO  KOENJI  AWA-ODORI',400,442,38,blue)
    txt(c,'東京 高円寺',400,565,121,blue,700,mincho)
    txt(c,'阿波おどり',400,731,141,red,700,mincho)
    rect(c,blue,0,843,800,257)
    txt(c,'8.29 土  ‒  30 日',400,931,85,white)
    txt(c,'午後５時から８時　高円寺駅周辺',400,1028,34,white)
    paper(c)
  },.11)
}

export async function posters() {
  const loader = new ImageLoader().setPath(import.meta.env.BASE_URL + 'station/')
  const [fuji, ramen] = await Promise.all([loader.loadAsync('train.webp'), loader.loadAsync('ramen.webp')])
  const journey = label(800,1100,c => {
    rect(c,'#f9f4e9',0,0,800,1100)
    c.drawImage(fuji,0,0,800,544)
    txt(c,'旅は、つづく。',342,102,74,white,600,mincho)
    txt(c,'あの頃の、あの列車。',351,655,62,'#142444',700,mincho)
    txt(c,'写真でめぐる   0 系新幹線の記憶',339,754,38,'#112243')
    rect(c,orange,67,804,665,4)
    txt(c,'鉄道写真展',200,880,48)
    txt(c,'中央ギャラリー  企画展示室',563,875,26)
    txt(c,'10:00–18:00   月曜休館   入場無料',396,956,34)
    txt(c,'R A I L W A Y   P H O T O   E X H I B I T I O N',396,1040,26,'#1c5889')
    paper(c)
  },.14)
  const noodles = label(800,1100,c => {
    rect(c,'#241c1b',0,0,800,1100)
    c.drawImage(ramen,-237,229,1333,751)
    const v=c.createLinearGradient(0,90,0,1000)
    v.addColorStop(.14,'#241c1b')
    v.addColorStop(.36,'#241c1b00')
    v.addColorStop(.77,'#241c1b00')
    v.addColorStop(.98,'#241c1b')
    c.fillStyle=v
    c.fillRect(0,90,800,910)
    txt(c,'最後の一滴まで。',402,153,88,white,700,mincho)
    rect(c,'#c32815',639,323,98,435)
    vertical(c,'旨辛味噌',687,425,64,white)
    txt(c,'麺処　杉の家',329,924,78,white,700,mincho)
    txt(c,'高円寺駅南口より徒歩１分',311,1028,34,white)
    txt(c,'年中無休',670,1028,30,'#ffc756')
    paper(c)
  },.13)
  return [journey,noodles,festival(),fareMap()]
}
