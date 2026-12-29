import * as T from 'three'
import {Batch} from './art.js'
import {SPECIES} from './runtime.js'

export const PITCH=.846
const extent=36, depth=2.8
const shear=Math.SQRT1_2/Math.tan(PITCH)

export function remains(batch,n){
  return {
    bodies:SPECIES.map(k=>batch(k+'Fallen',n)),
    pieces:SPECIES.map(k=>[0,1,2].map(j=>batch(k+'_Part'+j,n))),
    organs:Array.from({length:4},(_,i)=>batch('Viscera'+i,n)),
    scrap:['Plate','Mask'].map(k=>batch(k,n))
  }
}

// The camera pans and zooms but never turns. Project the actual posed meshes
// into the street along its view rays. Store surface properties, not a lit image,
// so a muzzle flash or lightning still lights the oldest piles in the run.
function capture(source){
  return new T.ShaderMaterial({
    glslVersion:T.GLSL3,side:source.side,
    defines:{...(source.map?{SKIN:1}:{}),...(source.normalMap?{DETAIL:1}:{})},
    uniforms:{skin:{value:source.map},detail:{value:source.normalMap},
      base:{value:source.color},rough:{value:source.roughness??.7}},
    vertexShader:`
      out vec2 tex;
      out vec3 tint,n,p;
      void main(){
        p=(instanceMatrix*vec4(position,1.)).xyz;
        mat3 basis=mat3(instanceMatrix);
        n=basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        tint=instanceColor;
        tex=uv;
        gl_Position=vec4((vec2(p.x,-p.z)+p.y*${shear})/${extent.toFixed(1)},1.-2.*p.y/${depth},1.);
      }`,
    fragmentShader:`
      uniform vec3 base;
      uniform sampler2D skin,detail;
      uniform float rough;
      in vec2 tex;
      in vec3 tint,n,p;
      layout(location=0) out vec4 paint;
      layout(location=1) out vec4 relief;
      void main(){
        vec3 color=base*tint;
        #ifdef SKIN
          vec4 hide=texture(skin,tex);
          if(hide.a<.38) discard;
          color*=hide.rgb;
        #endif
        vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
        #ifdef DETAIL
          vec3 a=cross(dFdy(p),normal),b=cross(normal,dFdx(p));
          vec2 u=dFdx(tex),v=dFdy(tex);
          vec3 t=a*u.x+b*v.x;
          vec3 bit=a*u.y+b*v.y;
          float s=inversesqrt(max(1e-14,max(dot(t,t),dot(bit,bit))));
          vec3 m=texture(detail,tex).xyz*2.-1.;
          normal=normalize(mat3(t*s,bit*s,normal)*m);
        #endif
        paint=vec4(sqrt(max(color,vec3(0.))),p.y/${depth});
        relief=vec4(normal*.5+.5,rough);
      }`
  })
}

function relight(target){
  const mat=new T.MeshStandardMaterial({map:target.textures[0]})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uRelief={value:target.textures[1]}
    shader.fragmentShader='uniform sampler2D uRelief;uniform mat4 projectionMatrix;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 paint=texture2D(map,vMapUv);
        if(paint.a<.004)discard;
        diffuseColor=vec4(paint.rgb*paint.rgb,1.);
        vec4 relief=texture2D(uRelief,vMapUv);
        // Keep the correct depth against boots, active bodies and railings.
        float lift=paint.a*${depth/Math.sin(PITCH)};
        gl_FragDepth=gl_FragCoord.z+.5*projectionMatrix[2][2]*lift;`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=relief.a;')
      .replace('#include <normal_fragment_begin>',`
        vec3 normal=normalize(mat3(viewMatrix)*(relief.xyz*2.-1.));
        vec3 nonPerturbedNormal=normal;`)
  }
  return mat
}

export class RemainsLayer {
  constructor(scene,renderer,art){
    this.renderer=renderer
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
    const n=Math.min(renderer.capabilities.maxTextureSize,window.innerWidth<760?2048:4096)
    this.target=new T.WebGLRenderTarget(n,n,{count:2,depthBuffer:true,stencilBuffer:false})
    this.surface=new T.Mesh(new T.PlaneGeometry(extent*2,extent*2),relight(this.target))
    this.surface.rotation.x=-Math.PI*.5
    this.surface.receiveShadow=true
    scene.add(this.surface)
    this.batches=[]
    const materials=new Map()
    this.kit=remains((key,capacity)=>{
      const batch=new Batch(this.scene,art[key],capacity,false)
      for(const m of batch.parts){
        m.setColorAt(0,new T.Color(1,1,1))
        if(!materials.has(m.material))materials.set(m.material,capture(m.material))
        m.material=materials.get(m.material)
      }
      this.batches.push(batch)
      return batch
    },64)
    this.clear()
  }
  clear(){
    this.needsClear=true
    this.surface.visible=false
    this.total=0
  }
  save(count){
    if(!count)return
    const r=this.renderer,prior=r.getRenderTarget()
    r.setRenderTarget(this.target)
    if(this.needsClear){
      const alpha=r.getClearAlpha(),color=r.getClearColor(new T.Color())
      r.setClearColor(0,0)
      r.clear(true,true,false)
      r.setClearColor(color,alpha)
      this.needsClear=false
    }
    for(const batch of this.batches)batch.flush()
    r.render(this.scene,this.camera)
    r.setRenderTarget(prior)
    this.total+=count
    this.surface.visible=true
  }
}
