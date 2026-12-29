import {createSimulation,TITLE,COMBAT,SHOP,DEAD,HOME,DEPLOY,EQUIP,RELOAD,BUY,NEXT,AIRSTRIKE,SHOCKWAVE,CAST,WEAPONS,SPECIES,FIRST_WEAPON} from './runtime.js'
import {binary} from './art.js'
import {makeView} from './render.js'
import {Sound} from './sound.js'
import {panel,profile,recordKey,nameOf,clock,which} from './difficulty.js'

const el=id=>document.getElementById(id)
const labels=['Operator',...SPECIES,...WEAPONS]
const credits=['SpatialNeglect','DM-913','DJMaesen','Timsblends','legitbanana',
  'DJMaesen','culerdamage','Mardukblake','Lexington Dath',
  'Pictorem','misfit410','Rick Stikkelorum','Joshua Garrison',
  'Urpo','Johan Pindeville','SpatialNeglect','Alexander_Borisevich','Tactical_Beard']
const lore=[
  'Move with WASD. Aim with the mouse. Hold the left button to fire, then press R to reload.',
  'Fast and low to the ground. Keep moving to stop the pack surrounding you.',
  'A walking wall with a devastating close strike. Break contact before it reaches you.',
  'Look for the amber throat. Sidestep the acid and close the distance between shots.',
  'A short crouch gives away its next jump. Move across the marked path.',
  'Circles wide to cut off your escape. Watch your flanks when the pack closes in.',
  'Twin tails fire a fan of barbs. Slip through the gap as the tails come up.',
  'Lowers its skull and charges in a straight line. Sidestep, then fire while it recovers.',
  'Its howl drives nearby mutants into a frenzy. Kill it before the others catch you.',
  'Lowers its head and sprints after you. Fire during the crouch or turn as it tires.',
  'Launches a web that slows you down. Sidestep the blue thread or break free with a shockwave.',
  'Swells before it bursts. Back out of the ring or kill it before it ruptures.',
  'Crosses the dark at speed. Keep your flashlight on the skull to slow its approach.',
  'Accurate and quick to reload. Your first line of defense on the street.',
  'Nine pellets per shell. Wait for a cluster before pulling the trigger.',
  'Controlled bursts keep the pack at a distance. A versatile mid-wave choice.',
  'Sustained fire with a 140-round belt. Leave enough room to reload.',
  'Explosive rounds tear through groups. Aim for the center of the swarm.'
]
const fmt=n=>String(n).padStart(2,'0')
const money=n=>'$'+n.toLocaleString('en-US')
function text(id,value){ const e=el(id),s=String(value);if(e.textContent!==s)e.textContent=s }
function loadProgress(){
  try{
    const saved=JSON.parse(localStorage.getItem('carnage-2'))
    return saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{}
  }catch{return {}}
}
async function boot(){
  const canvas=el('world')
  const sim=await createSimulation(await binary('carnage.wasm'))
  const view=await makeView(canvas,sim.city,sim.rules,f=>{
    el('progress').style.width=Math.round(f*98)+'%'
    text('load-text',f<.45?'Loading Mercer Street':f<.94?'Preparing the swarm':'Starting the renderer')
  })
  const {state:s,tick,action}=sim
  const prefs=__REVIEW__?{}:loadProgress(),audio=new Sound()
  let tuning=profile(prefs.difficulty)
  const record=()=>prefs.runs?.[recordKey(tuning)]??(which(tuning)===1?prefs.best:null)
  audio.music=prefs.music??true;audio.effects=prefs.effects??true;view.lightning=prefs.light??true
  function save(){
    if(__REVIEW__)return
    try{localStorage.setItem('carnage-2',JSON.stringify(prefs))}catch{}
  }
  let screen='loading',paused=false,guide=-1,slot=1,spin=0,spinOn=true
  let mouseX=innerWidth*.69,mouseY=innerHeight*.47,firing=false,click=false,drag=null
  let lastStickAim=null
  let previous=performance.now(),lastUI='',lastPhase=TITLE
  const keys=new Set(),sticks={stick:[0,0],trigger:[0,0]}
  const clearInput=()=>{
    keys.clear();firing=click=false;drag=null
    for(const id of ['stick','trigger']){sticks[id]=[0,0];el(id).firstElementChild.style.transform=''}
  }
  const rack=WEAPONS.map((name,i)=>{
    const b=document.createElement('button')
    b.innerHTML='<kbd>'+(i+1)+'</kbd><span>'+name+'</span><small></small>'
    b.onclick=()=>select(i)
    el('rack').appendChild(b)
    return b
  })
  const pips=CAST.map((key,i)=>{
    const b=document.createElement('button')
    b.title=labels[i];b.setAttribute('aria-label',labels[i])
    b.onclick=()=>inspect(i)
    el('pips').appendChild(b)
    return b
  })
  function refreshOptions(){
    for(const [k,on]of [['light',view.lightning],['music',audio.music],['effects',audio.effects]]){
      const b=document.querySelector('[data-do='+k+']')
      b.setAttribute('aria-pressed',String(on))
      b.title=k+' '+(on?'on':'off')
      prefs[k]=on
    }
    audio.apply();save()
  }
  refreshOptions()
  function setScreen(name){
    if(screen===name)return
    clearInput()
    el(screen).hidden=true;screen=name;document.body.dataset.screen=name;el(screen).hidden=false
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
    el('sound').hidden=name!=='title'&&name!=='pause'
    if(name==='title'||name==='dead'){
      const best=record()
      text('personal',best?'Best run   /   Wave '+fmt(best.wave)+'   ·   '+best.kills+' kills':'')
      for(const b of document.querySelectorAll('.difficulty-button b'))b.textContent=nameOf(tuning)
    }
    lastUI=''
  }
  const menu=panel(el('difficulty'),model=>{
    if(screen!=='difficulty')return
    if(model){
      tuning=model.values
      prefs.difficulty=tuning
      prefs.custom=model.custom
      save()
      audio.play('lock',.27,1.12)
    }
    view.difficulty=null
    setScreen(s.phase===DEAD?'dead':'title')
  },i=>{view.difficulty=i})
  function settings(){
    if(screen!=='title'&&screen!=='dead')return
    setScreen('difficulty')
    menu.open(tuning,prefs.custom)
  }
  const tiers=Array.from(el('tiers').children)
  function rank(n){
    view.preview.rank=n
    tiers.forEach((b,j)=>b.setAttribute('aria-pressed',String(n===j+1)))
  }
  tiers.forEach((b,j)=>{b.onclick=()=>rank(j+1)})
  function inspect(i,level=view.preview.rank){
    guide=(i+CAST.length)%CAST.length;spin=0;spinOn=true;view.preview.index=-1
    el('tiers').hidden=!guide||guide>=FIRST_WEAPON
    rank(level)
    text('subject',labels[guide]);text('desc',lore[guide])
    text('serial',(!guide?'Personnel':guide<FIRST_WEAPON?'Threats':'Weapons')+'   /   '+fmt(guide+1))
    text('credit',credits[guide]+'   /   CC BY 4.0')
    pips.forEach((b,j)=>b.setAttribute('aria-pressed',String(guide===j)))
    setScreen('guide')
  }
  function returnHome(){
    paused=false;guide=-1
    audio.setPaused(false)
    view.cast.reset();action(HOME);tick()
    lastPhase=TITLE;setScreen('title')
  }
  function deploy(){
    if(guide>=0||screen==='difficulty'||!action(DEPLOY,Math.floor(Math.random()*4294967296),tuning))return
    clearInput()
    view.cast.reset();tick();lastStickAim=null
    mouseX=innerWidth*.69;mouseY=innerHeight*.47
    lastPhase=COMBAT;paused=false;setScreen('combat');previous=performance.now()
  }
  function pause(on){
    if(s.phase!==COMBAT)return
    paused=on
    text('mode-label',nameOf(tuning))
    text('air-duration',clock(sim.rules.air))
    text('shock-duration',clock(sim.rules.shock))
    audio.setPaused(on)
    setScreen(paused?'pause':'combat')
    previous=performance.now()
  }
  function select(index){
    if(s.phase===SHOP){
      slot=index;text('receipt','');lastUI=''
      if(s.guns[slot].level)action(EQUIP,index)
    }else if(s.phase===COMBAT&&!paused)action(EQUIP,index)
  }
  function buy(){
    if(s.phase!==SHOP)return
    const g=s.guns[slot]
    if(!action(BUY,slot)){text('receipt',g.level===5?'Fully upgraded':'Need '+money(g.price-s.cash)+' more');return}
    text('receipt',g.level?'Upgrade installed':'Equipped')
    audio.play('lock',.48,1.19)
    tick();lastUI=''
  }
  function nextWave(){
    if(action(NEXT)){
      tick();setScreen('combat');lastPhase=COMBAT;previous=performance.now()
    }
  }
  const jobs={
    start:deploy,home:returnHome,cast:()=>inspect(0),back:returnHome,difficulty:settings,
    prev:()=>inspect(guide-1),forward:()=>inspect(guide+1),
    buy,next:nextWave,pause:()=>pause(true),resume:()=>pause(false),
    music:()=>{audio.music=!audio.music;refreshOptions()},
    effects:()=>{audio.effects=!audio.effects;refreshOptions()},
    light:()=>{view.lightning=!view.lightning;refreshOptions()},
    air:()=>!paused&&action(AIRSTRIKE),
    shock:()=>!paused&&action(SHOCKWAVE),
    reload:()=>action(RELOAD),
    change:()=>{for(let j=1;j<=5;j++){if(action(EQUIP,(s.slot+j)%5))break}}
  }
  for(const b of document.querySelectorAll('button[data-do]'))b.onclick=()=>jobs[b.dataset.do]()
  document.addEventListener('click',e=>{
    if(e.detail>0)e.target.closest('button')?.blur()
  })
  function keydown(e){
    if(e.metaKey||e.altKey||e.ctrlKey)return
    if(e.code==='Tab')return
    audio.start()
    if((e.code==='Enter'||e.code==='Space')&&e.target instanceof HTMLButtonElement &&e.target.matches(':focus-visible'))return
    if(screen==='difficulty'){
      if(e.repeat)return
      if(e.code==='Escape')menu.cancel()
      if(e.code==='Enter'||e.code==='NumpadEnter')menu.save()
      return
    }
    if(e.code==='KeyD'&&!e.repeat&&(screen==='title'||screen==='dead'))return settings()
    if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    keys.add(e.code)
    if(e.code==='KeyM')return jobs.music()
    if(e.code==='KeyL')return jobs.light()
    if(e.code==='KeyF')return jobs.effects()
    if(guide>=0){
      if(e.code==='KeyC'||e.code==='Escape')return returnHome()
      if(e.code==='ArrowRight')return inspect(guide+1)
      if(e.code==='ArrowLeft')return inspect(guide-1)
      if(/^Digit[1-3]$/.test(e.code)&&!el('tiers').hidden)return rank(Number(e.code.slice(5)))
      if(e.code==='Space')spinOn=!spinOn
      return
    }
    if(e.code==='Enter'||e.code==='NumpadEnter'){
      if(s.phase===TITLE||s.phase===DEAD)deploy()
      else if(s.phase===SHOP)buy()
      else if(paused)pause(false)
      return
    }
    if(e.code==='KeyC'&&s.phase===TITLE)return inspect(0)
    if(e.code==='KeyP'||e.code==='Escape')return pause(!paused)
    if(paused)return
    if(e.code==='Space'&&s.phase===SHOP)return nextWave()
    if(e.code==='KeyQ')return jobs.air()
    if(e.code==='KeyE')return jobs.shock()
    if(e.code==='KeyR')action(RELOAD)
    if(/^Digit[1-5]$/.test(e.code))select(Number(e.code.slice(5))-1)
  }
  addEventListener('keydown',keydown)
  addEventListener('keyup',e=>keys.delete(e.code))
  // Only the native capture harness drives a fixed timeline without a player.
  // Interactive games must still pause as soon as the window loses focus.
  if(!__REVIEW__||!window.webkit?.messageHandlers?.check){
    addEventListener('blur',()=>{clearInput();pause(true)})
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){clearInput();pause(true);audio.ctx?.suspend()}
      else audio.ctx?.resume().catch(()=>{})
    })
  }
  addEventListener('pointerdown',()=>audio.start(),{capture:true})
  const point=e=>{mouseX=e.clientX;mouseY=e.clientY;lastStickAim=null}
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return
    point(e)
    canvas.setPointerCapture(e.pointerId)
    if(guide>=0){drag=[mouseX,mouseY];spinOn=false}
    else if(screen==='combat' && e.pointerType!=='touch'){firing=click=true}
  })
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'&&!drag)return
    point(e)
    if(drag && guide>=0){
      view.preview.yaw+=(mouseX-drag[0])*.012
      view.preview.tilt=Math.max(-.95,Math.min(.95,view.preview.tilt+(mouseY-drag[1])*.009))
      drag=[mouseX,mouseY]
    }
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(type,()=>{firing=false;drag=null})
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(guide>=0)view.preview.zoom=Math.min(2.35,Math.max(.7,view.preview.zoom*Math.exp(-e.deltaY*.0019)))
    else if(s.phase===COMBAT&&!paused){
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1)
      view.target=Math.max(12,Math.min(54,view.target*Math.exp(pixels*(e.ctrlKey?.009:.0012))))
    }
  },{passive:false})
  for(const id of Object.keys(sticks)){
    const pad=el(id)
    function axis(e){
      if(!pad.hasPointerCapture(e.pointerId))return
      const r=pad.getBoundingClientRect()
      const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
      const norm=Math.max(r.width*.33,Math.hypot(x,y))
      sticks[id]=[x/norm,y/norm]
      pad.firstElementChild.style.transform='translate('+x/norm*90+'%,'+y/norm*90+'%)'
    }
    pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);axis(e)}
    pad.onpointermove=axis
    pad.onlostpointercapture=()=>{sticks[id]=[0,0];pad.firstElementChild.style.transform=''}
  }
  function updateShop(){
    const g=s.guns[slot],hash=slot+'-'+s.cash+'-'+s.slot
    if(lastUI===hash)return
    lastUI=hash
    text('cleared','Wave '+fmt(s.wave)+' cleared')
    text('cash',money(s.cash))
    text('focusgun',WEAPONS[slot])
    text('level',g.level?'Level '+g.level+'  /  5':'New weapon')
    text('stats',g.damage.toFixed(1)+(g.level&&g.level<5?' → '+g.next.toFixed(1):'')+
      (g.pellets>1?' × '+g.pellets:'')+' damage    /    '+g.capacity+' rounds')
    el('buy').innerHTML=g.level===5?'Fully upgraded':((g.level?'Upgrade':'Buy')+' · '+money(g.price)+' <kbd>Enter</kbd>')
    el('buy').disabled=g.level===5
    rack.forEach((b,i)=>{
      const it=s.guns[i]
      b.setAttribute('aria-selected',String(slot===i))
      b.lastElementChild.textContent=it.level?((i===s.slot?'✓  ':'')+'LV '+it.level):money(it.price)
    })
  }
  function charge(id,name){
    const time=s[id],b=el(id),left=Math.ceil(time)
    if(b.disabled!==(time>0))b.disabled=time>0
    const display=left?Math.floor(left/60)+':'+fmt(left%60):name
    if(el(id+'-label').textContent!==display){
      text(id+'-label',display)
      b.setAttribute('aria-label',name+(left?' recharging, '+left+' seconds':' ready'))
    }
    const progress=(1-time/sim.rules[id]).toFixed(3)
    if(progress!==b.style.getPropertyValue('--charge'))b.style.setProperty('--charge',progress)
  }
  function hud(){
    if(s.phase!==lastPhase){
      lastPhase=s.phase
      if(s.phase===SHOP){
        slot=s.guns[1].level||s.guns[2].level?s.slot:s.cash>=s.guns[2].price?2:1
        text('receipt','')
        setScreen('shop')
      }else if(s.phase===DEAD){
        const best=record()
        if(!best||s.kills>best.kills){
          prefs.runs={...prefs.runs,[recordKey(tuning)]:{wave:s.wave,kills:s.kills}}
          save()
        }
        text('score','Wave '+fmt(s.wave)+'   /   '+s.kills+' kills   /   '+money(s.cash))
        setScreen('dead')
      }else setScreen(s.phase===TITLE?'title':'combat')
    }
    el('damage').style.opacity=s.phase===COMBAT?String(Math.min(s.immunity*1.65+(s.hp<24?.12:0),.9)):'0'
    if(s.phase===SHOP)updateShop()
    if(s.phase!==COMBAT)return
    charge('air','Airstrike')
    charge('shock','Shockwave')
    el('webbed').hidden=s.webbed<=0
    text('wave-num','WAVE '+fmt(s.wave));text('targets',s.remaining+' LEFT')
    text('hp',s.hp);el('bar').style.width=s.hp+'%'
    const g=s.guns[s.slot]
    text('gun-label',s.reload>0?'Reloading':WEAPONS[s.slot]);text('rounds',fmt(g.rounds));text('reserve','/ '+g.capacity)
    el('ammo-fill').style.width=(s.reload>0?1-s.reload/g.reload:g.rounds/g.capacity)*100+'%'
    el('reticle').style.transform='translate3d('+(mouseX-12)+'px,'+(mouseY-12)+'px,0)'
  }
  function step(dt,controls){
    if(paused)return
    if(guide>=0) {
      const turn=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
      if(turn)spinOn=false
      if(spinOn)spin-=dt*.29
      view.preview.yaw+=turn*dt*1.95
    } else if(screen==='difficulty'){
      tick(dt)
    } else {
      const stick=sticks.stick
      const up=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))-stick[1]
      const right=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+stick[0]
      const [tx,ty]=sticks.trigger
      const touch=tx*tx+ty*ty>.09
      if(touch)lastStickAim=[tx-ty,-tx-ty]
      const [ax,ay]=lastStickAim??view.aim(mouseX,mouseY)
      if(__REVIEW__&&controls){
        ;[mouseX,mouseY]=view.cursor(controls[2],controls[3])
        tick(dt,...controls)
      }else tick(dt,up+right,up-right,ax,ay,firing||click||touch)
      click=false;hud();audio.mix(s)
    }
    view.draw(s,dt,audio,guide,slot,spin)
  }
  function loop(now){
    const dt=Math.max(0,Math.min(.1,(now-previous)/1000))
    previous=now
    if(!document.hidden)step(dt)
    requestAnimationFrame(loop)
  }
  step(0)
  setScreen('title')
  if(__REVIEW__) {
    const {review}=await import('./review.js')
    if(review({sim,view,step,inspect,deploy,select,returnHome,pause,canvas,audio}))return
  }
  requestAnimationFrame(loop)
}
function failure(e){
  console.error(e);el('loading').hidden=false
  if(__REVIEW__)window.webkit?.messageHandlers?.check?.postMessage({end:String(e)+' '+e.stack})
  text('load-text','Unable to open Mercer Street. '+e.message)
}
boot().catch(failure)
