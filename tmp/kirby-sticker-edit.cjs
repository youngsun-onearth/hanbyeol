const fs=require('fs');const p='src/kirby.ts';let s=fs.readFileSync(p,'utf8');
s=s.replace("import { createKirbyHud } from './kirby-hud'", "import { createKirbyHud } from './kirby-hud'\nimport { placeSticker, stickerRect, stickerUV } from './kirby-stickers'\nimport type { StickerPlacement, StickerRect } from './kirby-stickers'");
s=s.replace('조준하고 클릭해 흡입! 다시 클릭하면 발사!', '조준하고 클릭해 흡입! 다시 클릭하면 스티커!');
s=s.replace('마우스 또는 터치로 조준하세요','붙인 스티커도 다시 흡입할 수 있어요');
s=s.replace("let pointer={x:0,y:0},shot={x:0,y:0,dx:0,dy:0},mouth={x:0,y:0},sourceCenter={x:.5,y:.5},sourceBounds={x:0,y:0,width:1,height:1}","let pointer={x:0,y:0},mouth={x:0,y:0},shot={x:0,y:0}\nlet activeItem:Removed|undefined,inhaleOrigin:StickerRect|undefined");
s=s.replace("type Removed={selection:Selection;kind:'person'|'object'}", "type Removed={selection:Selection;kind:'person'|'object';image:HTMLCanvasElement;stickerImage:HTMLCanvasElement;alpha:Uint8ClampedArray;bounds:Selection['bounds'];sticker?:StickerPlacement}");
s=s.replace(" sourceCenter={x:1-selection.cx,y:selection.cy};sourceBounds={...selection.bounds,x:1-selection.bounds.x-selection.bounds.width}\n removed.push({selection,kind});if(kind==='object')background.reset()\n phase='inhale';phaseStart=performance.now();restore.hidden=false;paintHud(true);compose();say('흡입 중! 빵빵해지면 다시 클릭해서 발사하세요.')",` const bounds={...selection.bounds,x:1-selection.bounds.x-selection.bounds.width}
 const sx=Math.max(0,Math.floor(bounds.x*cutout.width)),sy=Math.max(0,Math.floor(bounds.y*cutout.height))
 const sw=Math.min(cutout.width-sx,Math.ceil(bounds.width*cutout.width)),sh=Math.min(cutout.height-sy,Math.ceil(bounds.height*cutout.height))
 const imageCanvas=document.createElement('canvas'),ratio=Math.min(1,512/Math.max(sw,sh))
 imageCanvas.width=Math.max(1,Math.round(sw*ratio));imageCanvas.height=Math.max(1,Math.round(sh*ratio))
 const context=imageCanvas.getContext('2d')!;context.drawImage(cutout,sx,sy,sw,sh,0,0,imageCanvas.width,imageCanvas.height)
 const stickerImage=document.createElement('canvas');stickerImage.width=imageCanvas.width+16;stickerImage.height=imageCanvas.height+16
 const stickerContext=stickerImage.getContext('2d')!
 // Cache an opaque white contour once. The frozen source photograph is never updated by tracking.
 for(let i=0;i<16;i++){const a=i*Math.PI/8;stickerContext.drawImage(imageCanvas,8+Math.cos(a)*5,8+Math.sin(a)*5)}
 stickerContext.globalCompositeOperation='source-in';stickerContext.fillStyle='#fffdf5';stickerContext.fillRect(0,0,stickerImage.width,stickerImage.height)
 stickerContext.globalCompositeOperation='source-over';stickerContext.drawImage(imageCanvas,8,8)
 const item:Removed={selection,kind,image:imageCanvas,stickerImage,alpha:stickerContext.getImageData(0,0,stickerImage.width,stickerImage.height).data,bounds}
 removed.push(item);if(kind==='object')background.reset()
 activeItem=item;inhaleOrigin=undefined;phase='inhale';phaseStart=performance.now();restore.hidden=false;paintHud(true);compose();say('흡입 중! 다시 클릭하면 스티커로 뱉어요.')`);
s=s.replace("  const dx=pointer.x-mouth.x,dy=pointer.y-mouth.y,length=Math.hypot(dx,dy)||1\n  shot={...mouth,dx:dx/length,dy:dy/length};phase='fire';phaseStart=performance.now();paintHud();say('발사! 다른 대상을 조준해 보세요.');return",`  if(!activeItem)return
  activeItem.sticker=placeSticker(activeItem.stickerImage.width/activeItem.stickerImage.height,width,height-hud.offsetHeight,removed.filter(item=>item!==activeItem&&item.sticker).map(item=>getStickerRect(item)))
  shot={...mouth};phase='fire';phaseStart=performance.now();paintHud();say('스티커가 붙어요! 다른 대상이나 붙인 스티커를 조준해 보세요.');return`);
