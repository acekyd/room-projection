export type Point = { x: number; y: number }
export type Perch = { id: string; name: string; left: Point; right: Point; height?: number }
export type Mapping = { perches: Perch[]; tvBottom: number }
export type House = 'wolf' | 'lion' | 'stag' | 'dragon'
export type Atmosphere = 'winter' | 'embers' | 'both' | 'frost' | 'none'

export const WIDTH = 1600
export const HEIGHT = 1000
export const STORAGE_KEY = 'watch-party-projection-v1'
export const HOUSES: { id: House; name: string; animal: string; color: string }[] = [
  { id: 'wolf', name: 'Stark', animal: 'Direwolf', color: '#d8eff7' },
  { id: 'lion', name: 'Lannister', animal: 'Lion', color: '#f4c572' },
  { id: 'stag', name: 'Baratheon', animal: 'Stag', color: '#e8d6a5' },
  { id: 'dragon', name: 'Targaryen', animal: 'Dragon', color: '#ef8876' },
]

// A wider starter layout, not a measurement of the room. Saved alignment is retained.
export const DEFAULT_MAPPING: Mapping = {
  perches: [
    { id: 'tv', name: 'TV', left: { x: 260, y: 570 }, right: { x: 1310, y: 570 } },
    { id: 'small-frame', name: 'Small frame', left: { x: 340, y: 390 }, right: { x: 580, y: 390 } },
    { id: 'large-frame', name: 'Large frame', left: { x: 880, y: 320 }, right: { x: 1200, y: 320 } },
  ],
  tvBottom: 925,
}

export function isMapping(value: unknown): value is Mapping {
  if (!value || typeof value !== 'object') return false
  const mapping = value as Partial<Mapping>
  const point = (p: unknown): p is Point => !!p && typeof p === 'object'
    && typeof (p as Point).x === 'number' && Number.isFinite((p as Point).x)
    && (p as Point).x >= 0 && (p as Point).x <= WIDTH
    && typeof (p as Point).y === 'number' && Number.isFinite((p as Point).y)
    && (p as Point).y >= 0 && (p as Point).y <= HEIGHT
  return Array.isArray(mapping.perches) && mapping.perches.length === 3
    && DEFAULT_MAPPING.perches.every((expected, i) => {
      const perch = mapping.perches?.[i]
      return perch && perch.id === expected.id && perch.name === expected.name
        && point(perch.left) && point(perch.right) && perch.right.x - perch.left.x >= 60
        && (perch.height === undefined || (i > 0 && typeof perch.height === 'number'
          && Number.isFinite(perch.height) && perch.height >= 20 && perch.height <= HEIGHT))
    })
    && typeof mapping.tvBottom === 'number' && Number.isFinite(mapping.tvBottom)
    && mapping.tvBottom <= HEIGHT
    && mapping.tvBottom > Math.max(mapping.perches[0].left.y, mapping.perches[0].right.y)
}

export function onPerch(perch: Perch, fraction: number): Point {
  return {
    x: perch.left.x + (perch.right.x - perch.left.x) * fraction,
    y: perch.left.y + (perch.right.y - perch.left.y) * fraction,
  }
}

export function frameHeight(perch: Perch, index: number) {
  return perch.height ?? (index === 1 ? 67 : 168)
}

export function framePolygon(perch: Perch, index: number): Point[] {
  const height = frameHeight(perch, index)
  return [perch.left, perch.right,
    { x: perch.right.x, y: perch.right.y + height }, { x: perch.left.x, y: perch.left.y + height }]
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function editPerch(mapping: Mapping, index: number, change: { x?: number; y?: number; width?: number; slope?: number; height?: number }): Mapping {
  const perch = mapping.perches[index]
  const width = clamp(change.width ?? perch.right.x - perch.left.x, 60, WIDTH)
  const x = clamp(change.x ?? perch.left.x, 0, WIDTH - width)
  const limit = index === 0 ? HEIGHT - 1 : HEIGHT
  const slope = clamp(change.slope ?? perch.right.y - perch.left.y, -limit, limit)
  const y = clamp(change.y ?? perch.left.y, Math.max(0, -slope), Math.min(limit, limit - slope))
  const updated = { ...perch, left: { x, y }, right: { x: x + width, y: y + slope },
    ...(index > 0 && change.height !== undefined ? { height: clamp(change.height, 20, HEIGHT) } : {}) }
  return { perches: mapping.perches.map((p, i) => i === index ? updated : p),
    tvBottom: Math.max(mapping.tvBottom, index === 0 ? Math.max(y, y + slope) + 1 : 0) }
}

export function movePerchPoint(mapping: Mapping, index: number, end: 'left' | 'right', point: Point): Mapping {
  const perch = mapping.perches[index]
  const x = clamp(point.x, end === 'left' ? 0 : perch.left.x + 60, end === 'left' ? perch.right.x - 60 : WIDTH)
  const y = clamp(point.y, 0, index === 0 ? HEIGHT - 1 : HEIGHT)
  const updated = { ...perch, [end]: { x, y } }
  return { perches: mapping.perches.map((p, i) => i === index ? updated : p),
    tvBottom: Math.max(mapping.tvBottom, index === 0 ? Math.max(updated.left.y, updated.right.y) + 1 : 0) }
}

export function tableauPose(house: Exclude<House, 'dragon'>, mapping: Mapping, size: number) {
  const index = house === 'wolf' ? 2 : house === 'stag' ? 1 : 0
  const perch = mapping.perches[index]
  const scale = Math.min(size * (house === 'lion' ? 1.65 : 1.4), (perch.right.x - perch.left.x) * .82 / 128)
  return { ...onPerch(perch, house === 'lion' ? .24 : .5), scale, direction: house === 'wolf' ? -1 : 1, index }
}

export function dragonCue(time: number, flyover: number | null, dracarys: number | null, focused = false) {
  const fireAge = dracarys === null ? -1 : time - dracarys
  const manualAge = flyover === null ? -1 : time - flyover
  const autoAge = time % (focused ? 20 : 75) - (focused ? 0 : 8)
  const autoStart = time - autoAge
  const lastManual = Math.max(flyover ?? -Infinity, dracarys ?? -Infinity)
  const interrupted = lastManual <= time && lastManual > autoStart - 12 && lastManual < autoStart + 12
  const age = fireAge >= 0 && fireAge < 12 ? fireAge : manualAge >= 0 && manualAge < 12 ? manualAge : interrupted ? -1 : autoAge
  const breath = fireAge > 3 && fireAge < 7.5 ? Math.min(1, (fireAge - 3) / .8, (7.5 - fireAge) / 1.2) : 0
  return { active: age >= 0 && age < 12, progress: age / 12, breath }
}

export function exclusionPolygon(mapping: Mapping): Point[] {
  const tv = mapping.perches[0]
  return [tv.left, tv.right, { x: tv.right.x, y: mapping.tvBottom }, { x: tv.left.x, y: mapping.tvBottom }]
}
