import {binary} from './art.js'
import {AUDIO,COMBAT,TITLE,SHOP,ACTOR_SIZE,SPECIES} from './runtime.js'

const shots=['pistol','scatter','rifle','rotary','launch']
const levels=[.62,.66,.33,.2,.74]
const warnings={
  Hound:{name:'hound',gain:.67,interval:.79},
  Weaver:{name:'weaver',gain:1.04,interval:.66},
  Husk:{name:'husk',gain:.85,interval:.48},
  Shade:{name:'shade',gain:.57,interval:2.5}
}
const cues=SPECIES.map(k=>warnings[k])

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
    this.flashing=false
    this.lastShot=-1
    this.motor=null
    this.alerts=new Set()
    this.previousAlerts=new Set()
    this.silenceUntil=new Float32Array(SPECIES.length)
  }

  start(){
    if(!window.AudioContext)return
    if(this.ctx){
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
      return
    }
    const ctx=new AudioContext({latencyHint:'interactive'})
    ctx.resume().catch(()=>{})
    this.connect(ctx)
  }

  get now(){return this.ctx.currentTime}

  connect(ctx){
    this.ctx=ctx
    this.fx=ctx.createGain()
    this.field=ctx.createGain()
    this.field.connect(this.fx)
    this.score=ctx.createGain()
    this.duck=ctx.createGain()
    this.thunderDuck=ctx.createGain()
    const bus=ctx.createDynamicsCompressor()
    bus.threshold.value=-10
    bus.knee.value=9
    bus.ratio.value=5
    bus.attack.value=.002
    bus.release.value=.14
    const master=ctx.createGain()
    master.gain.value=.52
    bus.connect(master).connect(ctx.destination)
    this.fx.connect(bus)
    this.score.connect(this.duck).connect(this.thunderDuck).connect(bus)
    this.barrel=ctx.createBiquadFilter()
    this.barrel.type='lowpass'
    this.barrel.frequency.value=5900
    this.barrel.Q.value=-2
    this.barrel.connect(this.field)
    this.apply()
    return Promise.all(AUDIO.map(file=>{
      const name=file.split('.')[0]
      return binary('audio/'+file).then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        this.cache[name]=buffer
        if(name==='pulse'||name==='metal')this.scoreMix()
        if(name==='storm')this.storm=this.play(name,.7,1,true)
      }).catch(e=>console.warn('Missing audio',name,e))
    }))
  }

  apply(){
    if(!this.ctx)return
    this.fx.gain.setTargetAtTime(this.effects?1:0,this.now,.025)
    this.score.gain.setTargetAtTime(this.music?1:0,this.now,.05)
  }

  play(name,gain=1,rate=1,loop=false,across=0){
    if(!this.cache[name])return null
    const src=this.ctx.createBufferSource(),g=this.ctx.createGain()
    src.buffer=this.cache[name]
    src.loop=loop
    src.playbackRate.value=rate*(loop?1:.95+Math.random()*.1)
    g.gain.value=gain
    const weapon=name==='rotary'||name==='rifle'||name==='spin'
    const support=name==='flight'||name==='shock'
    const destination=name==='pulse'||name==='metal'?this.score:weapon?this.barrel:support||name==='thunder'?this.fx:this.field
    src.connect(g)
    if(across&&this.ctx.createStereoPanner){
      const pan=this.ctx.createStereoPanner()
      if(name==='flight'){
        pan.pan.setValueAtTime(-.67*across,this.now)
        pan.pan.linearRampToValueAtTime(.67*across,this.now+1.27)
      }else pan.pan.setValueAtTime(across,this.now)
      g.connect(pan).connect(destination)
    }else g.connect(destination)
    if(support){
      const field=this.field.gain
      field.cancelScheduledValues(this.now)
      field.setTargetAtTime(name==='shock'?.46:.49,this.now,.04)
      field.setTargetAtTime(1,this.now+(name==='shock'?.33:.92),.16)
    }
    if(name==='rotary')g.gain.setTargetAtTime(.001,this.now+.033,.037)
    src.start(this.now)
    return {gain:g.gain,src}
  }

  scoreMix(){
    if(!this.ctx)return
    const now=this.now
    const live=this.phase===COMBAT
    if(live&&!this.metal)this.metal=this.play('metal',0,1,true)
    if(!live&&!this.pulse)this.pulse=this.play('pulse',0,1,true)
    this.metal?.gain.setTargetAtTime(live?(this.paused?.16:.95):0,now,live?.068:.22)
    this.pulse?.gain.setTargetAtTime(live?0:this.phase===SHOP?.33:.38,now,.22)
    if(this.paused||!live)this.windDown(false)
  }

  windDown(audible){
    if(!this.motor)return
    const now=this.now
    this.motor.gain.setTargetAtTime(0,now,.032)
    this.motor.src.stop(now+.16)
    this.motor=null
    if(audible&&now-this.spinAt>.2)this.play('coast',.48)
  }

  shot(slot,level){
    if(!this.ctx)return
    const now=this.now
    const extra=level-1
    this.play(shots[slot],levels[slot]*(1+.045*extra),1-.025*extra)
    if(this.music&&this.effects){
      const g=this.duck.gain
      g.cancelScheduledValues(now)
      g.setTargetAtTime(slot===1||slot===4?.69:.92,now,.009)
      g.setTargetAtTime(1,now+.062,.16)
    }
    if(slot===3){
      this.lastShot=now
      if(!this.motor){
        this.motor=this.play('spin',.52,1+extra*.033,true)
        this.spinAt=now
      }
    }
  }

  setPaused(on){
    this.paused=on
    this.scoreMix()
  }

  // Use the simulation's windups. A Shade has no windup, so it calls once
  // when it gets close. Listen beyond the visible area even at maximum zoom.
  threats(s){
    const previous=this.alerts
    this.alerts=this.previousAlerts
    this.previousAlerts=previous
    this.alerts.clear()
    const data=s.raw
    for(let i=s.actorsAt;i<s.boltsAt;i+=ACTOR_SIZE){
      const kind=data[i+4],cue=cues[kind]
      if(!cue||data[i+12]>0)continue
      const dx=data[i]-s.x,dy=data[i+1]-s.y
      const d2=dx*dx+dy*dy
      if(cue===warnings.Shade?d2>64:data[i+6]<=0)continue
      const id=data[i+8]
      this.alerts.add(id)
      // Suppress a chorus from simultaneous attackers, without replaying
      // an old warning halfway through an attack when that gate opens.
      if(previous.has(id)||s.time<this.silenceUntil[kind])continue
      const distance=Math.sqrt(d2)
      const pan=.83*(dx-dy)*Math.SQRT1_2/Math.max(1,distance)
      this.play(cue.name,cue.gain*(1-.043*distance),1,false,pan)
      this.silenceUntil[kind]=s.time+cue.interval
    }
  }

  mix(s){
    if(s.phase!==this.phase){
      this.phase=s.phase
      this.previousAlerts.clear();this.alerts.clear();this.silenceUntil.fill(0)
      this.scoreMix()
    }
    // Catch the first rendered frame even if it missed the exact peak. Record
    // muted strikes too, so unmuting never plays a delayed thunderclap.
    const strike=s.flash>0&&!this.flashing
    this.flashing=s.flash>0
    if(!this.ctx)return
    if(strike&&this.effects&&s.phase===COMBAT){
      this.play('thunder',1.24)
      // Separate envelope so a burst of automatic fire can't cancel it.
      // Leave directional monster cues and the player's weapon untouched.
      if(this.music&&this.cache.thunder){
        const now=this.now,gain=this.thunderDuck.gain
        gain.cancelScheduledValues(now)
        gain.setTargetAtTime(.48,now,.018)
        gain.setTargetAtTime(1,now+.62,.54)
      }
    }
    if(s.phase===COMBAT&&this.effects)this.threats(s)
    if(this.storm&&Math.abs(this.lastRain-s.rain)>.01){
      this.lastRain=s.rain
      this.storm.gain.setTargetAtTime(.22+s.rain*2.35,this.now,.35)
    }
    if(this.motor&&(s.slot!==3||s.reload>0||this.now-this.lastShot>.11))this.windDown(true)
    if(s.reload>0&&!this.reloading)this.play('lock',.46,.86)
    this.reloading=s.reload>0
  }
}
