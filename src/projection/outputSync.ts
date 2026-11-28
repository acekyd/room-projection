import { HOUSES, isMapping } from './model'
import type { SceneOptions, TestVariant } from './render'
import { ROOM_SCENES } from './sequences'

export type Playback = { paused: boolean; speed: number; blackout: boolean }
export type SharedClock = Playback & { time: number; sentAt: number; testing: boolean }
export type OutputSettings = Pick<SceneOptions,
  'mapping' | 'atmosphere' | 'house' | 'animals' | 'size' | 'brightness' | 'intensity' |
  'protectTV' | 'flyover' | 'dracarys' | 'ravens' | 'elements' | 'atmosphereStart' | 'sequence'>
export type OutputState = {
  settings: OutputSettings
  playback: Playback
  time: number
  realistic: boolean
  test?: { variant: TestVariant; width: number; perch: number }
  guides: boolean
  guideSize: number
}
export type Soundtrack = { id: string; name: string; file: Blob }
export type OutputMessage =
  | { kind: 'ready' }
  | { kind: 'state'; state: OutputState }
  | { kind: 'clock'; clock: SharedClock; aspect: number }
  | { kind: 'closed'; sender: 'controller' | 'output' }
  | { kind: 'music'; track: Soundtrack | null }

export const outputChannelName = (id: string) => `living-realm-projector:${id}`
export const sharedNow = () => performance.timeOrigin + performance.now()

export function clockAt(clock: SharedClock, now: number) {
  return clock.time + (clock.paused || clock.blackout || clock.testing ? 0 : Math.max(0, now - clock.sentAt) / 1000 * clock.speed)
}

export function outputSettings(options: SceneOptions): OutputSettings {
  return {
    mapping: options.mapping, atmosphere: options.atmosphere, house: options.house,
    animals: options.animals, size: options.size, brightness: options.brightness,
    intensity: options.intensity, protectTV: options.protectTV, flyover: options.flyover,
    dracarys: options.dracarys, ravens: options.ravens, elements: options.elements,
    atmosphereStart: options.atmosphereStart, sequence: options.sequence,
  }
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object'
const number = (value: unknown, min = 0, max = Infinity): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const boolean = (value: unknown): value is boolean => typeof value === 'boolean'
const scene = (value: unknown) => ROOM_SCENES.some(item => item.id === value)
const playback = (value: unknown) => record(value) && boolean(value.paused)
  && boolean(value.blackout) && number(value.speed, .25, 1.5)

export function isOutputMessage(value: unknown): value is OutputMessage {
  if (!record(value)) return false
  if (value.kind === 'ready') return true
  if (value.kind === 'music') {
    const track = value.track
    return track === null || (record(track) && typeof track.id === 'string' && track.id.length > 0
      && typeof track.name === 'string' && track.name.length > 0 && track.file instanceof Blob && track.file.size > 0)
  }
  if (value.kind === 'closed') return value.sender === 'controller' || value.sender === 'output'
  if (value.kind === 'clock') {
    const clock = value.clock
    return record(clock) && playback(clock) && number(clock.time) && number(clock.sentAt) && boolean(clock.testing) && number(value.aspect, .1, 10)
  }
  if (value.kind !== 'state' || !record(value.state)) return false
  const state = value.state, settings = state.settings
  if (!record(settings) || !isMapping(settings.mapping) || !playback(state.playback)
    || !number(state.time) || !boolean(state.realistic) || !boolean(state.guides) || !number(state.guideSize, 2, 18)
    || typeof settings.atmosphere !== 'string' || !['winter', 'embers', 'both', 'frost', 'none'].includes(settings.atmosphere)
    || !(settings.house === 'all' || HOUSES.some(house => house.id === settings.house))
    || !['animals', 'protectTV', 'elements'].every(key => boolean(settings[key]))
    || !number(settings.size, .4, 1.5) || !number(settings.brightness, .1, 1)
    || !number(settings.intensity, 0, 1) || !number(settings.atmosphereStart)
    || !['flyover', 'dracarys', 'ravens'].every(key => settings[key] === null || number(settings[key]))) return false
  if (settings.sequence !== undefined) {
    const sequence = settings.sequence
    if (!record(sequence) || !scene(sequence.scene) || !number(sequence.start) || !boolean(sequence.auto)) return false
    if (sequence.previous !== undefined) {
      const previous = sequence.previous
      if (!record(previous) || !scene(previous.scene) || !number(previous.time) || !number(previous.opacity, 0, 1)) return false
    }
  }
  if (state.test !== undefined) {
    const test = state.test
    if (!record(test) || typeof test.variant !== 'string' || !['original', 'boosted', 'control'].includes(test.variant)
      || !number(test.width, 50, 768) || !number(test.perch, 0, 2) || !Number.isInteger(test.perch)) return false
  }
  return true
}
