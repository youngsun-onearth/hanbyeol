const fs=require('fs'),p='src/kirby.ts';let s=fs.readFileSync(p,'utf8');const a=s.indexOf('      for(let row=0;row<mh;row++) {'),b=s.indexOf('      fillCtx.putImageData(out,0,0)',a);if(a<0||b<0)throw Error('missing');s=s.slice(0,a)+`      for(let row=0;row<mh;row++) {
        let col=0
        while(col<mw) {
          const alphaAt=(x:number)=>img.data[(row*mw+(mw-1-x))*4+3]
          if (!alphaAt(col)) { col++; continue }
          const start=col
          while(col<mw && alphaAt(col)>15) col++
          const left=start>0?start-1:Math.min(mw-1,col), right=col<mw?col:left
          for(let x=start;x<col;x++) {
            const weight=left===right?0:(x-left)/(right-left), dst=(row*mw+x)*4
            for(let c=0;c<3;c++) out.data[dst+c]=frame.data[(row*mw+left)*4+c]*(1-weight)+frame.data[(row*mw+right)*4+c]*weight
            out.data[dst+3]=alphaAt(x)
          }
        }
      }
`+s.slice(b);fs.writeFileSync(p,s)
