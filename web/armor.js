import {Matrix4} from 'three'
import {meshes,pose} from './art.js'
import {SPECIES} from './runtime.js'

// [depth, height, width, forward offset, height offset, pitch]. The cropped
// pressure suit lies over a quadruped's back and wraps a biped's rib cage.
const fittings={
  Runner:  [[.53,.81,.72, .01,.058,1.42],[.53,.435,.47, .12,.028,-.22]],
  Brute:   [[.92,1.07,1.26,-.04,-.11,.26],[.7,.67,.67,.055,.049,-.13]],
  Spitter: [[.58,.72,.61,.0,.072,1.68],[.5,.4,.55,-.03,.044,-.1]],
  Leaper:  [[.58,.76,.83,.05,.058,1.99],[.52,.41,.42,.056,.025,-.04]],
  Stalker: [[.57,.84,.83,-.06,.02,1.68],[.58,.5,.5,.087,.085,-.18]],
  Stinger: [[.38,.67,.52,0,.074,1.56],[.39,.31,.4,.003,.022,-.07]],
  Ravager: [[.69,1.03,.96,-.062,.018,1.46],[.59,.48,.53,-.075,.095,-.29]],
  Bellower:[[.87,1.04,1.14,.11,-.09,.12],[.68,.54,.56,-.054,.05,-.5]],
  Hound:   [[.47,.56,.63,.03,.067,1.44],[.55,.44,.53,.094,.018,-.22]],
  Weaver:  [[.59,.78,.76,.032,.105,1.56],[.52,.47,.59,.041,.045,-.1]],
  Husk:    [[.66,.68,.89,.172,-.036,.12],[.45,.38,.46,.046,.054,-.14]],
  Shade:   [[.84,.85,1.18,.706,-.49,-.13],[.92,.76,.84,.326,-.321,-.49]]
}

// Source sockets are baked for the stationary rig and every stride in Blender.
// Both the field guide and the instanced swarm use the exact same mounting.
export function mounts(name,pins){
  if(pins?.length!==9)throw Error('Missing armor sockets on '+name)
  const [x,y,z,neckX,neckY,neckZ,hx,hy,hz]=pins
  const side=Math.atan2(hy-y,Math.max(.22,hx-x))
  return fittings[name].map(([d,h,w,a,b,pitch],i)=>{
    const u=i?hx:(x+neckX)*.5
    const v=i?hy:(y+neckY)*.5
    const height=i?hz:(z+neckZ)*.5
    return pose(u+a*Math.cos(side),v+a*Math.sin(side),height+b,side,d,h,w,pitch).clone()
  })
}

export function prepareArmor(art){
  for(const name of SPECIES){
    for(const obj of [art[name],...art[name+'Motion']]){
      const source=obj===art[name]?obj.getObjectByName(name):obj
      obj.userData.kit=mounts(name,source.userData.mounts)
    }
  }
  for(const piece of ['Plate','Mask']){
    const visor=piece==='Mask'
    for(const mesh of meshes(art[piece])){
      const m=mesh.material
      m.color.setScalar(visor?2.36:2.08)
      m.metalness=.69
      m.roughness=.77
      m.emissive.set(visor?0xff2409:0xff9a22)
      m.emissiveIntensity=visor?5:3.3
      m.customProgramCacheKey=()=>piece
      // Retain every illuminated slit, including blue LEDs in the source kit.
      m.onBeforeCompile=shader=>{
        // A red sight line and paired ochre hazard bands read at combat zoom.
        shader.vertexShader='varying vec3 kitPos;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n kitPos=position;')
        shader.fragmentShader='varying vec3 kitPos;\n'+shader.fragmentShader
        const bars=visor?`
          float sight=1.-smoothstep(.023,.037,abs(kitPos.y-.035-.20*abs(kitPos.z)));
          totalEmissiveRadiance+=vec3(3.9,.034,.009)*sight*smoothstep(.02,.23,kitPos.x);
          diffuseColor.rgb*=vec3(1.25,.78,.72);`:`
          float trim=1.-smoothstep(.036,.047,abs(abs(kitPos.z)-.312));
          float hatch=smoothstep(.10,.19,fract((kitPos.x+kitPos.y*.36)*8.));
          float band=trim*smoothstep(.01,.25,kitPos.x)*hatch;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.38,.023),band);
          totalEmissiveRadiance+=vec3(.48,.16,.002)*band;`
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #ifdef USE_EMISSIVEMAP
            vec3 diode=texture2D(emissiveMap,vEmissiveMapUv).rgb;
            totalEmissiveRadiance*=max(diode.r,max(diode.g,diode.b));
          #endif`+bars)
      }
    }
  }
}

export function previewKit(art,key,model){
  return art[key].userData.kit.map((local,i)=>{
    const equipment=art[i?'Mask':'Plate'].clone()
    equipment.matrixAutoUpdate=false
    equipment.matrix.copy(local)
    model.add(equipment)
    return equipment
  })
}

const world=new Matrix4()
export class Armor {
  constructor(art,batch){
    this.kits=SPECIES.map(name=>[...art[name+'Motion'],art[name]].map(p=>p.userData.kit))
    this.plate=batch(art.Plate,320,true)
    this.mask=batch(art.Mask,320,true)
  }
  add(k,frame,rank,matrix){
    if(rank<2)return
    const [vest,helmet]=this.kits[k][frame]
    this.plate.add(world.multiplyMatrices(matrix,vest))
    if(rank>2)this.mask.add(world.multiplyMatrices(matrix,helmet))
  }
}
