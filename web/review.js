// Imported only by the review build. Use real inputs and progression for
// the armory replay, so this also exercises the Rust/JS event boundary.
import {ACTOR_SIZE,COMBAT,DEPLOY} from './runtime.js'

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

export function review({sim,view,step}){
  const trial=new URLSearchParams(location.search).get('trial')
  if(trial==='wave'){
    const silent={play(){},shot(){}}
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
  }
  return false
}
