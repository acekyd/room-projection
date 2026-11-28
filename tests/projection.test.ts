import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_MAPPING, dragonCue, editPerch, exclusionPolygon, frameHeight, framePolygon, HEIGHT, isMapping, movePerchPoint, onPerch, tableauPose, WIDTH } from '../src/projection/model.ts'
import { boostProjectionPixels } from '../src/projection/render.ts'
import { spriteFrame } from '../src/projection/sprites.ts'
import { lionPerformance, sequenceCue, sequenceLayers, SHOW_DURATION, wallPerformance, wightPerformance, wolfPerformance } from '../src/projection/sequences.ts'
import type { RoomSequence } from '../src/projection/sequences.ts'
import { clockAt, isOutputMessage, outputSettings } from '../src/projection/outputSync.ts'
import type { OutputState } from '../src/projection/outputSync.ts'
import type { SceneOptions } from '../src/projection/render.ts'

test('sprite playback stays within partial atlas rows and wraps exactly at the loop boundary', () => {
  const sheet = { width: 384, height: 288, columns: 8, frames: 28, fps: 24, anchorX: 192, anchorY: 253, bodyWidth: 352, contentTop: 36 }
  assert.deepEqual(spriteFrame(sheet, 27 / 24), { x: 1152, y: 864 })
  assert.deepEqual(spriteFrame(sheet, 28 / 24), { x: 0, y: 0 })
  assert.deepEqual(spriteFrame(sheet, -1 / 24), { x: 1152, y: 864 })
  const pausedFrame = spriteFrame(sheet, .75)
  assert.deepEqual(spriteFrame(sheet, .75), pausedFrame)
  for (let frame = 0; frame < 1000; frame++) {
    const result = spriteFrame(sheet, frame / 24)
    assert.ok(result.x >= 0 && result.x + sheet.width <= sheet.columns * sheet.width)
    assert.ok(result.y >= 0 && result.y / sheet.height * sheet.columns + result.x / sheet.width < sheet.frames)
  }
})

test('projection contrast boost preserves black and alpha while lifting bright fur', () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 255, 35, 35, 35, 255, 150, 150, 150, 190, 245, 245, 245, 255])
  boostProjectionPixels(pixels)
  assert.deepEqual([...pixels.slice(0, 8)], [0, 0, 0, 255, 0, 0, 0, 255])
  assert.ok(pixels[8] > 150 && pixels[8] < 255)
  assert.equal(pixels[11], 190)
  assert.deepEqual([...pixels.slice(12)], [255, 255, 255, 255])
})

test('each guardian stays on its distinct sloped perch and fits even a short frame', () => {
  const mapping = structuredClone(DEFAULT_MAPPING)
  mapping.perches[1].left.y = 310
  mapping.perches[1].right.y = 350
  mapping.perches[2].left.x = 900
  mapping.perches[2].right.x = 960
  for (const [house, index, fraction] of [['wolf', 2, .5], ['stag', 1, .5], ['lion', 0, .24]] as const) {
    for (const size of [.4, .85, 1.5]) {
      const pose = tableauPose(house, mapping, size)
      assert.equal(pose.index, index)
      assert.deepEqual({ x: pose.x, y: pose.y }, onPerch(mapping.perches[index], fraction))
      assert.ok(pose.scale * 128 <= (mapping.perches[index].right.x - mapping.perches[index].left.x) * .82)
      assert.equal(pose.direction, house === 'wolf' ? -1 : 1)
    }
  }
})

