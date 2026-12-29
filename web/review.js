// Imported only by the review build. Use real inputs and progression for
// the armory replay, so this also exercises the Rust/JS event boundary.
import {ACTOR_SIZE,COMBAT,DEPLOY,EQUIP,AIRSTRIKE,SHOCKWAVE,AUDIO,CAST,SPECIES} from './runtime.js'
import {rand} from './art.js'
import {trackBlock} from './atlas.js'
import {capture} from './film/capture.js'

export function playFrame(s,rangeSquared=150){
  let nearest=Infinity,nx=0,ny=0
  for(let j=s.actorsAt;j<s.boltsAt;j+=ACTOR_SIZE){
    const x=s.raw[j]-s.x,y=s.raw[j+1]-s.y
    if(x*x+y*y<nearest){nearest=x*x+y*y;nx=x;ny=y}
  }
  return [Math.cos(s.time*.27)*17-s.x,Math.sin(s.time*.27)*17-s.y,nx,ny,nearest<rangeSquared]
}

export function clearWave({state:s,tick},onFrame){
  for(let i=0;s.phase===COMBAT&&i<3600;i++){
    tick(1/30,...playFrame(s))
    onFrame?.(s)
  }
}

const silent={play(){},shot(){}}

// Scripted movement, aiming and trigger pulls for the same combat and sound
// code used by the local game. No changes to damage, health or fire rate.
export function demonstration(sim,i){
  const s=sim.state
  const gun=i<60?4:i<135?2:i<212?1:i<334?3:i<402?4:2
  if(gun!==s.slot)sim.action(EQUIP,gun)
  let dx=0,dy=0
  const t=i/30
  if(i>5){
    const theta=2.8+.67*t
    dx=Math.cos(theta)
    dy=Math.sin(theta)
  }
  const [,,ax,ay,shoot]=playFrame(s)
  if(i===71)sim.action(AIRSTRIKE)
  if(i===260)sim.action(SHOCKWAVE)
  return [dx,dy,ax,ay,shoot]
}
export function battle({sim,view,step},gun,frames){
  sim.action(101)
  sim.action(EQUIP,gun)
  const s=sim.tick()
  view.zoom=view.target=21.5
  step(0)
  for(let i=0;i<frames;i++){
    sim.tick(1/30,0,0,...playFrame(s).slice(2))
    view.cast.read(s,silent)
    view.cast.gore.draw(s.time,()=>false)
  }
  step(1/30,[0,0,...playFrame(s).slice(2)])
}
export function review(ctx){
  const {sim,view,step}=ctx
  const trial=new URLSearchParams(location.search).get('trial')
  const native=window.webkit?.messageHandlers?.check
  if(native){
    const send=message=>native.postMessage(message)
    checkNative(ctx,trial,send).then(()=>send({end:'ok'})).catch(e=>send({end:String(e)+' '+e.stack}))
    return true
  }
  if(trial==='wave'){
    sim.action(DEPLOY,1803)
    sim.tick()
    clearWave(sim,s=>view.cast.read(s,silent))
    step(0)
  }else if(trial==='shop'){
    sim.action(103)
    step(0)
  }else if(trial==='swarm'){
    sim.action(102)
    step(1/30,[0,0,1,0,true])
    return true
  }else if(['impact','after','rocket','shotgun'].includes(trial)){
    const [gun,frames]={impact:[3,45],after:[3,102],rocket:[4,54],shotgun:[1,58]}[trial]
    battle(ctx,gun,frames)
    return true
  }
  return false
}