s=s.replace(" if(removed.length>=4){say('다시 나타나기를 눌러 새로운 라운드를 시작하세요.');return}",` const existing=hitSticker(pointer.x,pointer.y)
 if(existing){activeItem=existing;inhaleOrigin=getStickerRect(existing);existing.sticker=undefined;phase='inhale';phaseStart=performance.now();paintHud(true);say('선택한 스티커를 다시 흡입해요!');return}
 if(removed.length>=24){say('다시 나타나기를 눌러 스티커를 정리해 주세요.');return}`);
let a=s.indexOf('function drawFlight('),b=s.indexOf('function render(',a);if(a<0||b<0)throw Error('flight missing');
s=s.slice(0,a)+`function getStickerRect(item:Removed){return stickerRect(item.sticker!,item.stickerImage.width/item.stickerImage.height,width,height-hud.offsetHeight)}
function hitSticker(px:number,py:number){
 for(let i=removed.length-1;i>=0;i--){const item=removed[i];if(!item.sticker)continue
  const uv=stickerUV(getStickerRect(item),px,py)
  if(uv.u<0||uv.v<0||uv.u>=1||uv.v>=1)continue
  const at=(Math.floor(uv.v*item.stickerImage.height)*item.stickerImage.width+Math.floor(uv.u*item.stickerImage.width))*4+3
  if(item.alpha[at]>40)return item
 }
}
function paintSticker(image:HTMLCanvasElement,rect:StickerRect,shadow=true){
 personCtx.save();personCtx.translate(rect.x,rect.y);personCtx.rotate(rect.angle)
 if(shadow){personCtx.shadowColor='#29132b55';personCtx.shadowBlur=7;personCtx.shadowOffsetY=3}
 personCtx.drawImage(image,-rect.width/2,-rect.height/2,rect.width,rect.height);personCtx.restore()
}
function drawStickers(){for(const item of removed)if(item.sticker&&!(item===activeItem&&phase==='fire'))paintSticker(item.stickerImage,getStickerRect(item))}
function drawFlight(progress:number,firing:boolean){
 const item=activeItem;if(!item)return
 if(firing&&item.sticker){
  const rect=getStickerRect(item),t=Math.min(1,progress),e=1-(1-t)**3
  const pop=t>.8?1+Math.sin((t-.8)/.2*Math.PI)*.07:1
  paintSticker(item.stickerImage,{x:shot.x+(rect.x-shot.x)*e,y:shot.y+(rect.y-shot.y)*e-Math.sin(t*Math.PI)*65,width:rect.width*(.15+.85*e)*pop,height:rect.height*(.15+.85*e)*pop,angle:rect.angle*e})
 }else{
  const c=cover(),rect=inhaleOrigin||{x:c.x+(item.bounds.x+item.bounds.width/2)*c.w,y:c.y+(item.bounds.y+item.bounds.height/2)*c.h,width:item.bounds.width*c.w,height:item.bounds.height*c.h,angle:0}
  const t=Math.min(1,progress/.85),e=t*t*(3-2*t),scale=1-e*.98
  personCtx.save();personCtx.globalAlpha=1-Math.pow(e,7)
  paintSticker(inhaleOrigin?item.stickerImage:item.image,{x:rect.x+(mouth.x-rect.x)*e,y:rect.y+(mouth.y-rect.y)*e,width:rect.width*scale,height:rect.height*scale,angle:rect.angle*(1-e)},false)
  personCtx.restore()
 }
}
`+s.slice(b);
s=s.replace("if(phase==='inhale'&&progress>=1){phase='full';say('다시 클릭하면 조준 방향으로 발사!')}", "if(phase==='inhale'&&progress>=1){phase='full';say('다시 클릭하면 스티커로 뱉어요!')}");
s=s.replace("if(phase==='fire'&&progress>=1){phase='idle';say('조준하고 클릭해 흡입! 다시 클릭하면 발사!')}", "if(phase==='fire'&&progress>=1){phase='idle';activeItem=undefined;inhaleOrigin=undefined;say('조준하고 클릭해 흡입! 붙인 스티커도 다시 흡입할 수 있어요.')}");
s=s.replace(" personCtx.clearRect(0,0,width,height)\n if(inhale||fire)", " personCtx.clearRect(0,0,width,height)\n drawStickers()\n if(inhale||fire)");
s=s.replace("selectionId++;clearTimeout(objectTimeout);removed.length=0;", "selectionId++;clearTimeout(objectTimeout);for(const item of removed){item.image.width=item.image.height=1;item.stickerImage.width=item.stickerImage.height=1}removed.length=0;activeItem=undefined;inhaleOrigin=undefined;");
s=s.replace("say('조준하고 클릭해 흡입! 다시 클릭하면 발사!')", "say('조준하고 클릭해 흡입! 다시 클릭하면 스티커로 뱉어요!')");
s=s.replace("say('조준하고 클릭해 사람을 흡입! 다시 클릭하면 발사!')", "say('조준하고 클릭해 사람을 흡입! 다시 클릭하면 스티커로 뱉어요!')");
fs.writeFileSync(p,s)