test('the lion prowls with walking frames, plants its feet to roar, and returns along the TV slope', () => {
  const mapping = structuredClone(DEFAULT_MAPPING)
  mapping.perches[0].right.y += 40
  const pose = (time: number) => lionPerformance(time, mapping, 1.15)
  assert.ok(pose(8).x > pose(2).x)
  assert.ok(pose(28).x < pose(22).x)
  assert.equal(pose(12).x, pose(18).x)
  assert.equal(pose(32).x, pose(35).x)
  for (const [time, sprite, direction] of [[5, 'lionWalk', 1], [15, 'lion', 1], [25, 'lionWalk', -1], [33, 'lion', -1]] as const) {
    const performance = pose(time)
    assert.equal(performance.layers[1].sprite, sprite)
    assert.equal(performance.layers[1].direction, direction)
    assert.equal(performance.walking, sprite === 'lionWalk')
    assert.deepEqual({ x: performance.x, y: performance.y }, onPerch(mapping.perches[0],
      (performance.x - mapping.perches[0].left.x) / (mapping.perches[0].right.x - mapping.perches[0].left.x)))
  }
  assert.deepEqual(pose(36), pose(0))
  assert.equal(pose(10 - .0001).x.toFixed(2), pose(10).x.toFixed(2))
  assert.equal(pose(30 - .0001).x.toFixed(2), pose(30).x.toFixed(2))
  const narrow = editPerch(mapping, 0, { width: 60 })
  for (let time = 0; time < 36; time += .25) {
    const performance = lionPerformance(time, narrow, 1.5)
    assert.ok(performance.x - performance.scale * 128 / 2 >= narrow.perches[0].left.x)
    assert.ok(performance.x + performance.scale * 128 / 2 <= narrow.perches[0].right.x)
    assert.equal(performance.layers.reduce((sum, layer) => sum + layer.opacity, 0), 1)
  }
})

test('the Wall erects before cracking, collapses before the walkers emerge, and never flashes between phases', () => {
  const previous = { rise: 0, fracture: 0, collapse: 0, arrival: 0 }
  for (let age = 0; age <= 30; age += .05) {
    const performance = wallPerformance(age)
    for (const phase of ['rise', 'fracture', 'collapse', 'arrival'] as const) {
      assert.ok(performance[phase] >= previous[phase] && performance[phase] <= 1)
      previous[phase] = performance[phase]
    }
    if (performance.fracture > 0) assert.equal(performance.rise, 1)
    if (performance.collapse > 0) assert.equal(performance.fracture, 1)
    if (performance.arrival > 0) assert.equal(performance.collapse, 1)
  }
  assert.deepEqual(previous, { rise: 1, fracture: 1, collapse: 1, arrival: 1 })
  assert.deepEqual(wallPerformance(-5), { rise: 0, fracture: 0, collapse: 0, arrival: 0 })
})

test('frame height preserves old alignments, validates new ones, and follows both sloping top corners', () => {
  assert.ok(isMapping(DEFAULT_MAPPING))
  assert.equal(frameHeight(DEFAULT_MAPPING.perches[1], 1), 67)
  let mapping = editPerch(DEFAULT_MAPPING, 2, { height: 220, slope: 30 })
  assert.ok(isMapping(mapping))
  assert.deepEqual(framePolygon(mapping.perches[2], 2), [
    { x: 880, y: 320 }, { x: 1200, y: 350 }, { x: 1200, y: 570 }, { x: 880, y: 540 },
  ])
  mapping = movePerchPoint(mapping, 2, 'left', { x: 900, y: 310 })
  assert.equal(mapping.perches[2].height, 220)
  for (const height of [null, 0, -5, NaN, Infinity, HEIGHT + 1, '220']) {
    const invalid = structuredClone(mapping)
    Object.assign(invalid.perches[2], { height })
    assert.equal(isMapping(invalid), false)
  }
})

