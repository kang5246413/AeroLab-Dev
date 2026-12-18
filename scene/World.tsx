import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import type { Mode, SceneProps } from '../shared/types'
import { atTime, criticalAngle } from '../physics/flight'
import { blocks, makeIsland, makePlane, makeRunway, makeWater } from './blocks'

const pins = [
  {mode:'workshop', name:'设计工坊', point:new T.Vector3(-15,7,-9)},
  {mode:'tunnel', name:'虚拟风洞', point:new T.Vector3(15,8,-9)},
  {mode:'flight', name:'极限试飞', point:new T.Vector3(3,.5,8)},
  {mode:'tower', name:'机场塔台', point:new T.Vector3(0,12,-11)}
] as const
const orange='#ff7427', blue='#117ff0'

function Batch({mesh}:{mesh:T.InstancedMesh}) {
  useEffect(()=>()=> {
    mesh.geometry.dispose()
    for(const m of [mesh.material].flat())m.dispose()
    mesh.dispose()
  },[mesh])
  return <primitive object={mesh}/>
}
function Plane({area,color,angle=0}:{area:number;color:string;angle?:number}) {
  const mesh=useMemo(()=>makePlane(area,color),[area,color])
  const blades=useRef<T.Group>(null)
  useFrame((_,dt)=>{if(blades.current)blades.current.rotation.x+=dt*23})
  return <group rotation-z={angle}>
    <Batch mesh={mesh}/>
    <group ref={blades} position={[3.63,1.4,0]}>
      <mesh><boxGeometry args={[.15,2.54,.23]}/><meshLambertMaterial color="#20384f"/></mesh>
      {[-1,1].map(k=><mesh key={k} position={[0,1.14*k,0]}><boxGeometry args={[.17,.27,.25]}/><meshLambertMaterial color="#fff0ba"/></mesh>)}
    </group>
  </group>
}
function Shadow({width=7}:{width?:number}){
  return <mesh rotation-x={-Math.PI/2} position={[0,.28,0]}>
    <circleGeometry args={[width*.56,12]}/><meshBasicMaterial color="#172838" transparent opacity={.22} depthWrite={false}/>
  </mesh>
}
function Island({design,mode,onNavigate}:SceneProps) {
  const earth=useMemo(makeIsland,[]), waves=useMemo(makeWater,[])
  const fan=useRef<T.Group>(null), radar=useRef<T.Group>(null)
  const details=useMemo(()=>({
    fan:blocks(b=>{
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        b(Math.sin(a)*1.12,Math.cos(a)*1.12-.91,0,.59,1.82,.29,'#7fb0c1',-a)
      }
      b(0,-.48,.2,.94,.96,.42,'#ffc356')
    }),
    radar:blocks(b=>{b(0,0,0,4.08,.94,.42,'#fff0cf');b(0,.94,0,4.08,.21,.43,'#ea6143');b(0,-.4,0,.48,1.7,.5,'#2d5261')}),
    cloud:blocks(b=>{
      b(0,0,0,9,1.5,3,'#f4ffff');b(1.5,1,-.3,5.2,1.9,3.4,'#fffefa');b(1.2,2,0,2.75,2,2.9,'#fffeec')
      b(-4.7,.1,-.35,3,.95,2.6,'#eaffff');b(5,.12,0,4,.86,1.8,'#edffff')
    })
  }),[])
  const clouds=useRef<T.Group>(null)
  useEffect(()=>()=>{details.cloud.geometry.dispose();(details.cloud.material as T.Material).dispose();details.cloud.dispose()},[details])
  useFrame(({clock},dt)=>{
    if(fan.current)fan.current.rotation.z-=dt*3
    if(radar.current)radar.current.rotation.y+=dt*.65
    if(clouds.current)clouds.current.position.x=3*Math.sin(clock.elapsedTime*.12)
  })
  return <>
    <Batch mesh={waves}/><Batch mesh={earth}/>
    <group ref={fan} position={[15,3.72,-4.04]}><Batch mesh={details.fan}/></group>
    <group ref={radar} position={[0,13.45,-11]}><Batch mesh={details.radar}/></group>
    <group position={[0,0,4]}>
      <Shadow/><group position-y={.25}><Plane area={design.area} color={orange} angle={mode==='workshop'?design.alpha*.004:0}/></group>
    </group>
    {mode==='base' && <>
      <group ref={clouds}>
        {[[24,6,-29],[-36,5,-17],[41,5,3],[-28,6,30]].map(([x,y,z],i)=>
          <primitive object={details.cloud.clone()} position={[x,y,z]} scale={i%2?.94:1.25} key={i}/>)}
      </group>
      {pins.map(p=><mesh key={p.mode} position={p.mode==='flight'?[0,1.4,4]:[p.point.x,3,-9]}
        onClick={e=>{if(e.delta<5)onNavigate(p.mode)}}>
        <boxGeometry args={p.mode==='flight'?[17,3.2,6]:[11,6,8]}/>
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false}/>
      </mesh>)}
    </>}
  </>
}

