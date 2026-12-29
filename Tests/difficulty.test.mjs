import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {initial,presets,valid,profile,recordKey,countAt,which,settings,draft,duration} from '../web/difficulty.js'
import {createSimulation,COMBAT,DEPLOY,HOME,BUY,NEXT,SHOP,AIRSTRIKE,SHOCKWAVE} from '../web/runtime.js'
import {clearWave} from '../web/review.js'

const wasm=await readFile(new URL('../dist/review/carnage.wasm',import.meta.url))
const classic=presets[1][1]

test('the default is All out and a custom setup survives a preset comparison',()=>{
  assert.deepEqual(initial,[160,115,115,100,125,100,100,100])
  const menu=draft(null,null)
  assert.deepEqual(menu.values,initial)
  assert.deepEqual([1,5,10].map(n=>countAt(n,initial[0])),[42,157,301])
  menu.set(4,180)
  const edited=menu.values
  assert.equal(which(edited),-1)
  menu.select(1)
  assert.deepEqual(menu.values,classic)
  assert.notEqual(recordKey(edited),recordKey(classic))
  menu.select(4)
  assert.deepEqual(menu.values,edited)
  const again=draft(classic,menu.custom)
  again.select(4)
  assert.deepEqual(again.values,edited)
  again.set(4,125)
  assert.equal(which(again.values),3)
  for(const broken of [null,{},[],[...classic,100],classic.map(()=>NaN),Array(8),classic.map(String)]){
    assert.equal(valid(broken),false)
    assert.deepEqual(profile(broken),initial)
  }
})

test('the slider limits match the Rust checks for every parameter',async()=>{
  const {instance}=await WebAssembly.instantiate(wasm)
  const {carnage_deploy:deploy,carnage_action:action}=instance.exports
  for(const [i,[name,min,max]] of settings.entries()){
    for(const n of [min-5,min,min+1,max,max+5]){
      const values=classic.with(i,n)
      assert.equal(Boolean(deploy(99,...values)),valid(values),name+' '+n)
      action(HOME,0)
    }
  }
})

test('all presets start a real run and stay locked until returning home',async()=>{
  const {action,tick,rules}=await createSimulation(wasm)
  for(const [name,v] of presets){
    assert.ok(action(DEPLOY,34,v))
    const s=tick(1/30)
    assert.equal(s.phase,COMBAT)
    assert.equal(s.remaining,countAt(1,v[0]),name)
    assert.ok(Math.abs(s.guns[0].damage-36*v[5]/100)<.001)
    assert.equal(action(DEPLOY,45,[...initial]),false)
    assert.equal(rules.air,duration(150,v[6]))
    assert.ok(action(AIRSTRIKE)&&action(SHOCKWAVE))
    tick(1/60)
    assert.ok(Math.abs(s.air-rules.air)<.02)
    assert.ok(Math.abs(s.shock-rules.shock)<.02)
    action(HOME)
  }
  assert.equal(action(DEPLOY,49,classic.with(1,NaN)),false)
  assert.ok(action(DEPLOY,47))
  assert.equal(tick().remaining,42)
})

test('a tuned deployment preserves the live count and paid weapon stats in the armory',async()=>{
  const sim=await createSimulation(wasm)
  const v=[160,80,75,60,50,175,155,100]
  assert.ok(sim.action(DEPLOY,814,v))
  const s=sim.tick()
  v.fill(100)
  clearWave(sim)
  assert.equal(s.phase,SHOP)
  assert.equal(s.kills,42)
  assert.equal(s.cash,420)
  assert.equal(sim.action(DEPLOY,100,classic),false)
  assert.ok(sim.action(BUY,2))
  assert.ok(sim.action(NEXT))
  sim.tick()
  assert.equal(s.wave,2)
  assert.equal(s.remaining,70)
  assert.equal(s.cash,80)
  assert.equal(s.guns[2].damage,52.5)
  assert.ok(Math.abs(s.guns[2].next-63)<.001)
})

test('changing game speed preserves a real second of lightning',async()=>{
  const {action,tick}=await createSimulation(wasm)
  for(const speed of [50,80,100,115,150,175]){
    const v=[50,50,50,100,25,100,100,speed]
    assert.ok(action(DEPLOY,483,v))
    const s=tick()
    let first=-1,last=-1
    for(let i=0;i<330;i++){
      tick(1/60)
      assert.equal(s.phase,COMBAT)
      if(s.flash>0){
        if(first===-1)first=i
        last=i
      }
    }
    assert.ok(Math.abs(s.time-5.5*speed/100)<.012)
    assert.ok(Math.abs(first-239)<=1,speed+'% strike at '+first)
    assert.ok(Math.abs(last-first+1-60)<=1,speed+'% duration '+(last-first+1))
    action(HOME)
  }
})

test('the review replay earns the rifle under the default rules',async()=>{
  const sim=await createSimulation(wasm)
  assert.ok(sim.action(DEPLOY,1803))
  const s=sim.tick()
  clearWave(sim)
  assert.equal(s.phase,SHOP)
  assert.equal(s.cash,420)
  assert.equal(s.kills,42)
  assert.equal(s.guns[2].price,340)
  assert.ok(sim.action(BUY,2))
  assert.ok(sim.action(NEXT))
  sim.tick()
  assert.equal(s.slot,2)
  assert.equal(s.cash,80)
  assert.equal(s.remaining,70)
})
