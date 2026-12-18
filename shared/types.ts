// 四人共用的接口。长度用 m，面积用 m²，时间用 s，质量用 kg，速度用 m/s，角度用度。
export type Mode = 'base' | 'workshop' | 'tunnel' | 'flight' | 'tower'
export type Design = { area: number; mass: number; power: number; alpha: number }
export type Mission = {
  id: number; name: string; target: string; payload: number; headwind: number
  obstacle: number; powerCap: number; initial: Design
}
export type Sample = {
  t: number; x: number; height: number; speed: number; lift: number; energy: number
}
export type Flight = {
  design: Design; samples: Sample[]; end: Sample; liftoff: number | null
  passed: boolean; score: number; reason: string
}
export type Proposal = { design: Design; explanation: string }
export type SceneProps = {
  mode: Mode; mission: Mission; design: Design; windSpeed: number
  primary: Flight; comparison?: Flight; time: number; resetView: number
  onNavigate: (mode: Mode) => void
}