test('wights climb calibrated frame edges, crest without jumping, cross the slope, and fall on the far side', () => {
  const mapping = editPerch(DEFAULT_MAPPING, 2, { height: 220, slope: 30 })
  for (const index of [1, 2] as const) {
    for (const wave of [0, 1]) {
      const start = 16 + wave * 1.05 + (index - 1) * .6
      const pose = (local: number) => wightPerformance(start + local, mapping, index, wave)!
      assert.equal(wightPerformance(start - .01, mapping, index, wave), null)
      assert.equal(pose(2).phase, 'climb')
      assert.ok(pose(1).y > pose(3).y)
      assert.equal(pose(4.5).phase, 'crest')
      assert.equal(pose(7).phase, 'cross')
      assert.equal(pose(10).phase, 'fall')
      const perch = mapping.perches[index]
      const cross = pose(7)
      assert.ok(Math.abs(cross.y + 27 * cross.scale - onPerch(perch, (cross.x - perch.left.x) / (perch.right.x - perch.left.x)).y) < 1e-8)
      assert.ok(pose(11).y > pose(10).y)
      if (wave === 0) {
        assert.ok(pose(8).x > pose(6).x)
        assert.ok(pose(11).x > perch.right.x)
      } else {
        assert.ok(pose(8).x < pose(6).x)
        assert.ok(pose(11).x < perch.left.x)
      }
      for (const boundary of [4, 5.8, 9]) {
        assert.ok(Math.hypot(pose(boundary).x - pose(boundary - .00001).x, pose(boundary).y - pose(boundary - .00001).y) < .01)
      }
      assert.ok(pose(11).rotation !== 0)
      assert.ok(pose(11.9).opacity < .1)
      assert.ok(pose(12).opacity < 1e-10)
    }
  }
  const higher = editPerch(mapping, 2, { height: 300 })
  assert.ok(Math.abs(wightPerformance(18.6, higher, 2, 0)!.y - wightPerformance(18.6, mapping, 2, 0)!.y - 40) < 1e-8)
})

test('whole-line edits preserve slope, clamp bounds, and keep the TV mask ordered', () => {
  let mapping = editPerch(DEFAULT_MAPPING, 1, { x: 400, y: 250, width: 360, slope: 25 })
  assert.deepEqual(mapping.perches[1].left, { x: 400, y: 250 })
  assert.deepEqual(mapping.perches[1].right, { x: 760, y: 275 })
  mapping = editPerch(mapping, 1, { x: WIDTH, y: -50 })
  assert.deepEqual(mapping.perches[1].left, { x: WIDTH - 360, y: 0 })
  assert.deepEqual(mapping.perches[1].right, { x: WIDTH, y: 25 })
  assert.ok(isMapping(mapping))
  for (const index of [0, 1, 2]) {
    for (const change of [{ width: 2 }, { width: 3000 }, { y: HEIGHT, slope: 700 }, { y: -50, slope: -1500 }]) {
      assert.ok(isMapping(editPerch(mapping, index, change)))
    }
  }
  const tv = editPerch(mapping, 0, { y: HEIGHT, slope: 0 })
  assert.equal(tv.perches[0].right.y, HEIGHT - 1)
  assert.equal(tv.tvBottom, HEIGHT)
  assert.deepEqual(DEFAULT_MAPPING.perches[1].left, { x: 340, y: 390 })
})

test('endpoint resizing and frame-gap edits preserve valid geometry', () => {
  let mapping = movePerchPoint(DEFAULT_MAPPING, 0, 'right', { x: -100, y: HEIGHT })
  assert.equal(mapping.perches[0].right.x - mapping.perches[0].left.x, 60)
  assert.equal(mapping.tvBottom, HEIGHT)
  mapping = movePerchPoint(mapping, 2, 'left', { x: 3000, y: -30 })
  assert.equal(mapping.perches[2].right.x - mapping.perches[2].left.x, 60)
  assert.equal(mapping.perches[2].left.y, 0)
  assert.ok(isMapping(mapping))
  const gap = 450
  const widened = editPerch(DEFAULT_MAPPING, 2, { x: DEFAULT_MAPPING.perches[1].right.x + gap })
  assert.equal(widened.perches[2].left.x - widened.perches[1].right.x, gap)
  assert.equal(widened.perches[2].right.x - widened.perches[2].left.x, 320)
  assert.ok(isMapping(widened))
})

