import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {opening,street,rush,finale,teaser} from '../web/film/shots.js'
import {ACTOR_SIZE,COMBAT,createSimulation} from '../web/runtime.js'

const wasm=await readFile(new URL('../dist/review/carnage.wasm',import.meta.url))

test('the five film reels stay frame accurate and fit the native audio bridge',()=>{
  const counts=[opening,street,rush,finale,teaser].map(reel=>{
    let frames=0
    for(const [length,start]of reel){
      assert.ok(Number.isInteger(length)&&length>1)
      assert.equal(typeof start,'function')
      frames+=length
    }
    const bytes=44+frames*1600*2*2
    assert.ok(4*Math.ceil(bytes/3)<8000000)
    return frames
  })
  assert.deepEqual(counts,[336,384,432,288,576])
  assert.equal(counts.slice(0,4).reduce((a,b)=>a+b)/30,48)
  assert.equal(counts.at(-1)/30,19.2)
})

test('camera trials put each swarm at the filmed crossing, including the last block',async()=>{
  const {action,tick,city}=await createSimulation(wasm)
  for(const [key,n,block]of [[101,44,7],[105,86,42],[102,240,51],[101,44,144]]){
    assert.ok(action(key,block))
    const s=tick()
    assert.equal(s.phase,COMBAT)
    assert.equal(s.count,n)
    assert.ok(Math.abs((s.x-city.cornerX)/city.size-(block-1)%city.blocks)<.00001)
    assert.ok(Math.abs((s.y-city.cornerY)/city.size-Math.floor((block-1)/city.blocks))<.00001)
    for(let i=s.actorsAt;i<s.boltsAt;i+=ACTOR_SIZE){
      assert.ok(Math.hypot(s.raw[i]-s.x,s.raw[i+1]-s.y)<15.2)
    }
  }
})

test('advancing the storm cue keeps all combat positions and the run clock unchanged',async()=>{
  const {action,tick}=await createSimulation(wasm)
  assert.ok(action(105))
  const s=tick()
  const actors=s.raw.slice(s.actorsAt,s.boltsAt)
  assert.equal(s.flash,0)
  assert.equal(action(107,481),false)
  assert.ok(action(107,480))
  tick()
  assert.equal(s.time,0)
  assert.deepEqual(s.raw.slice(s.actorsAt,s.boltsAt),actors)
  assert.ok(tick(1/120).flash>.96)
})
