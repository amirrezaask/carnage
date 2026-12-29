import {binary} from './art.js'

export class Sound {
  constructor(){
    this.ctx=null;this.cache={};this.music=true;this.effects=true
  }
  start(){
    if(!window.AudioContext)return
    if(this.ctx){this.ctx.resume().catch(()=>{});return}
    const ctx=this.ctx=new AudioContext()
    ctx.resume().catch(()=>{})
    this.fx=ctx.createGain();this.score=ctx.createGain()
    const bus=ctx.createDynamicsCompressor()
    bus.connect(ctx.destination)
    this.fx.connect(bus);this.score.connect(bus)
    this.apply()
    for(const name of ['shot','hit','pump','snarl','thump','storm','pulse']){
      binary('audio/'+name+'.wav').then(b=>ctx.decodeAudioData(b)).then(buffer=>{
        this.cache[name]=buffer
        if(name==='pulse')this.play(name,.30,1,true)
        if(name==='storm')this.storm=this.play(name,.39,1,true)
      }).catch(e=>console.warn('Missing audio',name,e))
    }
  }
  apply(){
    if(!this.ctx)return
    this.fx.gain.setTargetAtTime(this.effects?1:0,this.ctx.currentTime,.025)
    this.score.gain.setTargetAtTime(this.music?1:0,this.ctx.currentTime,.05)
  }
  play(name,gain=1,rate=1,loop=false){
    if(!this.cache[name])return
    const src=this.ctx.createBufferSource(),g=this.ctx.createGain()
    src.buffer=this.cache[name]
    src.loop=loop;src.playbackRate.value=rate*(loop?1:.94+Math.random()*.12)
    g.gain.value=gain
    src.connect(g).connect(name==='pulse'?this.score:this.fx)
    src.start()
    return g
  }
  shot(slot){
    this.play(['shot','pump','shot','shot','thump'][slot],[.64,.72,.44,.28,.8][slot],[1,1,.84,.69,1][slot])
  }
  mix(rain){
    if(this.storm&&Math.abs((this.lastRain??-1)-rain)>.01){
      this.lastRain=rain;this.storm.gain.setTargetAtTime(.02+rain*.52,this.ctx.currentTime,.35)
    }
  }
}
