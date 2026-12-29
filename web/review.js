// Imported only by the review build. Use real inputs and progression for
// the armory replay, so this also exercises the Rust/JS event boundary.
import {ACTOR_SIZE,COMBAT,DEPLOY,EQUIP} from './runtime.js'
import {rand} from './art.js'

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
  step(0)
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
  const native=window.webkit?.messageHandlers?.check
  if(native){
    const send=message=>native.postMessage(message)
    checkNative(ctx,trial,send).then(()=>send({end:'ok'})).catch(e=>send({end:String(e)+' '+e.stack}))
    return true
  }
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

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
async function checkNative(ctx,trial,send){
  const {step,view,sim,canvas,returnHome,inspect}=ctx
  const shot=async(name)=>{
    await frame()
    await frame()
    await send({shot:name})
    await send({log:name+'   '+view.cast.visibleCount+' active on screen, '+view.cast.gore.visible+' nearby bodies, '+view.cast.yard.stains.count+' floor marks'})
  }
  await send({log:'Ready '+canvas.width+' × '+canvas.height+' / '+trial})
  if(trial==='perf'||trial==='stress')return benchmark(ctx,send,trial==='stress')
  step(1/30)
  await shot('yard')
  if(trial==='quick')return
  for(const level of [1,5]){
    returnHome()
    sim.action(104,level)
    view.zoom=view.target=21.5
    step(.018,[0,0,6.6,-1.68,true])
    step(.023,[0,0,6.6,-1.68,false])
    await shot('tracer'+level)
  }
  if(trial==='beams')return
  for(const [name,weapon,frames] of [['combat',3,62],['aftermath',3,145],['shotgun',1,87],['rocket',4,54]]){
    returnHome()
    battle(ctx,weapon,frames)
    await shot(name)
  }
  returnHome()
  sim.action(102)
  view.zoom=view.target=31.5
  step(1/30,[0,0,1,0,true])
  await shot('swarm')
  returnHome()
  sim.action(103)
  step(0)
  await shot('armory')
  returnHome()
  for(let i=0;i<10;i++){
    inspect(i)
    step(0)
    await shot('Inspect'+String(i).padStart(2,'0'))
  }
}

async function benchmark({sim,view,step},send,remains){
  view.zoom=view.target=31.5
  sim.action(102)
  if(remains){
    const r=rand(671)
    const g=view.cast.gore
    for(let i=0;i<320;i++){
      g.impact(6+22*r(),6+22*r(),-2,r()*Math.PI*2,i%5,i%4,true,false,5)
      if(i%20===19){
        g.draw(0,()=>false)
        view.cast.yard.stains.flush()
      }
    }
  }
  const stats=[],warm=30
  let previous=0
  for(let i=0;i<180+warm;i++){
    await frame()
    const now=performance.now()
    if(i===warm)sim.action(102)
    step(1/60,[0,0,1,0,true])
    if(i>=warm){
      const {triangles,calls}=view.renderer.info.render
      stats.push({dt:now-previous,n:view.cast.visibleCount,triangles,calls,cpu:performance.now()-now})
    }
    previous=now
  }
  const mean=k=>Math.round(stats.reduce((a,s)=>a+s[k],0)/stats.length*100)/100
  const slow=stats.flatMap(({dt,cpu},i)=>dt>29?[[i,Math.round(dt),Math.round(cpu)]]:[])
  await send({log:JSON.stringify({frames:stats.length,fps:1000/mean('dt'),nearbyRemains:view.cast.gore.visible,
    slowFrames:slow.length,examples:slow.slice(0,8),meanSubmit:mean('cpu'),
    p95:stats.map(s=>s.dt).sort((a,b)=>a-b)[Math.floor(stats.length*.95)],meanVisible:mean('n'),
    minVisible:Math.min(...stats.map(s=>s.n)),meanTriangles:mean('triangles'),meanCalls:mean('calls')})})
}