test('dragon cues fly only for twelve seconds and manual fire eases in and out', () => {
  assert.equal(dragonCue(7, null, null).active, false)
  assert.equal(dragonCue(8, null, null).progress, 0)
  assert.equal(dragonCue(20, null, null).active, false)
  assert.equal(dragonCue(0, null, null, true).active, true)
  assert.equal(dragonCue(12, null, null, true).active, false)
  assert.equal(dragonCue(100, 100, null).progress, 0)
  assert.equal(dragonCue(111.999, 100, null).active, true)
  assert.equal(dragonCue(112, 100, null).active, false)
  for (const age of [0, 3, 7.5, 12]) assert.equal(dragonCue(100 + age, null, 100).breath, 0)
  assert.ok(Math.abs(dragonCue(103.4, null, 100).breath - .5) < 1e-10)
  assert.equal(dragonCue(105, 102, 100).progress, 5 / 12)
  assert.equal(dragonCue(105, 102, 100).breath, 1)
  assert.ok(Math.abs(dragonCue(106.9, null, 100).breath - .5) < 1e-10)
  assert.ok(dragonCue(103.00001, null, 100).breath < .0001)
  assert.ok(dragonCue(107.49999, null, 100).breath < .0001)
  assert.equal(dragonCue(12, 0, null).active, false, 'do not resume an automatic flight interrupted by a manual cue')
})

test('saved calibration rejects malformed, inverted or out-of-bounds surfaces', () => {
  assert.ok(isMapping(DEFAULT_MAPPING))
  for (const value of [null, {}, { ...DEFAULT_MAPPING, perches: [] }, { ...DEFAULT_MAPPING, tvBottom: 200 }, { ...DEFAULT_MAPPING, tvBottom: NaN }]) {
    assert.equal(isMapping(value), false)
  }
  for (const change of [
    { left: { x: DEFAULT_MAPPING.perches[0].right.x + 1, y: 536 } },
    { right: { x: Infinity, y: 542 } },
    { right: { x: 1200, y: -1 } },
    { id: 'different' },
    { left: null },
  ]) {
    const value = structuredClone(DEFAULT_MAPPING)
    Object.assign(value.perches[0], change)
    assert.equal(isMapping(value), false)
  }
})

test('TV exclusion follows both adjustable top corners and mask bottom', () => {
  const mapping = structuredClone(DEFAULT_MAPPING)
  mapping.perches[0].left = { x: 200, y: 600 }
  mapping.perches[0].right = { x: 1400, y: 620 }
  mapping.tvBottom = 990
  assert.deepEqual(exclusionPolygon(mapping), [
    { x: 200, y: 600 }, { x: 1400, y: 620 },
    { x: 1400, y: 990 }, { x: 200, y: 990 },
  ])
})

test('the director plays separate chapters, fades through black, and wraps from its own start', () => {
  const sequence: RoomSequence = { scene: 'houses', start: 17, auto: true }
  for (const [elapsed, scene, age] of [
    [0, 'houses', 0], [41.5, 'houses', 41.5], [42, 'weirwood', 0],
    [73, 'weirwood', 31], [74, 'wall', 0], [104, 'shadow', 0],
    [127.5, 'shadow', 23.5], [128, 'winter', 0], [151.5, 'winter', 23.5],
    [152, 'houses', 0], [194, 'weirwood', 0],
  ] as const) {
    const cue = sequenceCue(elapsed + 17, sequence)
    assert.equal(cue.scene, scene)
    assert.equal(cue.time, age)
    assert.equal(sequenceLayers(elapsed + 17, sequence).length, 1)
  }
  for (const boundary of [0, 42, 74, 104, 128, SHOW_DURATION]) {
    assert.equal(sequenceCue(boundary + 17, sequence).opacity, 0)
    assert.ok(sequenceCue(boundary + 17 + .01, sequence).opacity < .001)
    if (boundary) assert.ok(sequenceCue(boundary + 17 - .01, sequence).opacity < .001)
  }
  assert.equal(sequenceCue(17 + 3, sequence).opacity, 1)
  assert.deepEqual(sequenceCue(17 - 1, sequence), sequenceCue(17, sequence))
})

