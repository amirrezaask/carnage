// Perspective inserts only. Gameplay keeps the game's exact orthographic
// camera, lighting, fog mask, support markers and in-game renderer.
import * as T from 'three'

function focusPass(width,height){
  const scene=new T.Scene(),camera=new T.Camera()
  const color=new T.WebGLRenderTarget(width,height,{
    type:T.HalfFloatType,samples:2,depthTexture:new T.DepthTexture(width,height),
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const uniforms={
    src:{value:color.texture},depth:{value:color.depthTexture},texel:{value:new T.Vector2(1/width,1/height)},
    focus:{value:1},aperture:{value:1},exposure:{value:1}
  }
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;
      void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 uv0;
      uniform sampler2D src,depth;
      uniform vec2 texel;
      uniform float focus,aperture,exposure;
      float zAt(vec2 st){
        float z=texture2D(depth,st).r;
        return (.075*95.)/(95.-z*(95.-.075));
      }
      void main(){
        float z=zAt(uv0);
        float radius=min(27.,aperture*abs(1.-focus/z));
        vec3 col=texture2D(src,uv0).rgb;
        if(radius>1.){
          // Round highlights and a soft guard at the silhouettes of the
          // in-focus character. Sample lower mip levels for wide apertures.
          vec2 off=vec2(1.,0.);
          float count=1.;
          for(int i=1;i<=21;i++){
            off=mat2(-.73737,.67549,-.67549,-.73737)*off;
            vec2 tap=uv0+texel*off*(radius*sqrt(float(i)/21.));
            float d=zAt(tap);
            float w=z>focus?mix(.014,1.,smoothstep(.0,.32,abs(1.-focus/d))):1.;
            vec3 c=textureLod(src,tap,max(0.,log2(radius)-2.)).rgb;
            float peak=max(c.x,max(c.y,c.z));
            w*=1.+min(peak,1.)*1.6;
            col+=w*c;count+=w;
          }
          col/=count;
        }
        vec3 halo=.5*textureLod(src,uv0,4.).rgb+.5*textureLod(src,uv0,6.).rgb;
        col+=clamp(halo-.085,vec3(0.),vec3(.88))*.29;
        vec2 st=uv0-.5;
        col*=exposure*(1.-1.42*dot(st,st));
        gl_FragColor=vec4(max(col,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  screen.frustumCulled=false
  scene.add(screen)
  return {scene,camera,uniforms,color}
}

export function lens(view,canvas){
  const {renderer}=view
  const camera=new T.PerspectiveCamera(36,canvas.clientWidth/canvas.clientHeight,.075,95)
  const frame={shot:null}
  const amber=new T.PointLight(0xff6a20,0,9),ice=new T.PointLight(0x99dfff,0,10)
  let post
  view.film=(scene,iso,s)=>{
    const shot=frame.shot
    if(!shot)return renderer.render(scene,iso)
    post??=focusPass(canvas.width,canvas.height)
    const {at,from,fov=36,roll=0,aperture=14,focus=0,exposure=.92,warm=13,cold=11,fog=.079}=shot
    const toWorld=([x,h,y])=>new T.Vector3(s.x+x,h,-s.y-y)
    const center=toWorld(at)
    camera.position.copy(toWorld(from))
    camera.fov=fov
    camera.lookAt(center)
    camera.rotateZ(roll)
    camera.updateProjectionMatrix()
    const {uniforms}=post
    uniforms.focus.value=camera.position.distanceTo(center)+focus
    uniforms.aperture.value=aperture
    uniforms.exposure.value=exposure
    const side=new T.Vector3().subVectors(camera.position,center).setY(0).normalize()
    const right=new T.Vector3(side.z,0,-side.x)
    amber.position.copy(center).addScaledVector(right,1.35).addScaledVector(side,-.9)
    amber.position.y+=.46
    amber.intensity=warm
    ice.position.copy(center).addScaledVector(right,-1.62).addScaledVector(side,-.72)
    ice.position.y+=.96
    ice.intensity=cold
    const masks=scene.children.filter(m=>m.renderOrder===8||m.renderOrder===9)
    for(const m of masks)m.visible=false
    // The light starts at the end of the weapon for the close shots.
    const torch=scene.children.find(m=>m.isSpotLight)
    torch.position.set(s.x+s.ax*1.41,1.52,-s.y-s.ay*1.41)
    torch.intensity=62
    const density=scene.fog.density
    scene.fog.density=fog
    scene.add(amber,ice)
    renderer.setRenderTarget(post.color)
    renderer.clear()
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(post.scene,post.camera)
    scene.remove(amber,ice)
    for(const m of masks)m.visible=true
    scene.fog.density=density
  }
  renderer.setPixelRatio(2)
  return frame
}
