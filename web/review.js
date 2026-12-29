// Imported only by the review build. Use real inputs and progression for
// the armory replay, so this also exercises the Rust/JS event boundary.
import {ACTOR_SIZE,COMBAT,DEPLOY,EQUIP} from './runtime.js'

export function playFrame(s){
  let nearest=Infinity,nx=0,ny=0
  for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
    const x=s.raw[j]-s.x,y=s.raw[j+1]-s.y
    if(x*x+y*y<nearest){nearest=x*x+y*y;nx=x;ny=y}
  }
  return [Math.cos(s.time*.27)*17-s.x,Math.sin(s.time*.27)*17-s.y,nx,ny,nearest<150]
}

export function clearWave({state:s,tick},onFrame){
  for(let i=0;s.phase===COMBAT&&i<3600;i++){
    tick(1/30,...playFrame(s))
    onFrame?.(s)
  }
}

const silent={play(){},shot(){}}
export function battle({sim,view,step},gun,frames){
  sim.action(101)
  sim.action(EQUIP,gun)
  const s=sim.tick()
  view.zoom=view.target=21.5
  for(let i=0;i<frames;i++){
    sim.tick(1/30,0,0,...playFrame(s).slice(2))
    view.cast.read(s,silent)
    view.cast.gore.draw(s.time,()=>false)
  }
  step(1/30,[0,0,...playFrame(s).slice(2)])
}
export function review(ctx){
  const {sim,view,step}=ctx
  const trial=new URLSearchParams(location.search).get('trial')
  if(trial==='wave'){
    sim.action(DEPLOY,1803)
    sim.tick()
    clearWave(sim,s=>view.cast.read(s,silent))
    step(0)
  }else if(trial==='shop'){
    sim.action(103)
    step(0)
  }else if(trial==='swarm'){
    sim.action(102)
    step(1/30,[0,0,1,0,true])
    return true
  }else if(['impact','after','rocket','shotgun'].includes(trial)){
    const [gun,frames]={impact:[3,62],after:[3,145],rocket:[4,54],shotgun:[1,87]}[trial]
    battle(ctx,gun,frames)
    return true
  }
  return false
}