test('manual chapters replay locally and crossfade without restarting the shared creature clock', () => {
  const sequence: RoomSequence = { scene: 'weirwood', start: 100, auto: false,
    previous: { scene: 'houses', time: 23, opacity: .8 } }
  assert.deepEqual(sequenceLayers(100, sequence), [
    { scene: 'houses', time: 23, opacity: .8 }, { scene: 'weirwood', time: 0, opacity: 0 },
  ])
  const blend = sequenceLayers(100.8, sequence)
  assert.ok(Math.abs(blend[0].opacity - .4) < 1e-10)
  assert.ok(Math.abs(blend[1].opacity - .5) < 1e-10)
  assert.ok(Math.abs(blend[0].time - 23.8) < 1e-10)
  assert.equal(sequenceLayers(101.6, sequence).length, 1)
  assert.equal(sequenceCue(132, sequence).scene, 'weirwood')
  assert.equal(sequenceCue(132, sequence).time, 0)
  assert.equal(sequenceCue(999, { scene: 'houses', start: 100, auto: false }).opacity, 1)
  assert.equal(sequenceCue(123.99, { scene: 'winter', start: 100, auto: false }).opacity, 1)
  assert.deepEqual(sequenceCue(124, { scene: 'winter', start: 100, auto: false }), { scene: 'winter', time: 0, opacity: 1 })
  assert.deepEqual(sequenceLayers(12), [{ scene: 'houses', time: 12, opacity: 1 }])
})

test('the wolf patrols in both directions but plants its feet for its real howl', () => {
  const mapping = editPerch(DEFAULT_MAPPING, 2, { x: 900, width: 60, y: 310, slope: 30 })
  for (const size of [.4, .85, 1.5]) {
    const perch = mapping.perches[2]
    for (let time = 0; time <= 80; time += .125) {
      const pose = wolfPerformance(time, mapping, size)
      assert.ok(pose.x - pose.scale * 64 >= perch.left.x)
      assert.ok(pose.x + pose.scale * 64 <= perch.right.x)
      assert.ok(Math.abs(pose.y - onPerch(perch, (pose.x - perch.left.x) / 60).y) < 1e-10)
      assert.ok(Math.abs(pose.layers.reduce((sum, layer) => sum + layer.opacity, 0) - 1) < 1e-10)
    }
    assert.ok(wolfPerformance(2, mapping, size).x > wolfPerformance(10, mapping, size).x)
    assert.ok(wolfPerformance(26, mapping, size).x < wolfPerformance(34, mapping, size).x)
    const first = wolfPerformance(14, mapping, size), last = wolfPerformance(21, mapping, size)
    assert.equal(first.walking, false)
    assert.equal(last.x, first.x)
    assert.equal(last.y, first.y)
    assert.ok(last.layers[1].time > first.layers[1].time)
    assert.equal(first.layers[1].sprite, 'wolf')
    assert.equal(wolfPerformance(28, mapping, size).layers[1].sprite, 'wolfWalk')
    for (const boundary of [12, 24, 36, 40]) {
      assert.ok(Math.abs(wolfPerformance(boundary - .0001, mapping, size).x - wolfPerformance(boundary, mapping, size).x) < .001)
    }
  }
})

test('the shared output clock advances even without controller frames, and freezes for pause, blackout or testing', () => {
  const clock = { time: 42, sentAt: 10000, paused: false, speed: 1.5, blackout: false, testing: false }
  assert.equal(clockAt(clock, 14000), 48)
  assert.equal(clockAt(clock, 9000), 42)
  for (const flag of ['paused', 'blackout', 'testing'] as const) {
    assert.equal(clockAt({ ...clock, [flag]: true }, 90000), 42)
  }
  const received = { ...clock, time: clockAt(clock, 14000), sentAt: 14000 }
  assert.equal(clockAt(received, 16000), clockAt(clock, 16000))
})

