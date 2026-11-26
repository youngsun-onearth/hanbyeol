const fs=require('fs');let s=fs.readFileSync('tmp/water-browser/kirby-target-check.mjs','utf8');s=s.replace("ctx.fillStyle='#ed172b'", "ctx.fillStyle=window.fixtureRed||'#ed172b'");
const a=s.indexOf(' await page.mouse.move(1184,370)'),b=s.indexOf(' assert.deepEqual(errors,[])',a);if(a<0||b<0)throw Error('test target');
s=s.slice(0,a)+` const waitFull=()=>page.waitForFunction(()=>document.querySelector('.kirby-status').textContent==='다시 클릭하면 스티커로 뱉어요!')
 const spit=async()=>{await page.mouse.click(390,100);await page.waitForTimeout(1100)}
 const colors=()=>page.evaluate(()=>{
  const c=document.querySelector('.kirby-person'),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data
  const counts={red:0,blue:0,green:0},positions={}
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
   const i=(y*c.width+x)*4;if(d[i+3]<240)continue
   const kind=d[i]>180&&d[i+1]<70?'red':d[i+2]>160&&d[i]<70?'blue':d[i+1]>90&&d[i]<70&&d[i+2]<100?'green':null
   if(kind){counts[kind]++;positions[kind]={x:x*c.clientWidth/c.width,y:y*c.clientHeight/c.height}}
  }
  return {counts,positions}
 })
 const aimFree=async(left,right,top,bottom)=>{
  const point=await page.evaluate(({left,right,top,bottom})=>{
   const c=document.querySelector('.kirby-person'),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data
   for(let y=top;y<bottom;y+=12)for(let x=left;x<right;x+=12){const i=(Math.floor(y*c.height/c.clientHeight)*c.width+Math.floor(x*c.width/c.clientWidth))*4+3;if(d[i]<10)return {x,y}}
  },{left,right,top,bottom})
  assert.ok(point);await page.mouse.click(point.x,point.y)
 }
 await aimFree(1100,1240,200,600);await waitFull()
 await page.evaluate(()=>{window.fixtureRed='#ffdc20'})
 await spit();const first=await colors();assert.ok(first.counts.red>500,'first sticker keeps the original red capture after camera changes')
 await aimFree(140,260,200,600);await waitFull();await spit()
 const second=await colors();assert.ok(second.counts.red>500&&second.counts.blue>500,'both targets keep independent frozen images')
 await aimFree(570,710,380,510);await waitFull();await spit()
 const third=await colors();assert.ok(third.counts.red>500&&third.counts.blue>500&&third.counts.green>500,'person and real-model object stickers coexist')
 await page.screenshot({path:'tmp/kirby-three-stickers.png'})
 const red=third.positions.red;await page.mouse.click(red.x,red.y);await waitFull()
 const during=await colors();assert.equal(during.counts.red,0);assert.ok(during.counts.blue>500&&during.counts.green>500,'re-inhaling a sticker leaves other stickers untouched')
 await spit();const fourth=await colors();assert.ok(fourth.counts.red>500&&fourth.counts.blue>500&&fourth.counts.green>500)
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250)
 await page.screenshot({path:'tmp/kirby-stickers-mobile.png'})
 await page.locator('.kirby-restore').click();await page.waitForTimeout(100)
 const reset=await colors();assert.deepEqual(reset.counts,{red:0,blue:0,green:0})
 console.log('PASS: frozen independent person/object stickers, random landing, per-sticker re-inhale, mobile resize, reset',third.counts)
`+s.slice(b);s=s.replace(" console.log('PASS: pixel HUD, pointer, isolated person, actual object segmentation model, fire, reset',JSON.stringify(pixels))",'');fs.writeFileSync('tmp/water-browser/kirby-stickers-check.mjs',s)
