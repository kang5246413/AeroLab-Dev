import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { World } from '../scene/World'
import { atTime, constrain, criticalAngle, keys, missions, ranges, runway, simulate, totalMass, tunnel } from '../physics/flight'
import { ask, changes, diagnose, suggest } from '../coach/mentor'
import type { Answer } from '../coach/mentor'
import type { Design, Flight, Mode } from '../shared/types'
import { Chart } from './Chart'
import gull from './gull.svg'
import './style.css'

const pages = { base:'实验基地', workshop:'设计工坊', tunnel:'虚拟风洞', flight:'极限试飞', tower:'机场塔台' }
const symbols={
  base:'M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  workshop:'M4 17l-1 4 4-1L20 7l-3-3zM14 7l3 3M4 4l5 5m6 6 5 5m-2-8 4 4-6 6-4-4M6 12l-4-4 6-6 4 4',
  tunnel:'M3 8h13a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M5 16h9a3 3 0 1 1-3 3',
  flight:'M2 15l8-5V4a2 2 0 0 1 4 0v6l8 5v2l-8-2v4l3 2v1l-5-1-5 1v-1l3-2v-4l-8 2z',
  tower:'M5 21h14M7 21V9h10v12M4 9h16M9 5h6v4H9zM12 2v3',
  archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1 8',
  compare:'M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4'
}
function Icon({k}:{k:keyof typeof symbols}){
  return <svg className="icon" aria-hidden="true" viewBox="0 0 24 24"><path d={symbols[k]}/></svg>
}
function Logo(){
  return <div className="logo">
    <svg viewBox="0 0 48 40" aria-hidden="true" shapeRendering="crispEdges">
      <path fill="#ff853c" d="M20 0h15v4h6v5h4v13h-6v6H18V8h2z"/>
      <path fill="#184768" d="M0 13h7v3h6v3h10v-3h6v-3h6v-3h12v6h-4v3h-6v4h-8v5h-4v5h-4v6h-7V28H8v-4H4v-6H0z"/>
      <path fill="#fcf5d6" d="M13 19h12v3H13zm21-6h5v3h-5z"/><path fill="#51aecb" d="M3 29h8v3H3zm-3 6h10v3H0z"/>
    </svg>
    <div>云端造物局<small>AEROLAB</small></div>
  </div>
}
function Range({label,value,min,max,unit,step=1,change}:{
  label:string;value:number;min:number;max:number;unit:string;step?:number;change:(value:number)=>void
}){
  return <label className="slider"><span>{label}<output>{value} <small>{unit}</small></output></span>
    <input aria-label={label} type="range" min={min} max={max} value={value} step={step} onChange={e=>change(e.target.valueAsNumber)}/>
  </label>
}
type RecordItem={task:number; at:string; a:Design; b?:Design}
const storageKey='aerolab-flights-v1'
function history():RecordItem[]{
  try{
    const parsed=JSON.parse(localStorage.getItem(storageKey)||'[]')
    const valid=(d:Design)=>d&&keys.every(k=>Number.isFinite(d[k]))
    return Array.isArray(parsed)?parsed.filter(v=>v&&missions.some(m=>m.id===v.task)&&typeof v.at==='string'&&valid(v.a)&&(!v.b||valid(v.b))).slice(0,20):[]
  }catch{return []}
}
function Readout({label,value}:{label:string;value:string}){return <div className="readout"><span>{label}</span><strong>{value}</strong></div>}
function MetricTable({a,b}:{a:Flight;b?:Flight}){
  const columns = [a,...(b?[b]:[])]
  return <table>
    <thead><tr><th>终点数据</th><th><i className="dot"/>原始</th>{b&&<th><i className="dot blue"/>对照</th>}</tr></thead>
    <tbody>
      <tr><th>离地距离</th>{columns.map((f,i)=><td key={i}>{f.liftoff===null?'未离地':f.liftoff.toFixed(1)+' m'}</td>)}</tr>
      <tr><th>越障高度</th>{columns.map((f,i)=><td key={i}>{f.end.height.toFixed(1)} m</td>)}</tr>
      <tr><th>能耗</th>{columns.map((f,i)=><td key={i}>{f.end.energy.toFixed(0)} kJ</td>)}</tr>
      <tr><th>评分</th>{columns.map((f,i)=><td key={i} className={f.passed?'good':'warn'}>{f.passed?f.score+' 分':'未通过'}</td>)}</tr>
    </tbody>
  </table>
}
function ReplayReadout({a,b,time}:{a:Flight;b?:Flight;time:number}){
  const rows = [
    ['位置', (f:Flight)=>`${atTime(f,time).x.toFixed(1)} m`],
    ['高度', (f:Flight)=>`${atTime(f,time).height.toFixed(1)} m`],
    ['升力', (f:Flight)=>`${Math.round(atTime(f,time).lift)} N`],
    ['能耗', (f:Flight)=>`${Math.round(atTime(f,time).energy)} kJ`]
  ] as const
  const flights = [a,...(b?[b]:[])]
  return <div className={'replay-readout '+(b?'compare':'single')} aria-label="回放即时读数">
    <div className="readout-title"><strong>回放即时读数</strong><span>t = {time.toFixed(1)} s</span></div>
    <div className="readout-head"><span>当前状态</span><span><i className="dot"/>原始</span>{b&&<span><i className="dot blue"/>对照</span>}</div>
    {rows.map(([label,value])=><div className="readout-row" key={label}><span>{label}</span>{flights.map((f,i)=><strong key={i}>{value(f)}</strong>)}</div>)}
  </div>
}
function LearningGuide({mission,design,flight}:{mission:typeof missions[number];design:Design;flight:Flight}){
  const mass=totalMass(design,mission)
  const stalled=design.alpha>criticalAngle
  const liftRatio=100*flight.end.lift/(mass*9.81)
  const goal=mission.obstacle>0
    ? `需要在 ${runway} 米跑道内离地，并在终点保持高于 ${mission.obstacle} 米，才有足够的爬升余量。`
    : `需要在 ${runway} 米跑道内离地，才能把有限的跑道长度留给加速和起飞。`
  const action=stalled
    ? `当前迎角为 ${design.alpha}°，已经超过 ${criticalAngle}° 临界值。先降低迎角，让气流重新附着，再比较升力变化。`
    : `当前迎角为 ${design.alpha}°，处在${design.alpha===criticalAngle?'临界':'未失速'}状态。可以小步调整参数，观察离地距离和终点高度如何变化。`
  return <section className="learning-guide" aria-label="设计工坊学习说明">
    <article className="learning-card">
      <h2>为什么要这样做？</h2>
      <p>{goal}{action}</p>
    </article>
    <article className="learning-card factors">
      <h2>由哪些因素造成的？</h2>
      <ul>
        <li><strong>机翼面积</strong>决定可产生升力的面积，同时每增加 1 m² 会增加 11 kg 机翼质量。</li>
        <li><strong>迎角</strong>在 {criticalAngle}° 前通常能增加升力，超过临界值会发生气流分离并失速。</li>
        <li><strong>速度与风速</strong>会改变动压，速度加倍时升力约变为 4 倍，逆风也会帮助加速气流。</li>
        <li><strong>质量、载荷和功率</strong>共同决定加速、离地和爬升能力。本次总质量为 {mass} kg，末端升力约为重量的 {liftRatio.toFixed(0)}%。</li>
      </ul>
    </article>
  </section>
}
function App(){
  const [mode,setMode]=useState<Mode>('base')
  const [task,setTask]=useState(1)
  const mission=missions[task-1]
  const [design,setDesign]=useState<Design>(mission.initial)
  const [compare,setCompare]=useState<Design>()
  const [wind,setWind]=useState(30)
  const [time,setTime]=useState(0)
  const [play,setPlay]=useState(false)
  const [home,setHome]=useState(0)
  const [archive,setArchive]=useState(history)
  const [stored,setStored]=useState(true)
  const [enabled,setEnabled]=useState(false)
  const [dialog,setDialog]=useState<'archive'|'mentor'|null>(null)
  const [answer,setAnswer]=useState<Answer>()
  const [question,setQuestion]=useState('')
  const [busy,setBusy]=useState(false)
  const modal=useRef<HTMLDialogElement>(null)
  const request=useRef(0)
  const primary=useMemo(()=>simulate(design,mission),[design,mission])
  const comparison=useMemo(()=>compare?simulate(compare,mission):undefined,[compare,mission])
  const plan=useMemo(()=>suggest(primary,mission),[primary,mission])
  const duration=Math.max(primary.end.t,comparison?.end.t||0)
  const current=atTime(primary,time)
  const calibrated=tunnel(design,wind)
  const final=time>=duration
  const inFlight=mode==='flight'
  const modeName=pages[mode]
  const heading=mode==='base'?mission.name:mode==='workshop'?'定制你的飞机':mode==='tunnel'?'气流与迎角':mode==='tower'?'机场塔台':comparison?'双机对照':'试飞记录'
  const failure=diagnose(primary,mission)
  useEffect(()=>{
    if(location.protocol!=='file:')fetch('/api/mentor').then(r=>r.json()).then(v=>setEnabled(!!v.enabled)).catch(()=>{})
  },[])
  useEffect(()=>{
    if(dialog && !modal.current?.open)modal.current?.showModal()
    if(!dialog && modal.current?.open)modal.current?.close()
  },[dialog])
  useEffect(()=>{
    if(!play||dialog)return
    let last=performance.now(),id=0
    function frame(now:number){
      const delta=Math.min(.075,(now-last)/1000)
      last=now
      setTime(t=>Math.min(duration,t+delta*2))
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[play,duration,dialog])
  useEffect(()=>{if(final)setPlay(false)},[final])
  function resetAnswer(){
    request.current++
    setBusy(false);setAnswer(undefined);setQuestion('')
  }
  function clearTrial(){
    setCompare(undefined);setTime(0);setPlay(false);setHome(v=>v+1)
  }
  function launch(other?:Design) {
    const b=other?constrain(other,mission):undefined
    setCompare(b);setPlay(true);setTime(0);setMode('flight');setDialog(null);setHome(h=>h+1)
    const next=[{task,at:new Date().toLocaleString('zh-CN',{hour12:false}),a:design,b},...archive].slice(0,20)
    setArchive(next)
    try{localStorage.setItem(storageKey,JSON.stringify(next));setStored(true)}catch{setStored(false)}
  }
  function navigate(page:Mode) {
    if(page==='flight'){launch();return}
    clearTrial(); setMode(page); setDialog(null)
  }
  function select(id:number){
    if(task===id)return
    resetAnswer();setTask(id);setDesign(missions[id-1].initial);clearTrial();setWind(30)
    if(inFlight)setMode('workshop')
  }
  function change(k:keyof Design,value:number){
    resetAnswer()
    setDesign(prev=>constrain({...prev,[k]:value},mission))
  }
  function recall(item:RecordItem){
    resetAnswer();setDialog(null);setMode('flight');setTask(item.task)
    setDesign(constrain(item.a,missions[item.task-1]))
    setCompare(item.b?constrain(item.b,missions[item.task-1]):undefined)
    setHome(h=>h+1);setTime(0);setPlay(true)
  }
  async function send(q:string){
    if(busy||!q.trim())return
    const token=++request.current
    setQuestion(q);setBusy(true)
    const result=await ask(q,primary,mission,enabled)
    if(token===request.current){setAnswer(result);setBusy(false)}
  }
  function range(k:keyof Design){
    const r=ranges[k]
    return <Range key={k} {...r} value={design[k]} max={k==='power'?mission.powerCap:r.max} change={v=>change(k,v)}/>
  }
  const coachText=mode==='base'?[
    '从蓝顶机库开始，给橙色飞机换一副机翼。跑道只有 200 米，看看它能不能飞起来。',
    '这架飞机推力充足，升力却很小。进风洞试试把迎角从 21° 慢慢调低。',
    '这次多了 500 kg 货物。先算算翼载荷，再想想如何给爬升留出距离。'
  ][task-1]:mode==='tower'?'塔台负责观察跑道、风向和飞机状态。先确认任务，再把飞机送到风洞或跑道进行实验。':mode==='tunnel'?(calibrated.stalled?'气流开始分离。注意迎角增大时，升力系数反而下降了。':'保持机翼面积和迎角不变，把风速加倍。观察升力会变成原来的几倍。'):
    inFlight&&comparison?'蓝机改动为'+changes(design,comparison.design)+'。两架飞机使用相同载荷和风速。':failure
  return <>
    <header><div className="wrap top">
      <Logo/>
      <nav aria-label="切换模块">{(Object.keys(pages) as Mode[]).map(k=>
        <button key={k} onClick={()=>navigate(k)} aria-pressed={k===mode}><Icon k={k}/>{pages[k]}</button>
      )}</nav>
      <button className="archive" onClick={()=>setDialog('archive')}><Icon k="archive"/>飞行档案{archive.length>0&&<b>{archive.length}</b>}</button>
    </div></header>
    <main className="wrap">
      <div className="layout">
        <section className="viewer" aria-label="三维航空实验区">
          <World {...{mode,mission,design,windSpeed:wind,primary,comparison,time,resetView:home,onNavigate:navigate}}/>
          <div className="hud"><i/>{mode==='base'?'晴空岛':modeName}<em/>{
            inFlight?'地速 '+current.speed.toFixed(1)+' m/s':mode==='tunnel'?'风速 '+wind+' m/s':
            mode==='workshop'?'机翼 '+design.area+' m²':mission.headwind?'逆风 '+mission.headwind+' m/s':'无风'
          }</div>
          {inFlight&&<div className="hud legend"><span><i className="dot"/>原始</span>{comparison&&<span><i className="dot blue"/>对照</span>}</div>}
          <span className="gesture">{mode==='tunnel'?'气流为教学示意':inFlight?'同一时钟 · 2 倍速':'拖动旋转 · 滚轮缩放'}</span>
          {inFlight&&<div className="timeline">
            <button onClick={()=>{if(final)setTime(0);setPlay(!play)}}>{final?'重播':play?'暂停':'继续'}</button>
            <input type="range" aria-label="试飞时间" min="0" max={duration} step=".01" value={time}
              onChange={e=>{setPlay(false);setTime(+e.target.value)}}/>
            <output>{time.toFixed(1)} / {duration.toFixed(1)} s</output>
          </div>}
        </section>
        <section className="panel">
          {mode!=='tower'&&<div className="missions" role="group" aria-label="切换任务">{missions.map(m=>
            <button key={m.id} onClick={()=>select(m.id)} aria-pressed={m.id===task}>任务 0{m.id}</button>
          )}</div>}
          <div className="heading"><h1>{heading}</h1>
            {(mode==='workshop'||mode==='tunnel')&&<button className="reset" onClick={()=>{resetAnswer();setDesign(mission.initial);setWind(30)}}><Icon k="reset"/>重置</button>}
          </div>
          <p className="target">{mode==='tower'?'从塔台内部观察跑道、风向与飞行准备状态。':mode==='tunnel'?'观察迎角改变时的升力与气流分离。':mission.target}</p>
          {mode==='base'&&<>
            <div className="runway-icon" aria-hidden="true"><div/><Icon k="flight"/><div/></div>
            <div className="grid">
              <Readout label="跑道长度" value="200 m"/><Readout label="货物载荷" value={mission.payload+' kg'}/>
              <Readout label="功率上限" value={mission.powerCap+' kW'}/><Readout label="障碍高度" value={mission.obstacle+' m'}/>
            </div>
            <p className="tip">点击岛上的建筑，或从工坊开始设计。</p>
            <button className="primary" onClick={()=>navigate('workshop')}>进入设计工坊<Icon k="arrow"/></button>
          </>}
          {mode==='tower'&&<>
            <div className="tower-status"><div><span>塔台状态</span><strong className="good">值守中</strong></div><div><span>跑道状态</span><strong className="good">可用 · 200 m</strong></div><div><span>当前风况</span><strong>{mission.headwind?`逆风 ${mission.headwind} m/s`:'无风'}</strong></div><div><span>安全间隔</span><strong>已确认</strong></div></div>
            <div className="tower-brief"><h2>塔台观察重点</h2><p>塔台负责把机场环境变成飞行决策。观察跑道是否畅通，确认风向和障碍，再把飞机交给设计工坊或试飞跑道。</p><ul><li>跑道长度决定可用的加速距离</li><li>障碍高度决定离地后的爬升要求</li><li>风向和载荷会改变需要的升力</li></ul></div>
            <div className="tower-brief"><h2>值班流程</h2><ol><li>观察落地窗外的跑道与风向标</li><li>确认跑道、障碍和安全间隔</li><li>遇到异常时前往设计工坊或虚拟风洞</li><li>准备完成后进入极限试飞</li></ol></div>
            <div className="tower-brief tower-observe"><h2>内部设备</h2><div><span>雷达扫描</span><strong className="good">正常</strong></div><div><span>落地窗视线</span><strong className="good">清晰</strong></div><div><span>风向标</span><strong>{mission.headwind?'逆风':'静风'}</strong></div><div><span>通信台</span><strong className="good">在线</strong></div></div>
            <div className="buttons"><button className="secondary" onClick={()=>navigate('workshop')}>去设计工坊</button><button className="primary" onClick={()=>navigate('flight')}>开始试飞<Icon k="flight"/></button></div>
          </>}
          {mode==='workshop'&&<>
            <div className="controls">{keys.map(range)}</div>
            <div className="strip">总质量 {totalMass(design,mission)} kg <em/> 翼载荷 {(totalMass(design,mission)/design.area).toFixed(1)} kg/m²</div>
            <LearningGuide mission={mission} design={design} flight={primary}/>
            <div className="buttons"><button className="secondary" onClick={()=>navigate('tunnel')}>进风洞</button>
            <button className="primary" onClick={()=>launch()}>开始试飞<Icon k="flight"/></button></div>
          </>}
          {mode==='tunnel'&&<>
            <div className="controls">
              {range('alpha')}<Range label="试验风速" unit="m/s" min={10} max={60} value={wind} change={setWind}/>
            </div>
            <div className="grid">
              <Readout label="升力" value={Math.round(calibrated.lift)+' N'}/><Readout label="阻力" value={Math.round(calibrated.drag)+' N'}/>
              <Readout label="升力系数" value={calibrated.cl.toFixed(3)}/><Readout label="升阻比" value={(calibrated.lift/calibrated.drag).toFixed(2)}/>
            </div>
            <p className={calibrated.stalled?'warn tip':'good tip'}>{calibrated.stalled?'失速区':'附着流区'} · 本机型临界迎角 {criticalAngle}°</p>
            <button className="primary" onClick={()=>launch()}>用当前迎角试飞<Icon k="flight"/></button>
          </>}
          {inFlight&&<>
            <MetricTable a={primary} b={comparison}/>
            <ReplayReadout a={primary} b={comparison} time={time}/>
            <div className="results" aria-live="polite">
              <span className={primary.passed?'good':'warn'}>橙机 · {primary.reason}</span>
              {comparison&&<span className={comparison.passed?'good':'warn'}>蓝机 · {comparison.reason}</span>}
            </div>
            <div className="buttons">
              <button className="secondary" onClick={()=>navigate('workshop')}>再设计</button>
              {comparison?<button className="primary" onClick={()=>{
                resetAnswer();setDesign(comparison.design);navigate('workshop')
              }}>采用蓝机方案</button>:<button className="primary" onClick={()=>launch(plan.design)}>双机对照<Icon k="compare"/></button>}
            </div>
          </>}
        </section>
      </div>
      <section className="mentor">
        <img src={gull} alt=""/>
        <div className="message"><h2>小鸥 · 工程导师 <small>{enabled?'模型已配置':'本地计算'}</small></h2><p>{coachText}</p></div>
        <div className="mentor-actions">
          <button className="secondary" onClick={()=>setDialog('mentor')}>问导师</button>
          {!inFlight&&<button className="contrast" onClick={()=>launch(plan.design)}><Icon k="compare"/>双机对照</button>}
        </div>
      </section>
      {inFlight&&<Chart a={primary} b={comparison} time={time}/>}
      <footer><span>AEROLAB　/　云端造物局</span><span>教学仿真 · 示例机型与模拟数据</span></footer>
    </main>
    <dialog ref={modal} onCancel={()=>setDialog(null)} onClick={e=>{if(e.target===modal.current)setDialog(null)}}>
      <div className="dialog-body">
        <div className="heading"><h2>{dialog==='archive'?'飞行档案':'小鸥 · 工程导师'}</h2><button aria-label="关闭" className="close" onClick={()=>setDialog(null)}>×</button></div>
        {dialog==='archive'?<>
          <p className="target">{stored?'此浏览器保留最近 20 次试飞。':'浏览器未开放存储，本次记录仅在页面内保留。'}</p>
          {!archive.length&&<p>完成一次试飞后，就可以在这里载入方案。</p>}
          {archive.map((r,i)=><button key={i} className="history" onClick={()=>recall(r)}>
            <span>{missions[r.task-1].name} · {r.b?'双机':'单机'}<small>{r.at}　{r.a.area} m²　{r.a.power} kW　{r.a.alpha}°</small></span>载入
          </button>)}
        </>:<>
          <p className="target">{enabled?'发送问题会把问题和当前试飞参数交给已配置的模型。':'本地模式支持试飞分析、升力与失速问答，以及改装试算。'}</p>
          <div className="prompts">{['分析这次试飞','为什么会失速？','把机翼面积改成 25 平方米','帮我优化设计'].map(q=>
            <button key={q} disabled={busy} onClick={()=>send(q)}>{q}</button>
          )}</div>
          <p className="answer" aria-live="polite">{busy?'正在试算…':answer?answer.source+' · '+answer.text:failure}</p>
          {answer?.proposal&&!busy&&<button className="contrast" onClick={()=>launch(answer.proposal)}>与当前方案同屏试飞</button>}
          <form onSubmit={e=>{e.preventDefault();send(question)}}>
            <input aria-label="问题" maxLength={400} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="例如，把迎角调到 12 度"/>
            <button className="primary" disabled={busy||!question.trim()}>发送</button>
          </form>
        </>}
      </div>
    </dialog>
  </>
}
createRoot(document.getElementById('app')!).render(<App/>)
