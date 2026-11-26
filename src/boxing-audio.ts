export class BoxingAudio{
 private context?:AudioContext
 private noise?:AudioBuffer
 muted=false
 unlock(){
  try{
   const Constructor=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
   if(!Constructor)return
   this.context??=new Constructor()
   if(!this.noise){this.noise=this.context.createBuffer(1,Math.floor(this.context.sampleRate*.25),this.context.sampleRate);const channel=this.noise.getChannelData(0);for(let i=0;i<channel.length;i++)channel[i]=(Math.random()*2-1)*(1-i/channel.length)}
   void this.context.resume().catch(()=>{})
  }catch{/* Silent mode remains playable if an embedded browser blocks Web Audio. */}
 }
 play(type:'hit'|'strike'|'whoosh'|'dodge'){
  const ctx=this.context;if(!ctx||!this.noise||this.muted||ctx.state!=='running')return
  const now=ctx.currentTime,noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  noise.buffer=this.noise;filter.type='lowpass';filter.frequency.value=type==='whoosh'?1800:type==='dodge'?2800:700
  gain.gain.setValueAtTime(.001,now);gain.gain.exponentialRampToValueAtTime(type==='hit'?.30:type==='strike'?.22:.09,now+.008);gain.gain.exponentialRampToValueAtTime(.001,now+.18)
  noise.connect(filter).connect(gain).connect(ctx.destination);noise.start(now);noise.stop(now+.2)
  noise.onended=()=>{noise.disconnect();filter.disconnect();gain.disconnect()}
  if(type==='hit'||type==='strike'){
   const oscillator=ctx.createOscillator(),bass=ctx.createGain();oscillator.frequency.setValueAtTime(125,now);oscillator.frequency.exponentialRampToValueAtTime(38,now+.13)
   bass.gain.setValueAtTime(.22,now);bass.gain.exponentialRampToValueAtTime(.001,now+.16);oscillator.connect(bass).connect(ctx.destination);oscillator.start();oscillator.stop(now+.18)
   oscillator.onended=()=>{oscillator.disconnect();bass.disconnect()}
  }
 }
 suspend(){void this.context?.suspend().catch(()=>{})}
 dispose(){void this.context?.close().catch(()=>{});this.context=undefined;this.noise=undefined}
}
