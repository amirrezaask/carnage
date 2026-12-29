import {binary} from './art.js'
import {AUDIO,COMBAT,TITLE,SHOP} from './runtime.js'

const shots=['pistol','scatter','rifle','rotary','launch']
const levels=[.68,.78,.49,.32,.78]

export class Sound {
  constructor(){
    this.ctx=null
    this.cache={}
    this.music=true
    this.effects=true
    this.phase=TITLE
    this.paused=false
    this.reloading=false
    this.lastRain=-1
    this.lastShot=-1
    this.motor=null
  }

  start(){
    if(!window.AudioContext)return
    if(this.ctx){
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
      return
    }
    const ctx=this.ctx=new AudioContext({latencyHint:'interactive'})
    ctx.resume().catch(()=>{})
    this.fx=ctx.createGain()
    this.score=ctx.createGain()
    this.duck=ctx.createGain()
    const bus=ctx.createDynamicsCompressor()
    bus.threshold.value=-10
    bus.knee.value=9
    bus.ratio.value=5
    bus.attack.value=.002
    bus.release.value=.14
    bus.connect(ctx.destination)
    this.fx.connect(bus)
    this.score.connect(this.duck).connect(bus)
    this.apply()
    for(const file of AUDIO){
      const name=file.split('.')[0]
      binary('audio/'+file).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        this.cache[name]=buffer
        if(name==='pulse'||name==='metal')this.scoreMix()
        if(name==='storm')this.storm=this.play(name,.7,1,true)
      }).catch(e=>console.warn('Missing audio',name,e))
    }
  }

  apply(){
    if(!this.ctx)return
    this.fx.gain.setTargetAtTime(this.effects?1:0,this.ctx.currentTime,.025)
    this.score.gain.setTargetAtTime(this.music?1:0,this.ctx.currentTime,.05)
  }

  play(name,gain=1,rate=1,loop=false){
    if(!this.cache[name])return null
    const src=this.ctx.createBufferSource(),g=this.ctx.createGain()
    src.buffer=this.cache[name]
    src.loop=loop
    src.playbackRate.value=rate*(loop?1:.95+Math.random()*.1)
    g.gain.value=gain
    src.connect(g).connect(name==='pulse'||name==='metal'?this.score:this.fx)
    src.start()
    return {gain:g.gain,src}
  }

  scoreMix(){
    if(!this.ctx)return
    const now=this.ctx.currentTime
    const live=this.phase===COMBAT
    if(live&&!this.metal)this.metal=this.play('metal',0,1,true)
    if(!live&&!this.pulse)this.pulse=this.play('pulse',0,1,true)
    this.metal?.gain.setTargetAtTime(live?(this.paused?.1:.46):0,now,live?.068:.22)
    this.pulse?.gain.setTargetAtTime(live?0:this.phase===SHOP?.24:.29,now,.22)
    if(this.paused||!live)this.windDown(false)
  }

  windDown(audible){
    if(!this.motor)return
    const now=this.ctx.currentTime
    this.motor.gain.setTargetAtTime(0,now,.032)
    this.motor.src.stop(now+.16)
    this.motor=null
    if(audible&&now-this.spinAt>.2)this.play('coast',.48)
  }

  shot(slot,level){
    if(!this.ctx)return
    const now=this.ctx.currentTime
    const extra=level-1
    this.play(shots[slot],levels[slot]*(1+.045*extra),1-.025*extra)
    if(this.music&&this.effects){
      const g=this.duck.gain
      g.cancelScheduledValues(now)
      g.setTargetAtTime(slot===1||slot===4?.57:.76,now,.009)
      g.setTargetAtTime(1,now+.062,.16)
    }
    if(slot===3){
      this.lastShot=now
      if(!this.motor){
        this.motor=this.play('spin',.49,1+extra*.033,true)
        this.spinAt=now
      }
    }
  }

  setPaused(on){
    this.paused=on
    this.scoreMix()
  }

  mix(s){
    if(s.phase!==this.phase){
      this.phase=s.phase
      this.scoreMix()
    }
    if(!this.ctx)return
    if(this.storm&&Math.abs(this.lastRain-s.rain)>.01){
      this.lastRain=s.rain
      this.storm.gain.setTargetAtTime(.22+s.rain*2.35,this.ctx.currentTime,.35)
    }
    if(this.motor&&(s.slot!==3||s.reload>0||this.ctx.currentTime-this.lastShot>.11))this.windDown(true)
    if(s.reload>0&&!this.reloading)this.play('lock',.46,.86)
    this.reloading=s.reload>0
  }
}
