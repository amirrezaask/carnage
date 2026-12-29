import * as T from 'three'
import {Batch,pose,meshes,rand,softSpot} from './art.js'
import {Stains} from './stains.js'

const noiseGLSL=`
float gritHash(vec2 p){
 vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float grit(vec2 p){
 vec2 i=floor(p),u=fract(p);
 u=u*u*(3.0-2.0*u);
 return mix(mix(gritHash(i),gritHash(i+vec2(1,0)),u.x),
            mix(gritHash(i+vec2(0,1)),gritHash(i+1.),u.x),u.y);
}
`
function surface(material,wet,stains,type='concrete') {
  material.customProgramCacheKey=()=>type
  material.onBeforeCompile=shader=>{
    shader.uniforms.uWet=wet
    shader.uniforms.uStains={value:stains.texture}
    shader.vertexShader='varying vec2 worldFloor;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      worldFloor=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz*vec2(1,-1);`)
    shader.fragmentShader='varying vec2 worldFloor;uniform float uWet;uniform sampler2D uStains;\n'+noiseGLSL+shader.fragmentShader
    if(type==='markings') {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float wear=.44*grit(worldFloor*vec2(53.,31.))+.38*grit(worldFloor*7.)+.18*grit(worldFloor*vec2(1.7,99.));
      if(wear<.395)discard;
      diffuseColor.rgb*=wear*.96;`)
    }else if(type==='concrete'){
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float broken=grit(worldFloor*vec2(4.,3.));
      float flood=grit(worldFloor*.57)*.62+grit(worldFloor*1.41)*.30+broken*.08;
      float grain=grit(worldFloor*vec2(38.,52.));
      float puddle=smoothstep(.43,.64,flood+.09*uWet);
      diffuseColor.rgb*=vec3(.68,.75,.81)*(.78+.36*broken-.185*puddle);
      vec2 seam=abs(fract(worldFloor/4.+.5)-.5);
      float dirt=1.-smoothstep(.0,.045,min(seam.x,seam.y));
      diffuseColor.rgb*=1.-.44*dirt;`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*.77+.095+.05*grain-.085*puddle,.115,.63);`)
    // Broken streaks beneath the amber service lamps. The normal texture and
    // roughness field interrupt the reflection differently across each slab.
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      vec2 scuff=vec2(broken-.5,grain-.5);
      vec2 depth=30.-abs(worldFloor);
      vec2 dx=abs(mod(worldFloor.yx+3.+depth*.52*sign(worldFloor)+scuff*.34,6.)-3.);
      vec2 bands=exp(-dx*dx/(.22+max(depth,vec2(0.))*.19))*exp(-abs(depth-1.6)*.48);
      float glow=max(bands.x,bands.y)*(.15+.45*grain+.5*puddle);
      totalEmissiveRadiance+=vec3(.54,.185,.049)*glow*(.60+.56*uWet);
      float cold=pow(.5+.5*cos(dot(worldFloor,vec2(.455,-.455))+.21*broken),5.);
      totalEmissiveRadiance+=vec3(.032,.050,.066)*cold*(.16+grain*.36+puddle*.68);
      `)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      vec4 mask=texture2D(uStains,worldFloor/64.+.5);
      float film=max(0.,mask.a-mask.b);
      float acid=mask.g/(.0001+mask.g+mask.r);
      float pigment=.33+.73*(mask.r+mask.g);
      vec3 fluid=mix(vec3(.188,.0007,.005),vec3(.32,.44,.009),acid)*pigment;
      diffuseColor.rgb=mix(diffuseColor.rgb,fluid*(.67+diffuseColor.g*.36),film);
      diffuseColor.rgb*=1.-mask.b;
      totalEmissiveRadiance+=fluid*film*(.092+.18*acid);
      metalnessFactor=mix(metalnessFactor,0.,film);
      roughnessFactor=mix(roughnessFactor,.19+.10*acid,film);`)
  }
}

function vapor(scene) {
  const geo=new T.PlaneGeometry(1,1)
  const uniforms={time:{value:0},mist:{value:.3},wind:{value:.12}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;varying float seed;
      uniform float time;
      void main(){
        uv0=uv;
        seed=fract(dot(instanceMatrix[3].xz,vec2(.147,.2345)));
        vec4 mv=modelViewMatrix*instanceMatrix[3];
        mv.xy+=vec2(position.x*instanceMatrix[0].x,position.y*instanceMatrix[1].y);
        mv.xy+=vec2(.28*sin(.52*time+seed*71.),.21*cos(.73*time+seed*39.));
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 uv0;varying float seed;
      uniform float time,mist,wind;
      ${noiseGLSL}
      void main(){
        vec2 p=uv0*2.-1.;
        vec2 flow=p*vec2(3.2,2.1)+vec2(seed*48.-time*(.17+.18*wind),-time*.43);
        float k=grit(flow*.64+1.23);
        float t=.46*grit(flow+2.6*k)+.27*grit(flow*2.7+1.2)+.18*grit(flow*6.4+k)+.09*grit(flow*13.7);
        vec2 edge=p+(k-.5)*.24;
        float falloff=max(0.,1.-dot(edge,edge));
        float a=smoothstep(.18,.73,t)*falloff*falloff*(.68+mist*.3);
        gl_FragColor=vec4(mix(vec3(.20,.25,.30),vec3(.48,.32,.20),seed)*(.74+.62*t),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const puffs=new T.InstancedMesh(geo,mat,80)
  puffs.count=0
  puffs.renderOrder=3
  puffs.frustumCulled=false
  scene.add(puffs)
  return {uniforms,add(x,y,z,w,h){puffs.setMatrixAt(puffs.count++,pose(x,y,z,0,w,h,1))}}
}

function shower(scene) {
  const n=1550,random=rand(170)
  const a=new Float32Array(n*6)
  for(let i=0;i<n;i++){
    const x=random(),y=random(),layer=random()
    a.set([x,y,layer,x,y,layer+2],i*6)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(a,3))
  const uniforms={time:{value:0},wind:{value:0},rain:{value:.8},flash:{value:0}}
  const mat=new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,uniforms,
    vertexShader:`uniform float time,wind,rain,flash;varying float alpha;
      void main(){
        float endPt=step(1.,position.z);
        float q=position.z-endPt*2.;
        float fall=time*(.75+q*.5);
        float y=fract(position.y+fall)+endPt*(.007+q*.018);
        float x=fract(position.x+time*.033+y*(.055+.12*wind));
        float vis=smoothstep(0.,.07,rain-fract(position.x*11.+position.y*87.));
        alpha=(.06+q*q*.29+flash*.2)*mix(.15,1.,endPt)*vis;
        gl_Position=vec4(x*2.-1.,1.-y*2.,0.,1.);
      }`,
    fragmentShader:`varying float alpha;void main(){gl_FragColor=vec4(.71,.81,.92,alpha);}`
  })
  const line=new T.LineSegments(geo,mat)
  line.renderOrder=20;line.frustumCulled=false;scene.add(line)
  return uniforms
}

export function buildYard(scene,art,renderer) {
  scene.background=new T.Color(0x070c10)
  scene.fog=new T.FogExp2(0x12202b,.005)
  const wet={value:.78}
  const glow=softSpot()
  const steam=vapor(scene),rain=shower(scene)
  const ambient=new T.HemisphereLight(0xbfd9fc,0x524138,1.05)
  const key=new T.DirectionalLight(0xc8dfff,2.12)
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  Object.assign(key.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:.1,far:90})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=.023; key.shadow.bias=-.00016; key.shadow.radius=1.65
  const rim=new T.DirectionalLight(0xa6c9eb,.57)
  rim.position.set(1,2,-3)
  scene.add(key,key.target,rim,ambient)
  const suit=new T.PointLight(0xc2e0ff,13,5.6,2)
  const flash=new T.PointLight(0xff9a34,0,5.1,2)
  scene.add(suit,flash)
  const bulbs=Array.from({length:6},()=>{
    const l=new T.PointLight(0xff9c4a,44,10,2);scene.add(l);return l
  })
  const lamps=[]
  const halo=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false,color:0xff9a42,opacity:.77})
  function lamp(x,y,z){
    const o=new T.Sprite(halo)
    o.position.set(x,z,-y);o.scale.set(2.4,2.4,1)
    o.renderOrder=4;scene.add(o)
    lamps.push({x,y,z,dist:0})
  }
  function staticSet(name,poses,casts=true,receives=true) {
    const b=new Batch(scene,art[name],poses.length,casts)
    for(const entry of poses)b.add(pose(...entry))
    b.flush()
    for(const m of b.parts){
      m.receiveShadow=receives
      m.instanceMatrix.setUsage(T.StaticDrawUsage)
      m.computeBoundingSphere()
      m.frustumCulled=true
    }
  }
  const stains=new Stains(renderer)
  for(const p of meshes(art.Deck))surface(p.material,wet,stains)
  for(const p of meshes(art.Zone))surface(p.material,wet,stains,'markings')
  for(const p of meshes(art.Drain))surface(p.material,wet,stains,'drain')
  const tiles=[],grates=[],zones=[]
  for(let x=-8;x<8;x++)for(let y=-8;y<8;y++)
    tiles.push([4*x+2,4*y+2,0,(x*13+y*7)%4*Math.PI/2])
  for(let i=-2;i<=2;i++)for(let j=-8;j<8;j++)
    grates.push([4*j+2,12*i+.5,.003,Math.PI/2])
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    zones.push([18*i+3.17,18*j-3.87,.008,0,.84])
  staticSet('Deck',tiles,false)
  staticSet('Drain',grates,false)
  staticSet('Zone',zones,false)
  for(let side=0;side<4;side++){
    const far=side<2, yaw=side*Math.PI/2
    const c=Math.cos(yaw),s=Math.sin(yaw)
    const at=(x,y)=>[x*c-y*s,x*s+y*c]
    const wall=[],pipes=[],crates=[],lights=[]
    for(let i=-5;i<5;i++){
      const y=i*6+3
      wall.push([...at(31.3,y),0,yaw,1,far?1:.13,1])
      if(far){
        pipes.push([...at(32.76,y-3),5.24,yaw+Math.PI/2,7,7,7,-Math.PI/2])
        pipes.push([...at(33.94,y-3),4.82,yaw+Math.PI/2,7,7,7,-Math.PI/2])
        lamp(...at(30.35,y-2.83),2.6)
        steam.add(...at(28.55,y),1.04,7.3,3.8)
        steam.add(...at(28.99,y-1.65),1.78,5.4,3.8)
        if(i%2===0) {
          crates.push([...at(29.76,y),0,yaw,1.46])
          lights.push([...at(29.76,y),.46,yaw,1.5])
        }
      } else {
        pipes.push([...at(30.92,y-3),.4,yaw+Math.PI/2,7,7,7,-Math.PI/2])
        lamp(...at(30.43,y-2.83),.54)
        steam.add(...at(30.1,y),.24,5.2,2.45)
      }
    }
    staticSet('Turbine',wall)
    staticSet('Pipe',pipes)
    if(crates.length){staticSet('DepotCrate',crates);staticSet('WorkLight',lights)}
  }
  return {flash,glow,key,stains,update(state,lightning,width){
    const f=lightning?state.flash:0
    const x=state.x, y=state.y
    key.position.set(x-14,26,-y-12)
    key.target.position.set(x,0,-y)
    key.intensity=2.1+f*7.5
    ambient.intensity=1.04+f*1.3
    suit.position.set(x-.54,3.25,-y+.6)
    wet.value=state.rain
    scene.fog.density=.0035+.0038*state.mist
    for(const l of lamps) l.dist=(x-l.x)**2+(y-l.y)**2
    lamps.sort((a,b)=>a.dist-b.dist)
    for(let i=0;i<bulbs.length;i++){
      const l=lamps[i]
      bulbs[i].position.set(l.x-Math.sign(l.x)*.39,l.z,-l.y+Math.sign(l.y)*.39)
      bulbs[i].intensity=(l.z>1?48:9)*Math.min(1,Math.max(0,(width*.85+3-Math.sqrt(l.dist))/7))
    }
    steam.uniforms.time.value=rain.time.value=state.time
    steam.uniforms.wind.value=rain.wind.value=state.wind
    steam.uniforms.mist.value=state.mist
    rain.rain.value=state.rain;rain.flash.value=f
  }}
}
