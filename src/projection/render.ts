import { dragonCue, exclusionPolygon, HEIGHT, onPerch, WIDTH } from './model'
import type { Atmosphere, House, Mapping } from './model'
import { drawCreatureSprite } from './sprites'
import type { CreatureSprite } from './sprites'
import { drawDragonFire, drawRelics, drawTableaux } from './tableaux'
import { drawCinematic } from './cinematics'
import { sequenceLayers } from './sequences'
import type { RoomSequence } from './sequences'

export type SceneOptions = {
  mapping: Mapping
  atmosphere: Atmosphere
  house: House | 'all'
  animals: boolean
  size: number
  brightness: number
  intensity: number
  protectTV: boolean
  flyover: number | null
  dracarys: number | null
  ravens: number | null
  elements: boolean
  alignment?: boolean
  atmosphereStart: number
  visibilityTest?: VisibilityTest
  sprites?: Partial<Record<House | 'wolfWalk' | 'lionWalk', CreatureSprite>>
  sequence?: RoomSequence
}

export type TestVariant = 'original' | 'boosted' | 'control'
export type VisibilityTest = {
  image: CanvasImageSource | null
  variant: TestVariant
  width: number
  perch: number
}

export function boostProjectionPixels(pixels: Uint8ClampedArray) {
  for (let i = 0; i < pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      pixels[i + channel] = ((pixels[i + channel] - 128) * 1.6 + 128) * 1.4
    }
  }
}

function drawVisibilityTest(ctx: CanvasRenderingContext2D, test: VisibilityTest, mapping: Mapping) {
  const perch = onPerch(mapping.perches[test.perch], .5)
  // Keep the still's natural proportions even when fullscreen changes the canvas aspect ratio.
  const transform = ctx.getTransform()
  const aspect = transform.a / transform.d
  ctx.save()
  ctx.translate(perch.x, perch.y - 2)
  if (test.variant === 'control') {
    ctx.scale(test.width / 128, test.width / 128 * aspect)
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#ffffff'
    drawAnimal(ctx, 'wolf', 0, 0)
  } else if (test.image) {
    // Measured body bounds and paw baseline in the generated 1536 x 1024 reference.
    const scale = test.width / 1200
    ctx.scale(scale, scale * aspect)
    ctx.drawImage(test.image, -760, -932)
  }
  ctx.restore()
}

function stroke(ctx: CanvasRenderingContext2D, points: number[][], width: number) {
  ctx.beginPath()
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.lineWidth = width
  ctx.stroke()
}

function shape(ctx: CanvasRenderingContext2D, path: string) {
  ctx.fill(new Path2D(path))
}

