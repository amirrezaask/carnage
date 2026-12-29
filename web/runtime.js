export const TITLE = 0, COMBAT = 1, SHOP = 2, DEAD = 3
export const HOME = 0, DEPLOY = 1, EQUIP = 2, RELOAD = 3, BUY = 4, NEXT = 5
export const ACTOR_SIZE = 12, BOLT_SIZE = 6, EVENT_SIZE = 7
export const GUNS = ['Sidearm', 'PumpGun', 'Carbine', 'Rotary', 'Launcher']
export const SPECIES = ['Runner', 'Brute', 'Spitter', 'Leaper', 'Stalker', 'Stinger', 'Ravager', 'Bellower']
export const FIRST_WEAPON = 1 + SPECIES.length
export const CAST = ['Operator', ...SPECIES, ...GUNS]
export const MODELS = ['Deck','Turbine','Drain','Zone','Pipe','WorkLight','DepotCrate','Muzzle','Case','Remains',
  'Plate','Mask',...CAST,...['Operator',...SPECIES].map(n=>n+'Motion')]
export const WEAPONS = ['Pistol','Pump shotgun','Assault rifle','Minigun','Rocket launcher']
export const AUDIO = ['pistol','scatter','rifle','rotary','launch','lock','hit','spin','coast','thump','snarl','storm','pulse','flight','shock'].map(n=>n+'.wav').concat('metal.mp3')

// The view lives until the next call to the WebAssembly module. Only one
// crossing is needed per frame, even when the arena is full.
export async function createSimulation(bytes) {
  const {instance} = await WebAssembly.instantiate(bytes)
  const {memory,carnage_frame:frame,carnage_action:action}=instance.exports
  const map=instance.exports.carnage_street()
  const count=new Float32Array(memory.buffer,map,1)[0]
  const wrecks=Array.from({length:count},(_,i)=>Array.from(new Float32Array(memory.buffer,map+4+i*12,3)))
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
      result.count,result.bolts,result.events]=f
    let i=26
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
  return {state:result,wrecks,tick,action:(k,arg=0)=>Boolean(action(k,arg))}
}
