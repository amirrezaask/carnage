import * as T from 'three'
import {pose,rand} from './art.js'

// Billowing fuel fires and wind-blown embers share a draw across all wrecks.
// The wet streak under each light is broken up by the same world-space grain.
export function firelight(scene,glow,noise){
  const u={time:{value:0},wet:{value:0},wind:{value:0}}
  const capacity=160
  const options={transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:u}
  const sprite=new T.ShaderMaterial({...options,
    vertexShader:`
      varying vec2 uv0;varying float seed;
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=vec2(position.x*instanceMatrix[0].x,position.y*instanceMatrix[1].y);
        gl_Position=projectionMatrix*mv;
        uv0=uv;
        seed=instanceMatrix[2].z;
      }`,
    fragmentShader:noise+`
      uniform float time,wind;
      varying vec2 uv0;varying float seed;
      void main(){
        float y=uv0.y;
        float x=uv0.x-.5-(wind*.31+.09)*y*y;
        vec2 p=vec2(x*4.6+seed*79.,y*3.2-time*2.7);
        float warp=grit(p+time*.43);
        x+=(warp-.5)*(.07+.35*y);
        float heat=.62*grit(p*1.35+warp)+.28*grit(p*3.5+warp)+.10*grit(p*9.);
        float f=1.-y*1.03-abs(x)*(1.25+y*1.3)+.84*(heat-.5);
        float a=smoothstep(.03,.24,f)*smoothstep(0.,.21,y)*(1.-smoothstep(.75,1.,y));
        vec3 col=mix(vec3(.94,.168,.026),vec3(1.,.84,.39),smoothstep(.23,.78,f));
        gl_FragColor=vec4(col,a*.73);
      }`
  })
  const plane=new T.PlaneGeometry(1,1)
  const flame=new T.InstancedMesh(plane,sprite,capacity*3)
  const reflections=new T.InstancedMesh(plane,new T.ShaderMaterial({...options,
    vertexShader:`
      varying vec2 world,tex;varying vec3 tint;
      void main(){
        vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
        world=p.xz*vec2(1.,-1.);
        tex=uv;
        tint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:noise+`
      uniform float wet,time;
      varying vec2 world,tex;varying vec3 tint;
      void main(){
        float grains=paving(world,vec2(47.,84.));
        float puddle=paving(world,vec2(.57))*.62+paving(world,vec2(1.41))*.30+paving(world,vec2(4.,3.))*.08;
        float ripple=grit(vec2(tex.x*8.,tex.y*164.+time*1.9));
        float x=tex.x-.5+.13*(grains-.5)+.055*(ripple-.5);
        float y=tex.y;
        float strength=(.25+.75*wet)*exp(-x*x*27.)*sin(y*3.141592);
        strength*=.045+.78*smoothstep(.51,.91,puddle+.10*wet+.25*(ripple-.5));
        gl_FragColor=vec4(tint,strength*(.2+.65*grains));
      }`
  }),capacity)
  const halos=new T.InstancedMesh(plane,new T.ShaderMaterial({...options,
    uniforms:{glow:{value:glow}},
    vertexShader:`
      varying vec2 tex;varying vec3 tint;
      void main(){
        vec4 mv=modelViewMatrix*instanceMatrix[3];
        mv.xy+=position.xy*instanceMatrix[0].x;
        gl_Position=projectionMatrix*mv;
        tex=uv;tint=instanceColor;
      }`,
    fragmentShader:`
      varying vec2 tex;varying vec3 tint;
      uniform sampler2D glow;
      void main(){
        gl_FragColor=vec4(tint,texture2D(glow,tex).a*.81);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }),capacity)
  const geo=new T.BufferGeometry()
  const origin=new T.BufferAttribute(new Float32Array(capacity*19*4),4)
  geo.setAttribute('origin',origin)
  const embers=new T.Points(geo,new T.ShaderMaterial({...options,
    vertexShader:`
      attribute vec4 origin;
      uniform float time,wind;
      varying float life;
      void main(){
        float t=origin.w;
        life=fract(time*(.51+t*.54)+t*72.);
        vec3 p=origin.xyz;
        p.y+=life*(2.1+t*2.);
        p.x+=sin(t*125.+2.7*life)*(.4+.37*life)+life*wind*1.6;
        p.z+=cos(t*82.+life*7.)*(.25+.32*life);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.5+2.7*t;
      }`,
    fragmentShader:`
      varying float life;
      void main(){
        float a=(1.-smoothstep(.09,.5,length(gl_PointCoord-.5)))*(1.-life);
        gl_FragColor=vec4(1.,.43,.17,a);
      }`
  }))
  for(const [i,obj] of [reflections,flame,embers,halos].entries()){
    obj.renderOrder=[1,4,10,4][i]
    obj.frustumCulled=false
    scene.add(obj)
  }
  const update=state=>{
    u.time.value=state.time
    u.wind.value=state.wind
    u.wet.value=state.rain
  }
  const c=new T.Color()
  update.refresh=lamps=>{
    if(lamps.length>capacity)throw Error('Street lights exceed the visible district')
    reflections.count=halos.count=lamps.length
    flame.count=0
    let points=0
    for(const [i,l] of lamps.entries()){
      const k=l.type==='fire'?1:l.type==='red'?.46:.72
      halos.setMatrixAt(i,pose(l.x,l.y,l.z,0,l.size))
      halos.setColorAt(i,c.setHex(l.color))
      reflections.setMatrixAt(i,pose(l.x-1.04,l.y-1.04,.024,-Math.PI/4,2.1*k,4.62,1,0,-Math.PI/2))
      reflections.setColorAt(i,c.multiplyScalar(k))
      if(l.type!=='fire')continue
      const random=rand(l.seed)
      for(let n=0;n<3;n++)flame.setMatrixAt(flame.count++,pose(l.x+(n-1)*.36,l.y+.08*random(),l.z+.21+random()*.23,0,1.05+random()*.4,1.21+random()*.62,random()))
      for(let n=0;n<19;n++)origin.setXYZW(points++,l.x,l.z,-l.y,random())
    }
    for(const obj of [reflections,halos,flame]){
      obj.instanceMatrix.needsUpdate=true
      if(obj.instanceColor)obj.instanceColor.needsUpdate=true
    }
    origin.needsUpdate=true
    geo.setDrawRange(0,points)
  }
  return update
}