const frame=()=>new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('WebKit paused the display refresh')),6500)
  requestAnimationFrame(()=>{clearTimeout(timeout);resolve()})
})
// Compare armor at a fixed camera angle, four silhouettes per 1080p page.
async function armorSheets({renderer,preview},shot,arrivals=false){
  for(const node of document.querySelectorAll('body > :not(#world)'))node.hidden=true
  const overlay=document.createElement('canvas')
  overlay.width=1920;overlay.height=1080
  overlay.style.cssText='position:fixed;inset:0;width:100%;height:100%'
  document.body.append(overlay)
  const c=overlay.getContext('2d')
  c.scale(2,2)
  const text=(x,y,label,font,color='#f5efd9',align='left')=>{
    c.font=font;c.fillStyle=color;c.textAlign=align;c.fillText(label,x,y)
  }
  const amber='#ffb33f',grey='#b4c3cb'
  const intro=[1,2,3,4,2,5,6,7,1,3,5,4]
  const strikes=['Closes in with the pack','Hits hard at close range','Spits acid','Jumps across your path',
    'Circles to attack your flank','Fires three barbs at once','Charges in a straight line','Speeds up nearby mutants',
    'Sprints in bursts','Spins a slowing web','Bursts at close range','Slows in the flashlight']
  const order=SPECIES.map((_,k)=>k).filter(k=>!arrivals||k>=8).sort((a,b)=>intro[a]-intro[b])
  for(let page=0;page*4<order.length;page++){
    renderer.setClearColor(0x10151b)
    renderer.clear()
    c.clearRect(0,0,960,540)
    if(!page){
      c.fillStyle='#090e12';c.fillRect(0,0,960,60)
      text(32,28,'CARNAGE','24px Impact')
      text(33,44,arrivals?'MERCER STREET   /   NEW THREATS':'MERCER STREET   /   FIELD GUIDE','bold 10px Menlo',amber)
      for(const [i,label] of ['I   BARE','II   PLATED','III   ELITE'].entries()){
        const x=344+242*i
        text(x,27,label,'bold 15px Menlo',i?amber:grey,'center')
        text(x,44,['No armor','Body plate from wave 3','Plate and helmet from wave 7'][i],
          '13px "DIN Alternate"',grey,'center')
      }
    }else{
      c.fillStyle='#090e12';c.fillRect(0,480,960,60)
      text(32,515,'C   /   FIELD GUIDE','bold 13px Menlo',amber)
      text(242,515,'At the title, press C to inspect the models. Use the arrow keys to browse and 1–3 to change armor.',
        '15px "DIN Alternate"',grey)
    }
    for(let i=0;i<4;i++){
      const k=order[page*4+i],y=(page?0:60)+120*i
      if(k===undefined)break
      c.fillStyle='#31404a';c.fillRect(32,y,896,1)
      text(32,y+35,'WAVE 0'+intro[k],'bold 11px Menlo',amber)
      text(32,y+66,SPECIES[k].toUpperCase(),'28px Impact')
      text(32,y+89,strikes[k],'15px "DIN Alternate"',grey)
      preview.open(k+1)
      preview.zoom=1.18
      for(let j=0;j<3;j++){
        preview.rank=j+1
        preview.draw(renderer,229+242*j,540-y-117,230,114,0)
      }
    }
    await shot('Fittings'+page)
  }
}

