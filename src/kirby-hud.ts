const glyphs:Record<string,string[]>={
 K:['10001','10010','10100','11000','10100','10010','10001'],I:['111','010','010','010','010','010','111'],R:['11110','10001','10001','11110','10100','10010','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],Y:['10001','10001','01010','00100','00100','00100','00100'],E:['11111','10000','10000','11110','10000','10000','11111'],N:['10001','11001','11001','10101','10011','10011','10001'],M:['10001','11011','10101','10101','10001','10001','10001'],'0':['01110','11011','11011','11011','11011','11011','01110'],'3':['11110','00001','00001','01110','00001','00001','11110'],'X':['10001','01010','00100','00100','00100','01010','10001']
}
export function createKirbyHud(canvas:HTMLCanvasElement) {
 canvas.width=320;canvas.height=56
 const c=canvas.getContext('2d')!;c.imageSmoothingEnabled=false
 const rect=(x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(word:string,x:number,y:number,color:string,scale=1) {
  for(const letter of word){const rows=glyphs[letter];if(!rows){x+=4*scale;continue}rows.forEach((row,yy)=>[...row].forEach((v,xx)=>{if(v==='1')rect(x+xx*scale,y+yy*scale,scale,scale,color)}));x+=(rows[0].length+1)*scale}
 }
 function panel(x:number,y:number,w:number,h:number,outer:string,inner:string) {
  rect(x+2,y,w-4,h,outer);rect(x,y+2,w,h-4,outer);rect(x+2,y+2,w-4,h-4,inner)
 }
 function portrait(x:number,y:number,size=1) {
  const dot=(xx:number,yy:number,color:string)=>rect(Math.round(x+xx*size),Math.round(y+yy*size),Math.max(1,Math.round(size)),Math.max(1,Math.round(size)),color)
  const oval=(cx:number,cy:number,rx:number,ry:number,color:string)=>{for(let yy=0;yy<16;yy++)for(let xx=0;xx<22;xx++)if(((xx-cx)/rx)**2+((yy-cy)/ry)**2<=1)dot(xx,yy,color)}
  oval(6,14,5,1.5,'#682039');oval(16,14,5,1.5,'#682039');oval(6,13,4,1.3,'#e72640');oval(16,13,4,1.3,'#e72640')
  oval(3,6,3,3,'#612140');oval(3,5,2,2,'#f79cda');oval(18,8,3,3,'#612140');oval(18,7,2,2,'#f79cda')
  oval(11,7,8,7,'#612140');oval(11,7,7,6,'#f38bd1');oval(10,4,5,3,'#ffb8e6')
  for(const xx of [8,13]){for(let yy=3;yy<8;yy++)dot(xx,yy,'#201325');dot(xx,3,'#fff8ff')}
  dot(6,8,'#d3449e');dot(7,8,'#d3449e');dot(15,8,'#d3449e');dot(16,8,'#d3449e')
  oval(11,10,2,2,'#642340');dot(10,11,'#ff769b');dot(11,11,'#ff769b');dot(12,11,'#ff769b')
 }
 return (full=false)=>{
  rect(0,0,320,56,'#fface7');rect(0,0,320,2,'#682139');rect(0,2,320,2,'#fff9e4');rect(0,4,320,1,'#e75eac')
  for(let y=8;y<56;y+=15)for(let x=55+(y%3)*5;x<320;x+=29) {
    rect(x,y,3,5,'#f581d2');rect(x+3,y+4,4,3,'#f581d2');rect(x+6,y,3,4,'#f581d2')
    rect(x+13,y+8,3,3,'#ffc2ec')
  }
  panel(2,6,51,47,'#93223f','#fff5dc');panel(5,8,45,43,'#ed5da0','#fff4df')
  text('KIRBY',8,10,'#38132b');portrait(6,22,2)
  panel(60,9,88,28,'#d49841','#fff4dd');text('KIRBY',67,11,'#ca3247')
  rect(61,18,85,1,'#ffe1c8');panel(67,20,74,16,'#5a2427','#fff9e3');rect(70,22,69,12,'#101c30');rect(72,23,63,10,'#ef172b');rect(72,23,63,1,'#ff6050');rect(135,23,3,10,'#1b6878')
  panel(171,9,140,42,'#925228','#ffcf7d');panel(177,14,128,16,'#5a272b','#fff8eb')
  text('ENEMY',181,18,'#1e1621');rect(229,17,72,9,'#111624');rect(231,18,68,7,'#185868');rect(231,18,full?0:25,7,'#245cda')
  panel(177,32,128,15,'#5a272b','#fff8eb');portrait(221,36,.5);text('X',237,36,'#251b20');text('03',259,36,'#251b20')
  for(const [x,y]of [[59,8],[59,33],[144,8],[144,33],[172,10],[172,46],[305,10],[305,46]]) {
    rect(x,y,5,5,'#d39748');rect(x+1,y,3,3,'#fffbe8');rect(x,y+1,1,2,'#fffbe8')
  }
  rect(0,54,320,2,'#772647')
 }
}
