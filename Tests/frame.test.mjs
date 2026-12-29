import {clearWave,demonstration} from '../web/review.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createSimulation,TITLE,COMBAT,DEPLOY,EQUIP,HOME,RELOAD,BUY,ACTOR_SIZE,EVENT_SIZE,SPECIES} from '../web/runtime.js'
const wasm=await readFile(new URL('../dist/review/carnage.wasm',import.meta.url))
test('browser memory view, events and commands',async()=>{
  const {state:s,action,tick,wrecks}=await createSimulation(wasm)
  assert.equal(wrecks.length,12)
  assert.ok(wrecks.every(w=>w.length===3&&w.every(Number.isFinite)))
  assert.equal(s.phase,TITLE)
  assert.equal(s.count,32)
  assert.equal(new Set(Array.from({length:s.count},(_,i)=>s.raw[s.actorsAt+ACTOR_SIZE*i+4])).size,SPECIES.length)
  assert.equal(s.guns[1].price,180)
  assert.equal(action(DEPLOY,9841),true)
  tick(0.05,1,1,0,1)
  assert.equal(s.phase,COMBAT)
  assert.ok(s.x>18.25 && s.y>18.25)
  assert.equal(s.guns[0].rounds,15)
  assert.equal(action(EQUIP,2),false)
  tick(0.025,0,0,1,0,true)
  assert.equal(s.guns[0].rounds,14)
  assert.equal(s.raw[s.eventsAt],0)
  assert.ok(s.events>0)
  assert.equal(action(BUY,2),false)
  assert.equal(action(RELOAD),true)
  tick()
  assert.ok(s.reload>1)
  for(let i=0;i<120;i++)tick(1/60)
  assert.equal(s.guns[0].rounds,15)
  action(HOME)
  assert.equal(tick().phase,TITLE)
  assert.equal(wrecks[0][0],Math.fround(22.9))
})
test('repeatable 240-actor stress frame in review builds',async t=>{
  const {action,tick}=await createSimulation(wasm)
  assert.ok(action(102))
  const s=tick()
  assert.equal(s.count,240)
  assert.equal(s.wave,25)
  assert.ok(s.raw.every(Number.isFinite))
  const start=performance.now()
  for(let i=0;i<180;i++)tick(1/60,0,0,1,0,true)
  t.diagnostic('Simulation only, 180 frames in '+(performance.now()-start).toFixed(1)+' ms')
  assert.ok(s.raw.every(Number.isFinite))
  assert.ok(s.kills>0)
})
test('full first wave, paid shotgun, upgrade, and next deployment',async()=>{
  const sim=await createSimulation(wasm)
  const {state:s,action,tick}=sim
  assert.ok(action(DEPLOY,1803))
  tick()
  const clear=()=>{
    clearWave(sim)
    assert.equal(s.phase,2)
  }
  clear()
  assert.equal(s.kills,20)
  assert.equal(s.cash,200)
  assert.equal(action(BUY,1),true)
  assert.equal(action(5),true)
  tick()
  assert.equal(s.wave,2)
  assert.equal(s.slot,1)
  assert.equal(s.cash,20)
  const width=s.guns[1].width
  clear()
  assert.equal(action(BUY,1),true)
  tick()
  assert.equal(s.cash,190)
  assert.equal(s.guns[1].level,2)
  assert.ok(Math.abs(s.guns[1].width/width-1.35)<.0001)
  assert.equal(action(5),true)
  assert.equal(tick().wave,3)
})

test('wave 14 transmits all species, breakable gear, attacks and weapon changes',async()=>{
  const sim=await createSimulation(wasm)
  assert.ok(sim.action(105))
  const s=sim.tick()
  const species=new Set(),ranks=new Set(),effects=new Set(),weapons=new Set()
  let lostPlate=false,lostMask=false
  for(let i=0;i<480;i++){
    sim.tick(1/30,...demonstration(sim,i))
    assert.ok(s.raw.every(Number.isFinite))
    for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
      species.add(s.raw[j+4]); ranks.add(s.raw[j+10])
    }
    for(let j=s.eventsAt;j<s.raw.length;j+=EVENT_SIZE){
      effects.add(s.raw[j])
      if(s.raw[j]===0)weapons.add(s.raw[j+5])
      if(s.raw[j]===6){
        lostPlate||=Boolean(s.raw[j+5]&1)
        lostMask||=Boolean(s.raw[j+5]&2)
      }
    }
  }
  assert.equal(s.phase,COMBAT)
  assert.equal(s.wave,14)
  assert.equal(s.kills+s.remaining,202)
  assert.ok(s.kills>40)
  assert.equal(species.size,SPECIES.length)
  assert.deepEqual(ranks,new Set([1,2,3]))
  assert.ok(lostPlate&&lostMask)
  assert.deepEqual(weapons,new Set([1,2,3,4]))
  assert.ok(effects.has(7)&&effects.has(8))
})