test('soundtracks travel as separate local blobs, not controller URLs or scene settings', () => {
  const track = { id: 'track-1', name: 'theme.wav', file: new Blob(['local audio'], { type: 'audio/wav' }) }
  assert.equal(isOutputMessage(structuredClone({ kind: 'music', track })), true)
  assert.equal(isOutputMessage({ kind: 'music', track: null }), true)
  for (const invalid of [{ ...track, id: '' }, { ...track, name: '' },
    { ...track, file: 'blob:controller-url' }, { ...track, file: new Blob() }, undefined]) {
    assert.equal(isOutputMessage({ kind: 'music', track: invalid }), false)
  }
})

test('projector updates exclude local images and alignment suppression, and validate all remote geometry', () => {
  const options: SceneOptions = { mapping: DEFAULT_MAPPING, atmosphere: 'winter', house: 'all', animals: true,
    size: 1.15, brightness: .85, intensity: .6, protectTV: true, flyover: null, dracarys: 12, ravens: null,
    elements: true, atmosphereStart: 0, alignment: true, sprites: {},
    visibilityTest: { image: null, variant: 'boosted', width: 147, perch: 1 },
    sequence: { scene: 'wall', auto: false, start: 20, previous: { scene: 'houses', time: 20, opacity: 1 } } }
  const settings = outputSettings(options)
  assert.equal('sprites' in settings, false)
  assert.equal('visibilityTest' in settings, false)
  assert.equal('alignment' in settings, false)
  const state: OutputState = { settings, playback: { paused: false, blackout: false, speed: 1 },
    time: 22, realistic: true, guides: false, guideSize: 8, test: { variant: 'boosted', width: 147, perch: 1 } }
  assert.equal(isOutputMessage(structuredClone({ kind: 'state', state })), true)
  const withHeight = { ...settings, mapping: editPerch(settings.mapping, 1, { height: 190 }) }
  assert.equal(isOutputMessage({ kind: 'state', state: { ...state, settings: withHeight } }), true)
  const invalidHeight = structuredClone(withHeight)
  invalidHeight.mapping.perches[1].height = -1
  assert.equal(isOutputMessage({ kind: 'state', state: { ...state, settings: invalidHeight } }), false)
  assert.equal(isOutputMessage({ kind: 'state', state: { ...state,
    settings: { ...settings, sequence: { scene: 'winter', auto: false, start: 20 } } } }), true)
  for (const change of [{ guideSize: NaN }, { time: Infinity }, { realistic: 'yes' },
    { test: { variant: 'invalid', width: 147, perch: 1 } }, { test: { variant: 'boosted', width: 147, perch: .5 } },
    { playback: { paused: false, speed: -1, blackout: false } },
    { settings: { ...settings, mapping: {} } }, { settings: { ...settings, brightness: 2 } },
    { settings: { ...settings, sequence: { scene: 'unknown', auto: false, start: 20 } } },
    { settings: { ...settings, sequence: { scene: 'wall', auto: false, start: 20, previous: { scene: 'houses', time: 2, opacity: 4 } } } }]) {
    assert.equal(isOutputMessage({ kind: 'state', state: { ...state, ...change } }), false)
  }
  assert.equal(isOutputMessage({ kind: 'clock', clock: { time: 20, sentAt: 1000, paused: true, blackout: false, testing: false, speed: 1 }, aspect: 16 / 9 }), true)
  for (const value of [null, {}, { kind: 'closed', sender: 'unknown' }, { kind: 'clock', clock: { time: 2 }, aspect: 0 }]) {
    assert.equal(isOutputMessage(value), false)
  }
})
