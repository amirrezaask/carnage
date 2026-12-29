import {test} from 'node:test'
import assert from 'node:assert/strict'
import {StreetAtlas} from '../web/atlas.js'

const city={blocks:12,size:24,span:288}
function make(){
  const calls=[]
  let current=null
  const renderer={
    capabilities:{maxTextureSize:8192},domElement:{clientWidth:1024},
    getRenderTarget:()=>current,setRenderTarget:t=>{current=t},
    getClearAlpha:()=>1,getClearColor(){},setClearColor(){},
    clear(){
      assert.ok(current.scissorTest)
      assert.ok(current.scissor.equals(current.viewport))
      calls.push(current.scissor.toArray())
    }
  }
  const atlas=new StreetAtlas(renderer,city,3,{depthBuffer:false})
  const draws=[]
  const flush=()=>atlas.flush((data,start,end)=>draws.push([...data.subarray(start,end)]))
  return {atlas,calls,draws,flush}
}

test('overlapping marks survive eviction, reverse travel and full laps',()=>{
  const {atlas,calls,draws,flush}=make()
  atlas.follow({x:0,y:0})
  atlas.record(-.25,.25,1,[0,0,9])
  flush()
  assert.equal(new Set(calls.map(c=>c.join())).size,16)
  assert.deepEqual(draws,[[23.75,24.25,9],[23.75,.25,9],[-.25,24.25,9],[-.25,.25,9]])
  const first=draws.splice(0)
  atlas.follow({x:288,y:-288})
  flush()
  assert.equal(calls.length,16)
  assert.equal(draws.length,0)
  for(const x of [24,48,72,96,120]){
    atlas.follow({x,y:0});flush()
  }
  assert.equal(calls.length,16+5*4)
  assert.equal(draws.length,0)
  for(const x of [96,72,48,24,0]){
    atlas.follow({x,y:0});flush()
  }
  assert.deepEqual(draws.flat().sort(),first.flat().sort())
  assert.equal(atlas.pages.filter(Boolean).length,4)
  assert.equal(atlas.renderer.getRenderTarget(),null)
})

test('only new marks are drawn, distant marks queue until arrival and a new run forgets both',()=>{
  const {atlas,draws,flush}=make()
  atlas.follow({x:2,y:4})
  atlas.record(7,7,1,[0,0,1]);flush()
  atlas.record(295,-281,1,[0,0,2]);flush()
  for(let i=0;i<513;i++)atlas.record(120+7,120+6,1,[0,0,i])
  flush()
  assert.deepEqual(draws,[[7,7,1],[7,7,2]])
  atlas.follow({x:120-288,y:120});flush()
  assert.equal(draws[2].length,3*513)
  assert.deepEqual(draws[2].slice(-3),[7,6,512])
  atlas.clear()
  atlas.follow({x:120,y:120});flush()
  atlas.follow({x:2,y:4});flush()
  assert.equal(draws.length,3)
})

test('strafing on either side of a midpoint keeps the resident pages warm',()=>{
  const {atlas,calls,flush}=make()
  atlas.follow({x:0,y:0});flush()
  for(let i=0;i<60;i++){
    atlas.follow({x:i%2?12.4:11.6,y:i%2?-11.6:-12.4})
    flush()
  }
  assert.equal(calls.length,16)
  atlas.follow({x:14,y:0});flush()
  assert.equal(calls.length,20)
  atlas.follow({x:11.6,y:0});flush()
  assert.equal(calls.length,20)
  atlas.follow({x:10,y:0});flush()
  assert.equal(calls.length,24)
})
