// Percentages cross the WebAssembly boundary in this order at deployment.
export const settings=[
  ['Swarm size',50,300,'Changes the total number of enemies in each wave.'],
  ['Arrival rate',50,250,'Higher values bring in reinforcements more often.'],
  ['Enemy speed',50,175,'Changes pursuit speed. Attack warnings keep their timing.'],
  ['Enemy health',50,300,'Changes how much damage flesh can take. Armor stays the same.'],
  ['Damage taken',25,300,'Applies to every enemy hit, projectile and explosion.'],
  ['Weapon damage',50,250,'Scales all five guns, including pellets and rocket blasts.'],
  ['Support recharge',50,250,'Higher values bring both support abilities back sooner.'],
  ['Game speed',50,175,'Changes combat speed and cooldowns. Weather and music keep their pace.']
]
export const presets=[
  ['Patrol',  [75,85,90,90,75,115,125,100]],
  ['Classic', [100,100,100,100,100,100,100,100]],
  ['Siege',   [135,110,105,100,100,100,100,100]],
  ['All out', [160,115,115,100,125,100,100,100]]
]
export const initial=presets[3][1]
export const valid=values=>Array.isArray(values)&&values.length===settings.length&&
  settings.every(([,low,high],i)=>Number.isInteger(values[i])&&values[i]>=low&&values[i]<=high&&values[i]%5===0)
export const profile=values=>valid(values)?values:initial
export const which=values=>presets.findIndex(([,p])=>p.every((v,i)=>v===values[i]))
export const nameOf=values=>presets[which(values)]?.[0]??'Custom'
export const recordKey=values=>values.join('-')
export const countAt=(wave,percent)=>Math.round((26+18*(wave-1))*percent/100)
export const duration=(seconds,rate)=>Math.round(seconds*120*100/rate)/120

export function clock(seconds){
  const n=Math.ceil(seconds),s=n%60
  return Math.floor(n/60)+'m'+(s?' '+s+'s':'')
}

// Keep unsaved changes local. Switching to a preset and back to Custom
// restores the last edited values rather than resetting all eight sliders.
export function draft(saved,custom){
  let values=profile(saved).slice()
  if(!valid(custom)||which(custom)!==-1)custom=null
  if(which(values)===-1)custom=values.slice()
  return {
    get values(){return values},
    get custom(){return custom},
    select(i){
      const chosen=i===presets.length?custom:presets[i]?.[1]
      if(chosen)values=chosen.slice()
    },
    set(i,value){
      const next=values.slice()
      next[i]=value
      if(!valid(next))return
      values=next
      if(which(values)===-1)custom=values.slice()
    }
  }
}

export function panel(root,done,preview){
  root.innerHTML=`
    <div class="tune-controls">
      <header>
        <div class="overline"><i></i>Mercer Street</div>
        <div class="tune-heading"><h2 id="diff-title">Difficulty</h2>
          <span id="tune-count"></span></div>
        <div id="presets" role="group" aria-label="Difficulty presets"></div>
      </header>
      <div id="sliders"></div>
      <footer>
        <div id="tune-tip"></div>
        <div class="tune-actions">
          <button type="button" class="primary" id="apply">Apply <kbd>Enter</kbd></button>
          <button type="button" class="sub" id="discard">Cancel <kbd>Esc</kbd></button>
          <span>Locked on deployment</span>
        </div>
      </footer>
    </div>
    <aside class="forecast">
      <div class="overline"><i></i>Hostiles per wave</div>
      <div class="waves"></div>
    </aside>`
  const get=id=>root.querySelector('#'+id)
  const tip=get('tune-tip')
  let model
  const waves=[1,5,10].map(n=>{
    const col=document.createElement('div')
    col.innerHTML='<small>Wave '+String(n).padStart(2,'0')+'</small><strong></strong>'
    root.querySelector('.waves').append(col)
    return {n,value:col.querySelector('strong')}
  })
  const tabs=[...presets.map(([n])=>n),'Custom'].map((name,i)=>{
    const b=document.createElement('button')
    b.type='button';b.textContent=name
    b.onclick=()=>{model.select(i);update();explain(0)}
    get('presets').append(b)
    return b
  })
  function explain(i){
    const value=model.values[i]
    if(i===6){
      tip.textContent='Airstrike every '+clock(duration(150,value))+'   ·   Shockwave every '+clock(duration(120,value))
    }else if(!i){
      tip.textContent='Wave 1 starts with '+countAt(1,value)+' enemies. Wave 5 brings '+countAt(5,value)+'.'
    }else tip.textContent=settings[i][3]
  }
  const rows=settings.map(([label,low,high,hint],i)=>{
    const row=document.createElement('label')
    row.innerHTML='<span>'+label+'</span><input type="range" min="'+low+'" max="'+high+'" step="5" aria-label="'+label+'"><output aria-hidden="true"></output>'
    const input=row.querySelector('input')
    input.setAttribute('aria-description',hint)
    input.oninput=()=>{model.set(i,input.valueAsNumber);update();explain(i)}
    input.onfocus=row.onpointerenter=()=>explain(i)
    row.style.setProperty('--base',(100-low)/(high-low)*100+'%')
    get('sliders').append(row)
    return {input,out:row.lastElementChild,low,high}
  })
  function update(){
    const values=model.values,index=which(values)
    preview(index<0?presets.length:index)
    tabs.forEach((b,i)=>{
      b.disabled=i===presets.length&&!model.custom
      b.setAttribute('aria-pressed',String(i===(index<0?presets.length:index)))
    })
    rows.forEach(({input,out,low,high},i)=>{
      const value=values[i]
      input.value=value
      input.setAttribute('aria-valuetext',value+' percent')
      input.style.setProperty('--fill',(value-low)/(high-low)*100+'%')
      out.textContent=value+'%'
      out.classList.toggle('changed',value!==100)
    })
    for(const {n,value}of waves)value.textContent=countAt(n,values[0])
    get('tune-count').textContent=countAt(1,values[0])+' in wave 1'
  }
  get('apply').onclick=()=>done(model)
  get('discard').onclick=()=>done(null)
  return {
    open(saved,custom){
      model=draft(saved,custom)
      update();explain(0)
      get('sliders').scrollTop=0
      root.scrollTop=0
    },
    save(){done(model)},
    cancel(){done(null)}
  }
}
