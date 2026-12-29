import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Color,Frustum,Matrix4,Mesh,Scene} from 'three'
import {Batch,pose} from '../web/art.js'

test('shadow batches reenter a narrow light cone after moving off camera',()=>{
  const beam=new Frustum().setFromProjectionMatrix(new Matrix4().makePerspective(-.3,.3,.3,-.3,.5,13))
  const swarm=new Batch(new Scene(),new Mesh(new BoxGeometry()),320,true)
  const [draw]=swarm.parts
  const tint=new Color(0xffcc00)
  swarm.add(pose(9,4,0),tint)
  swarm.flush()
  assert.ok(draw.frustumCulled)
  assert.ok(!draw.intersectsFrustum(beam))
  swarm.flush()
  assert.equal(draw.visible,false)
  swarm.add(pose(.5,5,0),tint)
  swarm.add(pose(-.8,5,0),tint)
  swarm.flush()
  assert.ok(draw.visible&&draw.intersectsFrustum(beam))
  assert.deepEqual(draw.instanceColor.updateRanges,[{start:0,count:6}])
  assert.deepEqual(draw.instanceMatrix.updateRanges,[{start:0,count:32}])
})