function WindTunnel({design,windSpeed}:SceneProps) {
  const lines=useMemo(()=>{
    const positions=new Float32Array(28*48*3)
    const geometry=new T.BufferGeometry()
    const attr=new T.BufferAttribute(positions,3)
    geometry.setAttribute('position',attr)
    return {geometry,positions,attr}
  },[])
  useEffect(()=>()=>lines.geometry.dispose(),[lines])
  const t=useRef(0)
  useFrame((_,dt)=>{
    t.current+=dt*windSpeed*.31
    const separation=Math.max(0,design.alpha-criticalAngle)/10
    for(let i=0;i<28;i++){
      const lane=i%7, z=(Math.floor(i/7)-1.5)*2.7
      for(let j=0;j<48;j++){
        const n=(i*48+j)*3
        const x=12-((j*.5+i*.73+t.current)%24)
        const wake=separation*Math.max(0,Math.min(1,(-x+.7)/5))
        const dy=(lane-3)*1.01+(lane>=3?.36:-.36)
        lines.positions[n]=x
        lines.positions[n+1]=dy+Math.sign(dy)*.66*Math.exp(-x*x/9)
          + (lane>=3?1.32*register(i,x,t.current)*wake:0)
          - Math.min(1,Math.max(0,-x/7))*design.alpha*.045
        lines.positions[n+2]=z+.3*wake*Math.cos(x*3+t.current+lane)
      }
    }
    lines.attr.needsUpdate=true
  })
  return <>
    <gridHelper args={[42,42,'#276883','#1a4662']} position={[0,-4.4,0]}/>
    <group rotation-z={design.alpha*Math.PI/180}>
      <group position-y={-1.43}><Plane area={design.area} color={orange}/></group>
    </group>
    <points geometry={lines.geometry} frustumCulled={false}>
      <pointsMaterial size={2.7} sizeAttenuation={false} color={design.alpha>criticalAngle?'#ffbc61':'#84f5f9'} transparent opacity={.84}/>
    </points>
  </>
}
function TowerInterior({design}:SceneProps) {
  const room=useMemo(()=>blocks(b=>{
    b(0,-3,0,26,.3,18,'#405b6b')
    b(0,5,-8,26,16,.35,'#234358')
    b(-13,5,0,.35,16,18,'#315b6b'); b(13,5,0,.35,16,18,'#315b6b')
    b(0,-1.5,-7.7,24,8.2,.18,'#0e2e43')
    for(let i=-4;i<=4;i++)b(i*2.35,0,-7.45,1.8,6.4,.12,'#49a7c2')
    for(let i=-5;i<=5;i++)b(i*2.35,0,-7.7,.12,8.2,.28,'#e7dcae')
    b(0,4.3,-7.65,25,.25,.3,'#ffc450')
    for(const x of [-8,-2,4,10]){
      b(x,-2.25,1.9,4.5,.22,2.4,'#6c4938')
      b(x,-2.02,1.9,4.1,.12,2,'#243a4e')
      b(x,-2.02,.75,2.9,.18,.08,'#39aac5')
      b(x,-1.82,.75,1.1,.14,.65,'#ffc450')
    }
    b(-10,-2.25,-1.6,4.3,.22,2.4,'#6c4938'); b(-10,-2.02,-1.6,3.9,.12,2,'#243a4e')
    for(let i=0;i<5;i++)b(-11.3+i*.65,-1.85,-1.6,.42,.35,.32,i%2?'#ffcf59':'#43b8d0')
  }),[])
  const radar=useRef<T.Group>(null)
  useFrame((_,dt)=>{if(radar.current)radar.current.rotation.y+=dt*.8})
  return <>
    <Batch mesh={room}/>
    <group ref={radar} position={[0,2.1,-3.8]}>
      <mesh><cylinderGeometry args={[1.3,1.3,.18,8]}/><meshLambertMaterial color="#ffc450"/></mesh>
      <mesh position={[0,.65,0]} rotation-z={-.45}><boxGeometry args={[.12,1.3,3.4]}/><meshLambertMaterial color="#59c2d4"/></mesh>
    </group>
    <group position={[0,-1.72,5.5]}><Plane area={design.area} color={orange}/></group>
  </>
}
function register(i:number,x:number,t:number){return Math.sin(1.17*x+i+2*t)*.7+.4*Math.cos(2.1*x+i*2+t)}

function Airstrip({mission,primary,comparison,time}:SceneProps) {
  const strips=useMemo(()=>makeRunway(mission.obstacle,!!comparison),[mission.obstacle,!!comparison])
  return <>
    <Batch mesh={strips}/>
    {[primary,comparison].map((flight,i)=>{
      if(!flight)return null
      const s=atTime(flight,time)
      return <group key={i} position={[s.x,0,comparison?(i?-8:8):0]}>
        <Shadow/>
        <group position-y={s.height+.25}>
          <Plane color={i?blue:orange} area={flight.design.area}
            angle={Math.min(1,s.height*1.3)*Math.min(.21,flight.design.alpha*.017)}/>
        </group>
      </group>
    })}
  </>
}