async function checkNative(ctx,trial,send){
  const {step,view,sim,canvas,returnHome,inspect}=ctx
  const shot=async(name)=>{
    // takeSnapshot waits for the current drawing update. A background
    // window may never deliver a requestAnimationFrame callback.
    await send({shot:name})
    await send({log:name+'   '+view.cast.visibleCount+' active on screen, '+view.cast.gore.visible+' recent, '+view.cast.gore.layer.total+' settled, '+view.cast.street.stains.count+' floor marks'})
  }
  await send({log:'Ready '+canvas.width+' × '+canvas.height+' / '+trial+' in '+Math.round(performance.now())+'ms'})
  if(/^(wide|tall)/.test(trial))return capture(ctx,trial,send,{encodeWave,playFrame})
  if(['phone','compact','landscape','desktop','settings'].includes(trial)){
    if(trial!=='desktop'&&trial!=='settings'){
      // Exercise the same coarse-pointer rules inside the native test window.
      for(const rule of document.styleSheets[0].cssRules){
        if(rule.media?.mediaText.includes('pointer: coarse')){
          rule.media.mediaText=rule.media.mediaText.replace('(pointer: coarse)','(min-width: 1px)')
        }
      }
    }
    step(0)
    await shot('title')
    const open=()=>document.querySelector('#title .difficulty-button').click()
    const inputs=[...document.querySelectorAll('#sliders input')]
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}))
    open();step(.05)
    await shot('difficulty')
    if(inputs.length!==8||document.getElementById('difficulty').hidden)throw Error('Missing difficulty menu')
    for(const input of inputs){
      const r=input.getBoundingClientRect()
      if(r.width<50||!input.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)))throw Error('Obstructed slider '+input.ariaLabel+' '+JSON.stringify(r))
    }
    inputs[0].value=210
    inputs[0].dispatchEvent(new Event('input'))
    document.querySelectorAll('#presets button')[1].click()
    document.querySelectorAll('#presets button')[4].click()
    if(inputs[0].valueAsNumber!==210)throw Error('Custom settings lost while previewing')
    step(.1);await shot('custom')
    key('Escape')
    key('KeyD')
    if(inputs[0].valueAsNumber!==160)throw Error('Cancel did not restore All out')
    for(const [i,value] of [[0,210],[6,200]]){
      inputs[i].value=value
      inputs[i].dispatchEvent(new Event('input'))
    }
    document.getElementById('apply').click()
    if(document.querySelector('#title .difficulty-button b').textContent!=='Custom')throw Error('Settings not applied')
    ctx.deploy();step(.025,[0,0,1,1,false]);ctx.pause(true);key('KeyD')
    if(sim.state.remaining!==55||sim.rules.air!==75||document.getElementById('pause').hidden)throw Error('Deployment did not lock')
    await shot('locked')
    returnHome()
    if(trial==='settings')return
    inspect(SPECIES.indexOf('Shade')+1,3)
    step(0)
    await shot('guide')
    returnHome()
    sim.action(DEPLOY,1803)
    view.zoom=view.target=21.5
    step(1/30,[0,0,.7,-.7])
    await shot('ready')
    for(const id of ['air','shock']){
      const button=document.getElementById(id)
      const r=button.getBoundingClientRect()
      for(const x of [r.left+5,r.x+r.width*.5,r.right-5]){
        const target=document.elementFromPoint(x,r.y+r.height*.5)
        if(!button.contains(target))throw Error('Obstructed '+id+' control')
      }
      button.click()
    }
    for(let i=0;i<32;i++)step(1/30,[0,0,.7,-.7])
    if(sim.state.air<=0||sim.state.shock<=0)throw Error('Missing button action')
    await shot('cooling')
    ctx.pause(true)
    await shot('pause')
    return
  }
  if(trial==='travel')return travel(ctx,send)
  if(trial==='thunder')return lightning(ctx,send)
  if(trial==='loop')return lap(ctx,shot,send)
  if(trial==='survey')return survey(ctx,shot)
  if(trial==='clip'||trial==='mix')return record(ctx,send,trial==='clip')
  if(trial==='persistence'){
    sim.action(DEPLOY,1803)
    const s=sim.tick(),g=view.cast.gore
    view.zoom=view.target=21.5
    step(0)
    await shot('Clean')
    for(let i=0;i<16;i++){
      const x=(i%4-1.5)*3.65,y=(Math.floor(i/4)-1.5)*3.25
      g.impact(s.x+(x+y)*.707,s.y+(y-x)*.707,-2,i*1.86,i%5,i%SPECIES.length,true)
    }
    step(0)
    await shot('Fresh')
    const dice=rand(276)
    for(let i=0;i<1024;i++){
      g.impact(-27+26*dice(),-27+24*dice(),-2,i*2.39,i%5,i%SPECIES.length,true,false,5)
      if(i%16===15)step(0)
    }
    step(0)
    if(g.husks.length+g.layer.total!==1040)throw Error('Missing remains')
    await shot('Returned')
    g.layer.surface.visible=false
    step(0)
    await shot('BloodOnly')
    g.layer.surface.visible=true
    returnHome()
    sim.action(DEPLOY,1803)
    step(0)
    if(g.husks.length||g.layer.total||g.ground.count)throw Error('Run did not reset')
    await shot('Reset')
    return
  }
  if(trial==='sheets'||trial==='arrivals')return armorSheets(view,shot,trial==='arrivals')
  if(trial==='armor'){
    for(let i=1;i<=SPECIES.length;i++){
      for(const level of [1,2,3]){
        inspect(i,level)
        step(0)
        await shot(SPECIES[i-1]+level)
      }
    }
    return armorSheets(view,shot)
  }
  if(trial==='perf'||trial==='stress')return benchmark(ctx,send,trial==='stress')
  step(1/30)
  await shot('street')
  if(trial==='quick')return
  if(trial==='support'){
    sim.action(105)
    view.zoom=view.target=21.5
    step(1/30,[0,0,.7,-.7])
    await shot('ready')
    sim.action(AIRSTRIKE)
    for(let i=0;i<60;i++){
      step(1/30,[0,0,.71,-.71,false])
      if(i===4)await shot('marked')
      if(i===18)await shot('pass')
      if(i===26)await shot('blast')
      if(i===33)await shot('lane')
    }
    sim.action(SHOCKWAVE)
    for(let i=0;i<22;i++){
      step(1/30,[0,0,.71,-.71,false])
      if(i===2)await shot('shock')
      if(i===8)await shot('shock2')
    }
    await shot('cooling')
    ctx.pause(true)
    await shot('paused')
    return
  }
  if(trial==='blackout'){
    sim.action(101)
    view.zoom=view.target=21.5
    step(1/30,[0,0,6.6,-1.68,false])
    await shot('beam')
    step(1/30,[0,0,-6.6,1.68,false])
    await shot('reverse')
    // Let the first storm play out in a fresh run, then compare exactly
    // the same simulation frame with and without the lightning preference.
    returnHome()
    sim.action(DEPLOY,1803)
    const s=sim.tick()
    for(let i=0;i<500&&s.flash<.96;i++)sim.tick(1/120,0,0,.74,-.45)
    if(s.flash<.96)throw Error('Missing opening lightning')
    step(0)
    await shot('lightning')
    view.lightning=false
    step(0)
    await shot('disabled')
    return
  }
  for(const level of [1,5]){
    returnHome()
    sim.action(104,level)
    view.zoom=view.target=21.5
    step(.018,[0,0,6.6,-1.68,true])
    step(.023,[0,0,6.6,-1.68,false])
    await shot('tracer'+level)
  }
  if(trial==='beams')return
  for(const [name,weapon,frames] of [['combat',3,45],['aftermath',3,102],['shotgun',1,58],['rocket',4,54]]){
    returnHome()
    battle(ctx,weapon,frames)
    await shot(name)
  }
  returnHome()
  sim.action(102)
  view.zoom=view.target=31.5
  step(1/30,[0,0,1,0,true])
  await shot('swarm')
  returnHome()
  sim.action(103)
  step(0)
  await shot('armory')
  returnHome()
  for(let i=0;i<CAST.length;i++){
    inspect(i)
    step(0)
    await shot('Inspect'+String(i).padStart(2,'0'))
  }
}

