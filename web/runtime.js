import {duration,initial,valid} from './difficulty.js'

export const TITLE = 0, COMBAT = 1, SHOP = 2, DEAD = 3
export const HOME = 0, DEPLOY = 1, EQUIP = 2, RELOAD = 3, BUY = 4, NEXT = 5, AIRSTRIKE = 6, SHOCKWAVE = 7
export const ACTOR_SIZE = 13, BOLT_SIZE = 6, EVENT_SIZE = 7
export const GUNS = ['Sidearm', 'PumpGun', 'Carbine', 'Rotary', 'Launcher']
export const SPECIES = ['Runner', 'Brute', 'Spitter', 'Leaper', 'Stalker', 'Stinger', 'Ravager', 'Bellower', 'Hound', 'Weaver', 'Husk', 'Shade']
export const FIRST_WEAPON = 1 + SPECIES.length
export const CAST = ['Operator', ...SPECIES, ...GUNS]
export const MODELS = ['Street','Deck','Drain','Muzzle','Case','Remains',
  'Plate','Mask',...CAST,...['Operator',...SPECIES].map(n=>n+'Motion')]
export const WEAPONS = ['Pistol','Pump shotgun','Assault rifle','Minigun','Rocket launcher']
export const AUDIO = ['pistol','scatter','rifle','rotary','launch','lock','hit','spin','coast','thump','snarl','storm','pulse',
  'flight','shock','hound','weaver','husk','shade','thunder'].map(n=>n+'.wav').concat('metal.mp3')

// The view lives until the next call to the WebAssembly module. Only one
// crossing is needed per frame, even when the arena is full.
export async function createSimulation(bytes) {
  const {instance} = await WebAssembly.instantiate(bytes)
  const {memory,carnage_frame:frame,carnage_action:command,carnage_deploy:deploy}=instance.exports
  const map=instance.exports.carnage_rules()
  const [air,shock,delay,interval,spacing,salvo,radius,size,cornerX,cornerY,blocks,fog]=new Float32Array(memory.buffer,map,12)
  const rules={air,shock,delay,interval,spacing,salvo,radius}
  const city={size,cornerX,cornerY,blocks,fog,span:size*blocks,block(i,j){
    const data=new Float32Array(memory.buffer,instance.exports.carnage_block(i,j),18)
    const [seed,style,mask]=data
    const sites=Array.from({length:5},(_,k)=>mask&(1<<k)?Array.from(data.subarray(3+3*k,6+3*k)):null)
    return {i:(i%blocks+blocks)%blocks,j:(j%blocks+blocks)%blocks,seed,style,sites}
  }}
  const guns=GUNS.map(()=>({}))
  const result={guns}
  const tick=(dt=0,dx=0,dy=0,ax=0,ay=0,fire=false)=>{
    const start=frame(dt,dx,dy,ax,ay,Number(fire))
    const {buffer}=memory
    const f=new Float32Array(buffer,start,new Float32Array(buffer,start,1)[0])
    result.raw=f
    ;[,result.phase,result.time,result.wave,result.remaining,result.hp,result.kills,result.cash,
      result.slot,result.cooldown,result.reload,result.immunity,result.x,result.y,result.ax,result.ay,
      result.gait,result.moving,result.sky,result.rain,result.mist,result.wind,result.flash,
      result.count,result.bolts,result.events,result.webbed,result.air,result.shock,result.blockX,result.blockY]=f
    let i=31
    for(const g of guns) {
      g.level=f[i++]; g.rounds=f[i++]; g.capacity=f[i++]; g.price=f[i++]
      g.damage=f[i++]; g.next=f[i++]; g.pellets=f[i++]; g.reload=f[i++]
      g.width=f[i++]
    }
    result.actorsAt=i
    result.boltsAt=i+result.count*ACTOR_SIZE
    result.eventsAt=result.boltsAt+result.bolts*BOLT_SIZE
    if(result.eventsAt+result.events*EVENT_SIZE!==f.length) throw Error('Mismatched game frame')
    return result
  }
  tick()
  function action(k,arg=0,values=initial){
    if(k!==DEPLOY)return Boolean(command(k,arg))
    if(!valid(values)||!deploy(arg,...values))return false
    rules.air=duration(air,values[6])
    rules.shock=duration(shock,values[6])
    return true
  }
  return {state:result,city,rules,tick,action}
}