export function drawAnimal(ctx: CanvasRenderingContext2D, house: House, t: number, jump: number) {
  const gait = t * (house === 'stag' ? 8 : 10)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (house === 'dragon') {
    const flap = Math.sin(t * 4)
    ctx.save()
    ctx.translate(-4, -35)
    ctx.scale(1, .7 + flap * .25)
    shape(ctx, 'M0 0 Q-27 -45 -58 -62 L-42 -23 L-26 -34 L-16 -9 Z')
    shape(ctx, 'M0 0 Q20 -63 47 -72 L39 -33 L23 -40 L15 -11 Z')
    ctx.restore()
  }
  if (house === 'lion') {
    ctx.beginPath()
    ctx.moveTo(-33, -32)
    ctx.bezierCurveTo(-70, -23, -38, -70, -64, -65 + Math.sin(t * 3) * 5)
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(-64, -65 + Math.sin(t * 3) * 5, 6, 4, -.5, 0, Math.PI * 2)
    ctx.fill()
  } else {
    shape(ctx, `M-28 -44 Q-47 ${-44 + Math.sin(t * 4) * 8} -66 -26 Q-54 -23 -45 -29 L-25 -29Z`)
  }
  for (let leg = 0; leg < (house === 'dragon' ? 2 : 4); leg++) {
    const back = leg < 2
    const x = back ? -24 : 24
    const phase = gait + (leg % 2) * Math.PI + (back ? Math.PI * .7 : 0)
    const step = Math.sin(phase) * (1 - jump)
    const footX = x + step * 12 + (back ? -jump * 12 : jump * 15)
    const footY = -Math.max(0, Math.cos(phase) * 9) * (1 - jump) - jump * 20
    ctx.save()
    ctx.globalAlpha *= leg % 2 ? 1 : .55
    stroke(ctx, [[x, -32], [x - step * 6 + (back ? 7 : -4), -15 - jump * 8], [footX, footY], [footX + 6, footY]], house === 'stag' ? 3.2 : 5)
    ctx.restore()
  }
  shape(ctx, 'M-34 -40 Q-27 -51 -8 -47 L20 -48 Q32 -50 37 -38 L28 -24 Q4 -27 -16 -25 L-34 -30Z')
  if (house === 'wolf') {
    shape(ctx, 'M19 -43 L29 -58 L33 -72 L40 -64 L47 -70 L48 -57 L62 -49 L59 -43 L45 -43 L33 -29Z')
    shape(ctx, 'M25 -50 L17 -42 L25 -43 L19 -35 L30 -38Z')
  } else if (house === 'lion') {
    shape(ctx, 'M24 -54 L33 -62 L45 -60 L55 -51 L53 -37 L43 -27 L29 -31 L21 -43Z')
    ctx.save()
    ctx.globalAlpha *= .75
    ctx.beginPath()
    ctx.ellipse(43, -46, 12, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    shape(ctx, 'M45 -49 L60 -46 L59 -39 L48 -39Z')
  } else if (house === 'stag') {
    shape(ctx, 'M20 -42 L30 -69 L37 -75 L45 -72 L53 -64 L50 -59 L37 -62 L32 -34Z')
    stroke(ctx, [[37, -71], [29, -85], [26, -100]], 2.5)
    stroke(ctx, [[30, -85], [18, -88], [15, -94]], 2)
    stroke(ctx, [[27, -94], [19, -99]], 2)
    stroke(ctx, [[39, -72], [44, -89], [42, -105]], 2.5)
    stroke(ctx, [[44, -87], [54, -96], [53, -102]], 2)
    shape(ctx, 'M36 -71 L25 -78 L24 -72 L35 -65Z')
  } else {
    shape(ctx, 'M21 -44 Q33 -70 45 -62 L51 -58 L65 -56 L61 -48 L45 -49 L32 -29Z')
    shape(ctx, 'M35 -59 L30 -72 L43 -64 L45 -73 L50 -61Z')
    for (let i = 0; i < 5; i++) shape(ctx, `M${-24 + i * 10} -46 l4 -8 l5 9Z`)
  }
  ctx.save()
  ctx.fillStyle = '#090d12'
  ctx.beginPath()
  ctx.arc(house === 'stag' ? 44 : house === 'lion' ? 49 : 48, house === 'stag' ? -67 : house === 'wolf' ? -56 : house === 'lion' ? -48 : -57, 1.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function frost(ctx: CanvasRenderingContext2D, time: number, intensity: number) {
  ctx.strokeStyle = '#bde8ff'
  for (let branch = 0; branch < 32; branch++) {
    const side = branch % 2
    const seed = branch * 17.31
    const reach = 40 + (Math.sin(seed) + 1) * 80
    const growth = Math.min(1, Math.max(0, (time - branch * .16) / 8))
    const x = side ? WIDTH : 0
    const y = (branch / 32) * HEIGHT
    ctx.globalAlpha = intensity * (.13 + growth * .3)
    for (let twig = 0; twig < 7; twig++) {
      const length = reach * growth * twig / 7
      const direction = side ? -1 : 1
      stroke(ctx, [[x + direction * length, y - length * .35],
        [x + direction * (length + reach * growth / 7), y - (length + reach * growth / 7) * .35]], 1.4)
      stroke(ctx, [[x + direction * length, y - length * .35],
        [x + direction * (length + 12 * growth), y - length * .35 - 19 * growth]], 1)
    }
  }
  ctx.globalAlpha = 1
}

export function renderScene(ctx: CanvasRenderingContext2D, time: number, options: SceneOptions) {
  const { mapping } = options
  const transform = ctx.getTransform()
  const aspect = transform.a / transform.d
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  if (options.alignment) return
  ctx.save()
  if (options.protectTV) {
    const mask = new Path2D()
    mask.rect(0, 0, WIDTH, HEIGHT)
    exclusionPolygon(mapping).forEach((p, i) => i ? mask.lineTo(p.x, p.y) : mask.moveTo(p.x, p.y))
    mask.closePath()
    ctx.clip(mask, 'evenodd')
  }
  ctx.globalAlpha = options.brightness
  if (options.visibilityTest) {
    drawVisibilityTest(ctx, options.visibilityTest, mapping)
    ctx.restore()
    return
  }
  for (const layer of sequenceLayers(time, options.sequence)) {
    if (layer.opacity <= 0) continue
    const lighting = { ...options, brightness: options.brightness * layer.opacity }
    ctx.save()
    if (layer.scene === 'houses') drawHouses(ctx, time, lighting, aspect)
    else drawCinematic(ctx, layer.scene, layer.time, { ...lighting, dragon: options.sprites?.dragon }, aspect)
    ctx.restore()
  }
  ctx.restore()
}

function drawHouses(ctx: CanvasRenderingContext2D, time: number, options: SceneOptions, aspect: number) {
  const { mapping, atmosphere, intensity } = options
  const snow = atmosphere === 'winter' || atmosphere === 'both' || atmosphere === 'frost'
  const fire = atmosphere === 'embers' || atmosphere === 'both'
  for (let i = 0; i < Math.round(160 * intensity); i++) {
    const seed = i * 127.13
    const isEmber = fire && (!snow || i % 2 === 0)
    const speed = 16 + (i % 7) * 7
    const x = ((Math.sin(seed) * .5 + .5) * WIDTH + Math.sin(time * .22 + i) * 35 + WIDTH) % WIDTH
    const travel = (i * 73.1 + time * speed) % (HEIGHT + 40)
    const y = isEmber ? HEIGHT + 20 - travel : travel - 20
    if ((!snow && !fire) || (atmosphere === 'both' && (isEmber ? x > WIDTH * .55 : x < WIDTH * .45))) continue
    ctx.fillStyle = isEmber ? '#ffae62' : '#cceafa'
    ctx.globalAlpha = options.brightness * (.18 + (i % 5) * .13)
    ctx.beginPath()
    ctx.ellipse(x, y, isEmber ? 1.5 : 1 + i % 3, isEmber ? 3 : 1 + i % 3, .3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = options.brightness
  if (atmosphere === 'frost') {
    ctx.save()
    frost(ctx, time - options.atmosphereStart, intensity * options.brightness)
    ctx.restore()
    for (const perch of mapping.perches) {
      const p = onPerch(perch, .5)
      ctx.strokeStyle = '#bde8ff'
      ctx.shadowColor = '#86c9ee'
      ctx.shadowBlur = 12
      stroke(ctx, [[perch.left.x, perch.left.y - 2], [p.x, p.y - 4], [perch.right.x, perch.right.y - 2]], 2)
    }
    ctx.shadowBlur = 0
  }
  if (options.animals) drawTableaux(ctx, time, options, aspect)
  if (options.elements) drawRelics(ctx, time, options.brightness, options.ravens)
  const flight = dragonCue(time, options.flyover, options.dracarys, options.house === 'dragon')
  const manualFlight = options.flyover !== null && time - options.flyover >= 0 && time - options.flyover < 12
  const manualFire = options.dracarys !== null && time - options.dracarys >= 0 && time - options.dracarys < 12
  if (flight.active && (options.animals || manualFire || manualFlight)) {
    const { progress } = flight
    const sprite = options.sprites?.dragon
    // Reserve the tallest wingbeat plus the flight bob so no wing clips the ceiling.
    const flightY = sprite ? Math.max(120, (sprite.anchorY - sprite.contentTop) * 128 / sprite.bodyWidth * 2.2 * aspect + 45) : 120
    ctx.save()
    ctx.translate(-180 + progress * (WIDTH + 360), flightY + Math.sin(progress * Math.PI * 2) * 35)
    ctx.scale(2.2, 2.2)
    ctx.fillStyle = '#ce8990'
    ctx.strokeStyle = '#ce8990'
    ctx.shadowColor = '#ee8472'
    ctx.shadowBlur = sprite ? 0 : 16
    ctx.globalAlpha = options.brightness
    if (flight.breath > 0) {
      // The muzzle is measured relative to the padded flight atlas's body anchor.
      const muzzleX = sprite ? (300 - sprite.anchorX) * 128 / sprite.bodyWidth : 65
      const muzzleY = sprite ? (153 - sprite.anchorY) * 128 / sprite.bodyWidth * aspect : -56 * aspect
      drawDragonFire(ctx, time, flight.breath, muzzleX, muzzleY)
    }
    if (sprite) drawCreatureSprite(ctx, sprite, time, aspect)
    else {
      ctx.scale(1, aspect)
      drawAnimal(ctx, 'dragon', time, 1)
    }
  }
  ctx.restore()
}