async function benchmark({sim,view,step},send,remains){
  view.zoom=view.target=31.5
  sim.action(102)
  if(remains){
    const r=rand(671)
    const g=view.cast.gore
    for(let i=0;i<320;i++){
      g.impact(6+22*r(),6+22*r(),-2,r()*Math.PI*2,i%5,i%SPECIES.length,true,false,5)
      if(i%20===19){
        g.draw(0,()=>false)
        view.cast.street.stains.flush()
      }
    }
  }
  const stats=[],warm=30
  let previous=0
  for(let i=0;i<180+warm;i++){
    if(document.hidden)throw Error('Keep the benchmark window visible for timing')
    await frame()
    const now=performance.now()
    if(i===warm)sim.action(102)
    step(1/60,[0,0,1,0,true])
    if(i>=warm){
      const {triangles,calls}=view.renderer.info.render
      stats.push({dt:now-previous,n:view.cast.visibleCount,triangles,calls,cpu:performance.now()-now})
    }
    previous=now
  }
  const mean=k=>Math.round(stats.reduce((a,s)=>a+s[k],0)/stats.length*100)/100
  const slow=stats.flatMap(({dt,cpu},i)=>dt>29?[[i,Math.round(dt),Math.round(cpu)]]:[])
  await send({log:JSON.stringify({frames:stats.length,fps:1000/mean('dt'),nearbyRemains:view.cast.gore.visible,settled:view.cast.gore.layer.total,
    slowFrames:slow.length,examples:slow.slice(0,8),meanSubmit:mean('cpu'),
    p95:stats.map(s=>s.dt).sort((a,b)=>a-b)[Math.floor(stats.length*.95)],meanVisible:mean('n'),
    minVisible:Math.min(...stats.map(s=>s.n)),meanTriangles:mean('triangles'),meanCalls:mean('calls')})})
}

// Record the game's own mix in Web Audio without accessing system sound.
function encodeWave(buffer){
  const n=buffer.length
  const data=new Uint8Array(44+n*4),v=new DataView(data.buffer)
  const str=(i,s)=>data.set(new TextEncoder().encode(s),i)
  const u32=(i,x)=>v.setUint32(i,x,true)
  const u16=(i,x)=>v.setUint16(i,x,true)
  str(0,'RIFF');u32(4,36+n*4);str(8,'WAVEfmt ')
  u32(16,16);u16(20,1);u16(22,2);u32(24,buffer.sampleRate);u32(28,buffer.sampleRate*4)
  u16(32,4);u16(34,16);str(36,'data');u32(40,n*4)
  for(let ch=0;ch<2;ch++){
    const pcm=buffer.getChannelData(ch)
    for(let i=0;i<n;i++)v.setInt16(44+4*i+2*ch,Math.round(32767*Math.max(-1,Math.min(1,pcm[i]))),true)
  }
  let wav=''
  for(let i=0;i<data.length;i+=24576)wav+=btoa(String.fromCharCode(...data.subarray(i,i+24576)))
  return wav
}

