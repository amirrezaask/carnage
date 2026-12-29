import * as T from 'three'
import {pose,rand,softSpot} from './art.js'
import {firelight} from './firelight.js'
import {district} from './district.js'
import {blackout} from './blackout.js'
import {TITLE} from './runtime.js'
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
// Wrap both neighbors of a noise cell so the wet patches and worn paint
// meet at the seam in the same way as they do within a block.
function pavementNoise(span){
  return noiseGLSL+`
    float paving(vec2 pos,vec2 rate){
      vec2 period=round(rate*${span.toFixed(1)});
      vec2 p=pos*(period/${span.toFixed(1)});
      vec2 u=fract(p);u=u*u*(3.-2.*u);
      vec2 halfCycle=floor(period*.5);
      vec2 a=mod(floor(p)+halfCycle,period)-halfCycle;
      vec2 b=mod(floor(p)+1.+halfCycle,period)-halfCycle;
      return mix(mix(gritHash(a),gritHash(vec2(b.x,a.y)),u.x),
        mix(gritHash(vec2(a.x,b.y)),gritHash(b),u.x),u.y);
    }
  `
}

function surface(material,wet,stains,type='concrete') {
  material.customProgramCacheKey=()=>type
  material.onBeforeCompile=shader=>{
    shader.uniforms.uWet=wet
    shader.uniforms.uStains={value:stains.texture}
    shader.vertexShader='varying vec2 worldFloor;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      worldFloor=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz*vec2(1,-1);`)
    shader.fragmentShader='varying vec2 worldFloor;uniform float uWet;uniform sampler2D uStains;\n'+pavementNoise(stains.city.span)+shader.fragmentShader
    if(type==='markings') {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float wear=.44*paving(worldFloor,vec2(53.,31.))+.38*paving(worldFloor,vec2(7.))+.18*paving(worldFloor,vec2(1.7,99.));
      if(wear<.402)discard;
      diffuseColor.rgb*=wear*.74;`)
    }else if(type==='concrete'||type==='asphalt'){
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float broken=paving(worldFloor,vec2(4.,3.));
      float flood=paving(worldFloor,vec2(.57))*.62+paving(worldFloor,vec2(1.41))*.30+broken*.08;
      float grain=paving(worldFloor,vec2(38.,52.));
      float puddle=smoothstep(.43,.64,flood+.09*uWet);
      diffuseColor.rgb*=vec3(.67,.75,.84)*(.77+.36*broken-.28*puddle);
      diffuseColor.rgb*=mix(vec3(.81),vec3(1.13),paving(worldFloor,vec2(.31)));`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor*.52+.096+.081*grain-.17*puddle,.103,.58);`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float cold=pow(.5+.5*cos(dot(worldFloor,vec2(1.,-1.)*${Math.PI*2*21/stains.city.span})+.23*broken),5.);
      totalEmissiveRadiance+=vec3(.009,.017,.024)*cold*(.16+grain*.36+puddle*.68);
      `)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      vec4 mask=texture2D(uStains,worldFloor/${stains.atlas.span.toFixed(1)});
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

function vapor(scene,span) {
  const geo=new T.PlaneGeometry(1,1)
  const uniforms={time:{value:0},mist:{value:.3},wind:{value:.12}}
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;varying float seed;
      uniform float time;
      void main(){
        uv0=uv;
        seed=fract(dot(instanceMatrix[3].xz,vec2(42.,68.)/${span.toFixed(1)}));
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
  const puffs=new T.InstancedMesh(geo,mat,192)
  puffs.count=0
  puffs.renderOrder=3
  puffs.frustumCulled=false
  scene.add(puffs)
  return {uniforms,reset(){puffs.count=0},add(x,y,z,w,h){
    puffs.setMatrixAt(puffs.count++,pose(x,y,z,0,w,h,1))
    puffs.instanceMatrix.needsUpdate=true
  }}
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
        float base=fract(position.y+fall);
        float drop=endPt*(.007+q*.018);
        float slant=.055+.12*wind;
        float x=fract(position.x+time*.033+base*slant)+drop*slant;
        float y=base+drop;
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


export function buildStreet(scene,art,renderer,city){
  scene.background=new T.Color(0x04080b)
  scene.fog=new T.FogExp2(0x0d1822,.005)
  const wet={value:.78}
  const glow=softSpot()
  const steam=vapor(scene,city.span),rain=shower(scene),shade=blackout(scene)
  const ambient=new T.HemisphereLight(0xbfd9fc,0x524138,.42)
  const key=new T.DirectionalLight(0xb3d6fd,.92)
  key.castShadow=true
  key.shadow.mapSize.set(2048,2048)
  Object.assign(key.shadow.camera,{left:-20,right:20,top:20,bottom:-20,near:.1,far:90})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias=.023;key.shadow.bias=-.00016;key.shadow.radius=1.65
  const rim=new T.DirectionalLight(0x93bded,.52)
  rim.position.set(1,2,-3)
  scene.add(key,key.target,rim,ambient)
  const suit=new T.PointLight(0xc3e0ff,36,6.1,2)
  const torch=new T.SpotLight(0xe4f3ff,132,13.4,.455,.66,1.74)
  torch.castShadow=true
  torch.shadow.mapSize.set(1024,1024)
  torch.shadow.camera.near=.48
  torch.shadow.bias=-.0002;torch.shadow.normalBias=.018
  const flash=new T.PointLight(0xff9a34,0,5.1,2)
  scene.add(suit,torch,torch.target,flash)
  const bulbs=Array.from({length:5},()=>{
    const l=new T.PointLight(0xff9c4a,0,8.5,2);scene.add(l);return l
  })
  const lamps=[]
  function lamp(x,y,z,color,strength,type){
    const size=type==='red'?1.68:type==='fire'?3.6:2.5
    const ix=Math.round(x*256),iy=Math.round(y*256),span=city.span*256
    const seed=((ix%span+span)%span)*391+(iy%span+span)%span
    lamps.push({x,y,z,color,strength,type,dist:0,size,seed})
  }
  const stains=new Stains(renderer,city)
  const blocks=district(scene,{...art,glow},city,(mat,type)=>surface(mat,wet,stains,type),lamp,steam)
  const fires=firelight(scene,glow,pavementNoise(city.span))
  function follow(x,y){
    if(!blocks.follow(x,y))return
    lamps.length=0
    steam.reset()
    blocks.populate()
    fires.refresh(lamps)
  }
  follow(city.cornerX,city.cornerY)
  return {flash,glow,key,stains,pulse:new T.Vector3(),update(s,lightning,width,height){
    const f=lightning?Math.min(1,s.flash*1.65):0
    const x=s.x,y=s.y,title=s.phase===TITLE
    follow(x,y)
    key.position.set(x-14,26,-y-12)
    key.target.position.set(x,0,-y)
    key.intensity=(title?2.16:.91)+f*5.2
    ambient.intensity=(title?.78:.42)+f*.94
    scene.environmentIntensity=(title?.38:.17)+.29*f
    suit.position.set(x-.54,2.95,-y+.6)
    torch.position.set(x+s.ax*.54+s.ay*.07,1.62,-y-s.ay*.54+s.ax*.07)
    torch.target.position.set(x+s.ax*7.6,.18,-y-s.ay*7.6)
    torch.intensity=title?87:139
    wet.value=s.rain
    scene.fog.density=.0035+.0038*s.mist
    for(const l of lamps)l.dist=(x-l.x)**2+(y-l.y)**2
    lamps.sort((a,b)=>a.dist-b.dist)
    for(let i=0;i<bulbs.length;i++){
      const l=lamps[i]
      const flicker=l.type==='fire'?1+.12*Math.sin(s.time*14+l.seed)+.094*Math.sin(s.time*32+l.seed*.37):1
      bulbs[i].position.set(l.x,l.z,-l.y)
      bulbs[i].color.setHex(l.color)
      bulbs[i].intensity=l.strength*Math.min(1,Math.max(0,(width*.68+5-Math.sqrt(l.dist))/7))*flicker
      bulbs[i].intensity*=Math.min(1,(Math.sqrt(lamps[bulbs.length].dist)-Math.sqrt(l.dist))/1.4)
    }
    steam.uniforms.time.value=rain.time.value=s.time
    steam.uniforms.wind.value=rain.wind.value=s.wind
    steam.uniforms.mist.value=s.mist
    rain.rain.value=s.rain;rain.flash.value=f
    fires(s)
    shade(s,width,height,f,flash,this.pulse)
  }}
}