type CameraInput = {yaw:number; pitch:number; zoom:number}
const home=(mode:Mode):CameraInput=>({
  yaw:mode==='workshop'?.81:mode==='tunnel'?.14:mode==='flight'?.1:mode==='tower'?.25:.29,
  pitch:mode==='tunnel'?.12:mode==='flight'?.27:mode==='workshop'?.4:mode==='tower'?.34:.59, zoom:1
})
type RigProps=SceneProps & { rig:React.MutableRefObject<CameraInput>; labels:React.MutableRefObject<(HTMLElement|null)[]> }
function Rig({mode,primary,comparison,time,rig,labels}:RigProps){
  const {camera,size}=useThree()
  const pt=useMemo(()=>new T.Vector3(),[])
  const target=useMemo(()=>new T.Vector3(),[])
  useFrame(()=>{
    const {yaw,pitch,zoom}=rig.current
    const ratio=size.width/size.height
    let span=Math.max(75,46*ratio)
    target.set(0,2,0)
    if(mode==='workshop'){target.set(0,1.5,4);span=Math.max(17,10.6*ratio)}
    if(mode==='tunnel'){target.set(0,0,0);span=Math.max(18,10.2*ratio)}
    if(mode==='tower'){target.set(0,0,-1);span=Math.max(18,11*ratio)}
    if(mode==='flight'){
      const p=atTime(primary,time), q=comparison?atTime(comparison,time):p
      const maxH=Math.max(p.height,q.height)
      target.set((p.x+q.x)/2+4,2+maxH/2,0)
      span=Math.max(38,Math.abs(p.x-q.x)+30,(maxH+(comparison?20:15))*ratio)
    }
    camera.zoom=size.width*zoom/span
    camera.position.set(Math.sin(yaw)*Math.cos(pitch)*120,Math.sin(pitch)*120,Math.cos(yaw)*Math.cos(pitch)*120).add(target)
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    if(mode==='base')pins.forEach((pin,i)=>{
      const el=labels.current[i]
      if(!el)return
      pt.copy(pin.point).project(camera)
      const x=(pt.x+1)*size.width/2,y=(1-pt.y)*size.height/2
      el.style.visibility=x<34||x>size.width-34||y<26||y>size.height-20?'hidden':'visible'
      el.style.left=x+'px'; el.style.top=y+'px'
    })
  })
  return null
}
export function World(props:SceneProps) {
  const {mode,resetView,onNavigate}=props
  const el=useRef<HTMLDivElement>(null), rig=useRef(home(mode))
  const labels=useRef<(HTMLElement|null)[]>([])
  const drag=useRef<{x:number;y:number}|null>(null)
  const [supported]=useState(()=>!!document.createElement('canvas').getContext('webgl2'))
  useEffect(()=>{rig.current=home(mode)},[mode,resetView])
  function zoom(factor:number){rig.current.zoom=T.MathUtils.clamp(rig.current.zoom*factor,.73,2.4)}
  useEffect(()=>{
    const container=el.current!
    const wheel=(e:WheelEvent)=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
    container.addEventListener('wheel',wheel,{passive:false})
    return ()=>container.removeEventListener('wheel',wheel)
  },[])
  return <div className={'world '+mode} ref={el}>
    {supported?<div className="stage" onPointerDown={e=>{
      drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)
    }} onPointerMove={e=>{
      if(!drag.current)return
      const v=rig.current
      v.yaw-=(e.clientX-drag.current.x)*.008
      v.pitch=T.MathUtils.clamp(v.pitch+(e.clientY-drag.current.y)*.006,.07,1.18)
      drag.current={x:e.clientX,y:e.clientY}
    }} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null}>
      <Canvas orthographic camera={{near:.1,far:420,position:[35,65,100]}} dpr={1}
        gl={{antialias:false,alpha:true,powerPreference:'high-performance'}}>
        <ambientLight intensity={1.15} color="#fff7f1"/>
        <hemisphereLight args={['#eafaff','#95bcd5',.87]}/>
        <directionalLight position={[-24,42,18]} intensity={2.07} color="#fff5dc"/>
        <directionalLight position={[18,9,-14]} intensity={.35} color="#a6d4ff"/>
        <Rig {...props} rig={rig} labels={labels}/>
        <Suspense fallback={null}>
          {mode==='flight'?<Airstrip {...props}/>:mode==='tunnel'?<WindTunnel {...props}/>:mode==='tower'?<TowerInterior {...props}/>:<Island {...props}/>} 
        </Suspense>
      </Canvas>
    </div>:<div className="unsupported">当前浏览器未启用 WebGL 2。仍可用参数面板和数据曲线完成实验。</div>}
    {mode==='base' && supported && pins.map((p,i)=>
      <button className={'pin pin'+i} key={p.mode} ref={v=>{labels.current[i]=v}}
        onClick={()=>onNavigate(p.mode)}><span/>{p.name}</button>)}
    <div className="camera-tools">
      <button aria-label="放大场景" onClick={()=>zoom(1.2)}>+</button>
      <button aria-label="缩小场景" onClick={()=>zoom(1/1.2)}>−</button>
      <button aria-label="复位视角" onClick={()=>rig.current=home(mode)}>⟲</button>
    </div>
  </div>
}
