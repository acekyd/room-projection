import { frameHeight, onPerch, tableauPose } from './model'
import type { Mapping } from './model'

export const ROOM_SCENES = [
  { id: 'houses', title: 'Houses in motion', note: 'Patrol, howl, prowl, roar & antler turn', duration: 42, key: '1' },
  { id: 'weirwood', title: 'Weirwood awakens', note: 'Growing branches & falling red leaves', duration: 32, key: '2' },
  { id: 'wall', title: 'The Wall breaks', note: 'Shattering ice, walkers & frame-climbing wights', duration: 30, key: '3' },
  { id: 'shadow', title: 'Something overhead', note: 'A giant flying dragon, moon & red comet', duration: 24, key: '4' },
  { id: 'winter', title: 'Winter is coming...', note: 'White lettering & a heavy snowstorm', duration: 24, key: '5' },
] as const

export type RoomScene = typeof ROOM_SCENES[number]['id']
export type SceneLayer = { scene: RoomScene; time: number; opacity: number }
export type RoomSequence = {
  scene: RoomScene
  start: number
  auto: boolean
  previous?: SceneLayer
}

export const SHOW_DURATION = ROOM_SCENES.reduce((sum, scene) => sum + scene.duration, 0)
export const smooth = (value: number) => {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

export function wallPerformance(age: number) {
  return {
    rise: smooth(age / 4),
    fracture: smooth((age - 5) / 6),
    collapse: smooth((age - 11) / 4),
    arrival: smooth((age - 16) / 8),
  }
}

export function wightPerformance(age: number, mapping: Mapping, index: 1 | 2, wave: number, aspect = 1) {
  const elapsed = age - 16 - wave * 1.05 - (index - 1) * .6
  if (elapsed < 0) return null
  const local = elapsed % 12
  const perch = mapping.perches[index]
  const direction = wave % 2 === 0 ? 1 : -1
  const scale = Math.min(.9 + wave % 3 * .06, (perch.right.x - perch.left.x) / 80)
  const margin = 18 * scale / (perch.right.x - perch.left.x)
  const edge = direction === 1 ? perch.left : perch.right
  const start = onPerch(perch, direction === 1 ? margin : 1 - margin)
  const end = onPerch(perch, direction === 1 ? 1 - margin : margin)
  const body = scale * aspect
  const opacity = smooth(local / .35) * (1 - smooth((local - 11.3) / .7))
  const phase = local < 4 ? 'climb' : local < 5.8 ? 'crest' : local < 9 ? 'cross' : 'fall'
  const progress = phase === 'climb' ? local / 4 : phase === 'crest' ? (local - 4) / 1.8 :
    phase === 'cross' ? (local - 5.8) / 3.2 : (local - 9) / 3
  let x: number, y: number
  let rotation = 0
  if (phase === 'climb') {
    x = edge.x - direction * 16 * scale
    y = edge.y + frameHeight(perch, index) * (1 - progress) + 24 * body
  } else if (phase === 'crest') {
    x = edge.x - direction * 16 * scale + (start.x - edge.x + direction * 16 * scale) * progress
    y = edge.y + (start.y - edge.y) * progress + (24 - 51 * progress) * body
    rotation = -direction * Math.sin(progress * Math.PI) * .5
  } else if (phase === 'cross') {
    x = start.x + (end.x - start.x) * progress
    y = start.y + (end.y - start.y) * progress - 27 * body
  } else {
    x = end.x + direction * 64 * scale * progress
    y = end.y - 27 * body + progress * progress * (frameHeight(perch, index) + 100 * body)
    rotation = direction * progress * Math.PI * 2.5
  }
  return { x, y, direction, scale, phase, progress, rotation, opacity, local }
}

export function sequenceCue(time: number, sequence: RoomSequence): SceneLayer {
  const elapsed = Math.max(0, time - sequence.start)
  let age = elapsed % SHOW_DURATION
  let scene = ROOM_SCENES.find(item => item.id === sequence.scene)!
  if (sequence.auto) {
    for (const candidate of ROOM_SCENES) {
      scene = candidate
      if (age < candidate.duration) break
      age -= candidate.duration
    }
  } else age = elapsed % scene.duration
  const opacity = !sequence.auto && (scene.id === 'houses' || scene.id === 'winter') ? 1 :
    Math.min(smooth(age / 1.6), smooth((scene.duration - age) / 1.8))
  return { scene: scene.id, time: age, opacity }
}

export function sequenceLayers(time: number, sequence?: RoomSequence): SceneLayer[] {
  if (!sequence) return [{ scene: 'houses', time, opacity: 1 }]
  const current = sequenceCue(time, sequence)
  const elapsed = Math.max(0, time - sequence.start)
  if (!sequence.previous || time >= sequence.start + 1.6) return [current]
  const mix = smooth(elapsed / 1.6)
  return [
    { ...sequence.previous, time: sequence.previous.time + elapsed, opacity: sequence.previous.opacity * (1 - mix) },
    { ...current, opacity: mix },
  ]
}

type PerformanceLayer = { sprite: 'wolf' | 'wolfWalk' | 'lion' | 'lionWalk'; time: number; direction: number; opacity: number }

export function wolfPerformance(time: number, mapping: Mapping, size: number) {
  const pose = tableauPose('wolf', mapping, size)
  const perch = mapping.perches[pose.index]
  const width = perch.right.x - perch.left.x
  const travel = Math.max(0, width - pose.scale * 128) * .8
  const age = ((time % 40) + 40) % 40
  const phase = age < 12 ? 0 : age < 24 ? 1 : age < 36 ? 2 : 3
  const start = [0, 12, 24, 36][phase]
  const local = age - start
  const walking = phase === 0 || phase === 2
  const direction = phase < 2 ? -1 : 1
  const fraction = phase === 0 ? 1 - local / 12 : phase === 1 ? 0 : phase === 2 ? local / 12 : 1
  const x = pose.x + (fraction - .5) * travel
  const position = onPerch(perch, (x - perch.left.x) / width)
  // Match paw cadence to actual distance instead of walking on a treadmill.
  const gait = travel / (pose.scale * 128) * (64 / 24) * local / 12
  const current: PerformanceLayer = {
    sprite: walking ? 'wolfWalk' : 'wolf',
    time: walking ? gait : phase === 1 ? Math.min(local * .85, 9.8) : 9.5 + local * .075,
    direction, opacity: smooth(local / .7),
  }
  const previous: PerformanceLayer = {
    sprite: phase === 1 || phase === 3 ? 'wolfWalk' : 'wolf',
    time: phase === 1 || phase === 3 ? travel / (pose.scale * 128) * (64 / 24) : 9.8,
    direction: phase === 0 ? 1 : phase === 2 ? -1 : direction,
    opacity: 1 - current.opacity,
  }
  return { ...pose, ...position, layers: [previous, current], walking, action: local }
}

export function lionPerformance(time: number, mapping: Mapping, size: number) {
  const pose = tableauPose('lion', mapping, size)
  const perch = mapping.perches[pose.index]
  const width = perch.right.x - perch.left.x
  const margin = pose.scale * 128 * .55
  const startX = Math.max(perch.left.x + margin, Math.min(perch.right.x - margin, pose.x))
  const travel = Math.min(220, width * .25, perch.right.x - margin - startX)
  const age = ((time % 36) + 36) % 36
  const phase = age < 10 ? 0 : age < 20 ? 1 : age < 30 ? 2 : 3
  const local = age - [0, 10, 20, 30][phase]
  const walking = phase === 0 || phase === 2
  const direction = phase < 2 ? 1 : -1
  const fraction = phase === 0 ? local / 10 : phase === 1 ? 1 : phase === 2 ? 1 - local / 10 : 0
  const position = onPerch(perch, (startX + fraction * travel - perch.left.x) / width)
  const gait = travel / (pose.scale * 128) * (28 / 24) * local / 10
  const current: PerformanceLayer = {
    sprite: walking ? 'lionWalk' : 'lion',
    time: walking ? gait : phase === 1 ? Math.min(local, 9.8) : 9.5 + local * .075,
    direction, opacity: smooth(local / .7),
  }
  const previous: PerformanceLayer = {
    sprite: walking ? 'lion' : 'lionWalk',
    time: walking ? 9.8 : travel / (pose.scale * 128) * (28 / 24),
    direction: phase === 0 ? -1 : phase === 2 ? 1 : direction,
    opacity: 1 - current.opacity,
  }
  return { ...pose, ...position, layers: [previous, current], walking, action: local }
}