async function record({view,sim,audio,step},send,video){
  const frames=480,fps=30,rate=48000
  const ctx=new OfflineAudioContext(2,rate*frames/fps,rate)
  let clock=0
  Object.defineProperty(audio,'now',{get:()=>clock})
  audio.music=audio.effects=true
  await audio.connect(ctx)
  if(Object.keys(audio.cache).length!==AUDIO.length)throw Error('Missing audio in recorded playback')
  await send({log:'Decoded '+AUDIO.length+' cues, metal loop '+audio.cache.metal.duration.toFixed(3)+'s'})
  sim.action(105)
  const s=sim.tick()
  view.zoom=view.target=21.5
  step(0)
  Math.random=rand(418)
  for(let i=0;i<frames;i++){
    clock=i/fps
    const input=demonstration(sim,i)
    if(video){
      step(1/fps,input)
      await send({shot:'frame'+String(i).padStart(4,'0'),format:'jpg'})
    }else{
      sim.tick(1/fps,...input)
      audio.mix(s)
      view.cast.read(s,audio)
    }
    if(i%90===0)await send({log:'Frame '+i+' / '+s.kills+' kills / '+s.hp+' HP'})
    if(s.phase!==COMBAT)throw Error('Recording left combat')
  }
  const track=await ctx.startRendering()
  await send({track:encodeWave(track)})
  await send({log:frames+' frames / '+s.kills+' kills / '+s.hp+' HP'})
}

// Review-only travel in an empty street. The production movement, weather,
// occlusion, coordinate shifts and permanence all run on the real device.
async function lap({sim,view,step},shot,send){
  const {city}=sim
  sim.action(106,1803)
  const s=sim.tick(),g=view.cast.gore
  const x=s.x,y=s.y
  view.zoom=view.target=26
  step(0)
  const reference={time:2.1,flash:.29,wind:.3,mist:.65,rain:.91,gait:0,moving:false,ax:1,ay:0}
  const draw=(options={})=>view.draw({...s,...reference,...options},0,silent,-1,0,0)
  const pixels=(atlas,index)=>{
    const target=atlas.target,size=target.width/4
    const bytes=new Uint8Array(size*size*4)
    view.renderer.readRenderTargetPixels(target,0,0,size,size,bytes,0,index)
    if(!bytes.some(b=>b))throw Error('Empty tile buffer')
    return bytes
  }
  const memory=()=>[pixels(g.ground.atlas,0),pixels(g.layer.atlas,0),pixels(g.layer.atlas,1)]
  for(let i=0;i<196;i++){
    const near=i<10||i>=192
    const px=near?x+Math.cos(i*2.85)*4.3:82+i%16
    const py=near?y+Math.sin(i*2.85)*3.1:68+i%19
    g.impact(px,py,-2,i*2.31,i%5,i%SPECIES.length,true)
    if(i%24===23)g.draw(2,()=>false)
  }
  draw()
  const before=memory()
  await shot('Departure')
  const road=()=>s.x+s.blockX*city.size
  const moveUntil=end=>{
    for(let ticks=0;road()<end&&ticks<6500;ticks++)sim.tick(1/120,1,0,1,0)
    if(Math.abs(road()-end)>.06)throw Error('Lost travel distance at '+road())
  }
  for(let i=1;i<=11;i++){
    moveUntil(x+i*city.size)
    draw({time:s.time,flash:.12})
    if(i===2||i===5||i===9)await shot('Block'+i)
  }
  moveUntil(city.span)
  draw()
  await shot('Before')
  if(s.blockX!==0)throw Error('Unexpected origin before wrapping')
  sim.tick(1/120,1,0,1,0)
  draw()
  await shot('Across')
  if(s.blockX!==city.blocks||s.x>.1)throw Error('Missing world shift')
  moveUntil(x+city.span-.021)
  draw()
  await shot('Lap')
  if(g.visible!==4||g.layer.total!==32)throw Error('Missing live or settled bodies on return')
  const after=memory()
  for(let i=0;i<before.length;i++){
    if(!before[i].every((v,k)=>v===after[i][k]))throw Error('Changed tile buffer '+i)
  }
  await send({log:'Lap in '+s.time.toFixed(2)+'s at '+s.x.toFixed(3)+', '+s.y.toFixed(3)+'. Identical blood, albedo, depth and normals.'})
}

