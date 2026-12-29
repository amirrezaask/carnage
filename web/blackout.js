import * as T from 'three'
import {PITCH} from './remains.js'
import {TITLE} from './runtime.js'

// Convert the orthographic view back to metres. The pool, beam and flash
// keep the same reach when zooming or switching between portrait and desktop.
export function blackout(scene,fog){
  const u={
    windowSize:{value:new T.Vector2()},aim:{value:new T.Vector2()},strike:{value:0},
    pulse:{value:new T.Vector3()},title:{value:0},haze:{value:0},time:{value:0},
    impact:{value:new T.Vector3()}
  }
  const shade=new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,uniforms:u,
    vertexShader:`
      uniform vec2 windowSize;
      varying vec2 offset;
      void main(){
        gl_Position=vec4(position.xy,0.,1.);
        vec2 screen=position.xy*windowSize*.5;
        float fy=(screen.y+.22)/${Math.sin(PITCH).toFixed(7)};
        offset=.70710678*vec2(fy+screen.x,fy-screen.x);
      }`,
    fragmentShader:`
      varying vec2 offset;
      uniform vec2 aim;
      uniform vec3 impact,pulse;
      uniform float strike,title,haze,time;
      void main(){
        float d=length(offset);
        float forward=dot(aim,offset);
        float side=abs(dot(vec2(-aim.y,aim.x),offset));
        float angle=side/(.23+max(0.,forward));
        float pool=1.-smoothstep(2.15,5.75,d);
        float shaft=1.-smoothstep(.21,.5,angle);
        shaft*=smoothstep(.24,1.3,forward)*(1.-smoothstep(6.7,12.25,forward));
        float flash=impact.z*(1.-smoothstep(.52,5.15,length(offset-impact.xy)));
        float wave=pulse.z*(1.-smoothstep(4.,8.,length(offset-pulse.xy)));
        float reveal=max(pool,max(shaft,max(flash,wave)));
        float dark=mix(.91,.02,reveal)*(1.-strike);
        dark*=mix(1.,.195,title);
        float fringe=.0015*sin(d*9.1+time);
        vec3 air=vec3(.008,.015,.022)+vec3(.009,.014,.017)*haze+fringe;
        // Distant fog catches the same strike, even at maximum zoom-out.
        // Light the geometry through the flash so silhouettes remain legible.
        float horizon=mix(smoothstep(10.75,${fog.toFixed(2)},d),smoothstep(22.,26.,d),max(title,strike));
        vec3 cloud=mix(air,vec3(.37,.47,.59),strike);
        vec3 rgb=mix(air*dark,cloud,horizon);
        float opacity=mix(dark,1.,horizon);
        float glare=.18*smoothstep(.88,1.,strike)+.035*strike;
        opacity=mix(opacity,1.,glare);
        gl_FragColor=vec4(mix(rgb,vec3(.84,.92,1.),glare)/max(.0001,opacity),opacity);
      }`
  })
  // A thin shaft of light scattered by the mist. Its origin is the weapon
  // socket projected to screen height.
  const scatter=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,uniforms:u,
    vertexShader:shade.vertexShader,
    fragmentShader:`
      varying vec2 offset;
      uniform vec2 aim;
      uniform float strike,haze,time;
      void main(){
        vec2 ray=offset-vec2(.616);
        float d=dot(ray,aim)-.56;
        float v=dot(ray,vec2(-aim.y,aim.x));
        if(d<=0.||d>=10.8)discard;
        float a=v/(.075+.307*d);
        float mirage=.94+.055*sin(a*22.+time*.62)+.029*cos(a*7.+time*.75);
        float glow=exp(-2.41*a*a)*mirage*smoothstep(0.,.61,d)*(1.-smoothstep(.76,10.8,d));
        float hazeGlow=glow*(.17+.125*haze)*(1.-strike*.91);
        gl_FragColor=vec4(.63,.79,.92,hazeGlow);
      }`
  })
  const beam=new T.Mesh(new T.PlaneGeometry(2,2),scatter)
  beam.frustumCulled=false;beam.renderOrder=9
  scene.add(beam)
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),shade)
  screen.frustumCulled=false;screen.renderOrder=8
  scene.add(screen)
  return (s,width,height,light,flash,pulse)=>{
    u.windowSize.value.set(width,height)
    u.aim.value.set(s.ax,s.ay)
    u.strike.value=light
    u.pulse.value.set(pulse.x-s.x,pulse.y-s.y,pulse.z)
    u.title.value=s.phase===TITLE?1:0
    u.haze.value=s.mist
    u.time.value=s.time
    u.impact.value.set(flash.position.x-s.x,-flash.position.z-s.y,Math.min(1,flash.intensity*.009))
  }
}