async function survey({sim,view,step},shot){
  const {city}=sim
  sim.action(106,1803)
  const s=sim.tick()
  step(0)
  view.zoom=view.target=31.5
  const saved=new Set()
  for(let i=0;i<city.blocks;i++)for(let j=0;j<city.blocks;j++){
    const tile=city.block(i,j)
    const x=city.cornerX+city.size*i+12,y=city.cornerY+city.size*j+12
    const draw=(dx,dy,flash=.43)=>view.draw({...s,x:x+dx,y:y+dy,ax:.68,ay:.733,flash},0,silent,-1,0,0)
    draw(-4,-6)
    if(saved.has(tile.style))continue
    saved.add(tile.style)
    await shot('Lot'+tile.style)
    if(tile.style<4){
      draw(2.4,3.54,.18)
      await shot('Rear'+tile.style)
    }
  }
  if(saved.size!==8)throw Error('Missing district styles')
}

async function travel({sim,view,step},send){
  const {city}=sim
  sim.action(106,1803)
  const s=sim.tick()
  view.zoom=view.target=54
  const road=()=>s.x+s.blockX*city.size
  const end=road()+city.span,dt=[],cpu=[],near=[]
  for(let i=0;i<32;i++){
    await frame()
    step(1/60,[0,0,1,0])
  }
  let now=performance.now(),prior=0,origin=0,shift
  while(road()<end&&dt.length<520){
    try{await frame()}catch(error){
      await send({log:'Travel stalled after '+dt.length+' frames, visibility '+document.visibilityState})
      throw error
    }
    const start=performance.now()
    dt.push(start-now)
    now=start
    step(.1,[1,0,.7,.7])
    const elapsed=performance.now()-now
    cpu.push(elapsed)
    const block=trackBlock((s.x-city.cornerX)/city.size,prior)
    if(s.blockX!==origin)shift=elapsed
    if(block+s.blockX!==prior+origin)near.push(elapsed)
    prior=block;origin=s.blockX
  }
  if(near.length!==city.blocks||s.blockX!==city.blocks)throw Error('Travel stalled at '+road())
  const slow=dt.flatMap((time,i)=>time>35?[[i,time,cpu[i-1]]]:[])
  const quantile=(a,q)=>a.sort((a,b)=>a-b)[Math.floor((a.length-1)*q)]
  await send({log:JSON.stringify({frames:dt.length,fps:dt.length*1000/dt.reduce((a,b)=>a+b),p95:quantile(dt,.95),
    max:quantile(dt,1),shift,slow:slow.slice(0,10),changes:near.length,median:quantile(cpu,.5),worstSubmit:quantile(cpu,1),crossings:near})})
}

async function lightning({view,sim,audio,step},send){
  const frames=315,fps=30,rate=48000
  const ctx=new OfflineAudioContext(2,rate*frames/fps,rate)
  let clock=0,start=-1,stop=-1
  Object.defineProperty(audio,'now',{get:()=>clock})
  audio.music=false;audio.effects=true
  await audio.connect(ctx)
  audio.score.gain.cancelScheduledValues(0)
  audio.score.gain.value=0
  if(!audio.cache.thunder)throw Error('Missing thunder')
  sim.action(DEPLOY,1803)
  const s=sim.tick()
  view.zoom=view.target=27
  step(0)
  Math.random=rand(178)
  for(let i=0;i<frames;i++){
    clock=i/fps
    const input=playFrame(s,75)
    if(i>=108&&i<154)input[4]=false
    if(!input[4]){
      const angle=Math.sin(i*.031)*1.31
      input[2]=6*Math.cos(angle);input[3]=6*Math.sin(angle)
    }
    step(1/fps,[0,0,...input.slice(2)])
    if(s.flash>0&&start<0)start=i
    if(s.flash===0&&start>=0&&stop<0)stop=i
    await send({shot:'frame'+String(i).padStart(4,'0'),format:'jpg'})
    if(s.phase!==COMBAT)throw Error('Weather preview left combat')
  }
  await send({log:'Illuminated frames '+start+' to '+(stop-1)+', total '+(stop-start)})
  if(start<0||stop-start!==fps)throw Error('Unexpected flash duration')
  await send({track:encodeWave(await ctx.startRendering())})
}
