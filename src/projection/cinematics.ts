import { HEIGHT, WIDTH } from './model'
import type { Mapping, Point } from './model'
import type { CreatureSprite } from './sprites'
import { drawCreatureSprite } from './sprites'
import { ROOM_SCENES, smooth, wallPerformance, wightPerformance } from './sequences'
import type { RoomScene } from './sequences'

type Branch = { from: Point; control: Point; to: Point; width: number; delay: number; seed: number }
type IceSlab = { x: number; y: number; width: number; height: number; column: number; row: number; seed: number; shape: Path2D; veins: Path2D }
type VisualOptions = { mapping: Mapping; brightness: number; intensity: number; dragon?: CreatureSprite }
type Cache = {
  mapping: Mapping
  root: Point
  crown: number
  branches: Branch[]
  wall: { left: number; right: number; top: number; bottom: number; slabs: IceSlab[] }
}
const caches = new WeakMap<CanvasRenderingContext2D, Cache>()
const winterDuration = ROOM_SCENES.find(scene => scene.id === 'winter')!.duration
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

function prepare(ctx: CanvasRenderingContext2D, mapping: Mapping): Cache {
  const existing = caches.get(ctx)
  if (existing?.mapping === mapping) return existing
  const root = {
    x: Math.max(65, Math.min(mapping.perches[0].left.x - 70, mapping.perches[1].left.x - 130)),
    y: Math.min(HEIGHT - 20, mapping.tvBottom + 20),
  }
  const crown = Math.max(110, Math.min(mapping.perches[1].left.y, mapping.perches[2].left.y) - 125)
  const branches: Branch[] = []
  const grow = (from: Point, angle: number, length: number, width: number, depth: number, delay: number, seed: number) => {
    const to = { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length }
    const bend = (random(seed) - .5) * length * .5
    branches.push({ from, to, width, delay, seed,
      control: { x: (from.x + to.x) / 2 - Math.sin(angle) * bend, y: (from.y + to.y) / 2 + Math.cos(angle) * bend } })
    if (depth === 0) return
    grow(to, angle - .25 - random(seed + 2) * .4, length * .66, width * .58, depth - 1, delay + .7, seed * 2 + 1)
    grow(to, angle + .27 + random(seed + 3) * .4, length * .7, width * .6, depth - 1, delay + .8, seed * 2 + 2)
  }
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1
    grow({ x: root.x + Math.sin(i) * 12, y: crown + 265 - i * 23 },
      side > 0 ? -.08 - i * .045 : -2.05 - i * .025, side > 0 ? 320 + i * 17 : 105 + i * 11,
      17 - i * .85, 4, 2.4 + i * .18, i + 4)
  }
  const tv = mapping.perches[0]
  const bottom = Math.max(65, Math.min(tv.left.y, tv.right.y) - 22)
  const top = Math.max(20, Math.min(bottom - 60, Math.min(mapping.perches[1].left.y, mapping.perches[2].left.y) - 240))
  // Overscan the beveled slabs so the wall reaches both projection edges.
  const left = -6, right = WIDTH + 6
  const columnWidth = (right - left) / 14, rowHeight = (bottom - top) / 4
  const slabs: IceSlab[] = []
  for (let column = 0; column < 14; column++) {
    for (let row = 0; row < 4; row++) {
      const seed = column * 7 + row + 19
      const w = columnWidth - 3, h = rowHeight - 3
      const crown = row === 3 ? 12 + random(seed) * 24 : 0
      const shape = new Path2D(`M${-w / 2} ${h / 2}L${-w / 2 + 3} ${-h / 2}
        L${-w * .18} ${-h / 2 - crown}L${w * .1} ${-h / 2 + 3}
        L${w * .32} ${-h / 2 - crown * .7}L${w / 2} ${-h / 2 + 5}L${w / 2 - 2} ${h / 2}Z`)
      const veins = new Path2D()
      for (let line = 0; line < 7; line++) {
        const x = (random(seed + line * 13) - .5) * w
        veins.moveTo(x, -h / 2)
        veins.lineTo(x - 3, -h * .08)
        veins.lineTo(x + 4, h / 2)
      }
      slabs.push({ x: left + (column + .5) * columnWidth, y: bottom - (row + .5) * rowHeight,
        width: w, height: h, column, row, seed, shape, veins })
    }
  }
  const result = { mapping, root, crown, branches, wall: { left, right, top, bottom, slabs } }
  caches.set(ctx, result)
  return result
}

function tree(ctx: CanvasRenderingContext2D, age: number, cache: Cache, options: VisualOptions) {
  const { root, crown, branches } = cache
  const growth = smooth(age / 5)
  const faceY = crown + (root.y - crown) * .48
  ctx.save()
  ctx.globalAlpha = options.brightness
  ctx.beginPath()
  ctx.rect(0, root.y - (root.y - crown + 70) * growth, WIDTH, HEIGHT)
  ctx.clip()
  const wood = ctx.createLinearGradient(root.x - 55, 0, root.x + 60, 0)
  wood.addColorStop(0, '#384951')
  wood.addColorStop(.25, '#a7b3b0')
  wood.addColorStop(.6, '#d6d9c8')
  wood.addColorStop(1, '#5d7179')
  ctx.fillStyle = wood
  const trunk = new Path2D(`M${root.x - 72} ${root.y}Q${root.x - 25} ${root.y - 140} ${root.x - 43} ${faceY + 100}
    Q${root.x - 58} ${faceY - 30} ${root.x - 23} ${crown + 130}L${root.x - 6} ${crown}L${root.x + 15} ${crown}
    Q${root.x - 4} ${crown + 160} ${root.x + 42} ${faceY - 70}Q${root.x + 55} ${faceY + 55} ${root.x + 30} ${root.y - 190}
    Q${root.x + 36} ${root.y - 80} ${root.x + 80} ${root.y}Z`)
  ctx.fill(trunk)
  ctx.clip(trunk)
  for (let bark = 0; bark < 45; bark++) {
    const x = root.x - 48 + bark * 2.3
    ctx.strokeStyle = bark % 3 ? '#e2e4d7' : '#34494e'
    ctx.lineWidth = bark % 3 ? .5 + random(bark) : 1.3 + random(bark + 8) * 2
    ctx.beginPath()
    ctx.moveTo(x + Math.sin(bark) * 28, root.y)
    ctx.bezierCurveTo(x + Math.sin(bark * 4) * 34, root.y - 140, x + Math.sin(bark * 7) * 29, crown + 240, root.x + Math.sin(bark * 7) * 12, crown)
    ctx.stroke()
  }
  for (let knot = 0; knot < 6; knot++) {
    const x = root.x + (random(knot + 58) - .5) * 66
    const y = crown + 120 + random(knot + 6) * (root.y - crown - 160)
    ctx.strokeStyle = '#566b6c'
    ctx.lineWidth = 1
    for (let ring = 1; ring < 5; ring++) {
      ctx.beginPath()
      ctx.ellipse(x, y, ring * 2.1, ring * 7, .07, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  ctx.restore()
  ctx.lineCap = 'round'
  for (const branch of branches) {
    const u = smooth((age - branch.delay) / 1.9)
    if (u === 0) continue
    const control = { x: branch.from.x + (branch.control.x - branch.from.x) * u,
      y: branch.from.y + (branch.control.y - branch.from.y) * u }
    const end = { x: (1 - u) ** 2 * branch.from.x + 2 * (1 - u) * u * branch.control.x + u * u * branch.to.x,
      y: (1 - u) ** 2 * branch.from.y + 2 * (1 - u) * u * branch.control.y + u * u * branch.to.y }
    ctx.globalAlpha = options.brightness * .8
    ctx.strokeStyle = '#a8b6b9'
    ctx.lineWidth = branch.width
    ctx.beginPath()
    ctx.moveTo(branch.from.x, branch.from.y)
    ctx.quadraticCurveTo(control.x, control.y, end.x, end.y)
    ctx.stroke()
    ctx.strokeStyle = '#e6e9df'
    ctx.lineWidth = Math.max(.55, branch.width * .23)
    ctx.stroke()
  }
  const face = smooth((age - 5) / 5)
  ctx.save()
  ctx.translate(root.x, faceY)
  ctx.globalAlpha = options.brightness * face
  ctx.fillStyle = '#34464b'
  ctx.fill(new Path2D('M-34 -39Q-18 -62 -5 -33L-10 -25Q-24 -38 -34 -27Z M7 -33Q23 -63 37 -40L34 -28Q23 -40 12 -23Z M-4 -28Q-15 5 -10 16L1 21 9 13Q0 16 -1 4Z M-21 49Q0 32 22 48L19 58Q0 47 -18 59Z'))
  ctx.strokeStyle = '#ecedde'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(-34, -39); ctx.quadraticCurveTo(-19, -64, -5, -33)
  ctx.moveTo(7, -33); ctx.quadraticCurveTo(23, -65, 37, -40)
  ctx.moveTo(-4, -28); ctx.quadraticCurveTo(-15, 5, -10, 16)
  ctx.moveTo(7, -23); ctx.quadraticCurveTo(5, 0, 13, 18)
  ctx.moveTo(-23, 45); ctx.quadraticCurveTo(0, 30, 25, 45)
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 28, -15); ctx.quadraticCurveTo(side * 21, 14, side * 31, 31)
    ctx.moveTo(side * 20, 63); ctx.quadraticCurveTo(side * 14, 89, side * 26, 123)
  }
  ctx.stroke()
  ctx.fillStyle = '#18292e'
  ctx.beginPath()
  ctx.ellipse(-20, -25, 11, 4, -.18, 0, Math.PI * 2)
  ctx.ellipse(22, -25, 11, 4, .18, 0, Math.PI * 2)
  ctx.ellipse(0, 50, 15, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#a06b61'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-22, -20); ctx.quadraticCurveTo(-27, 0, -23, 16 + smooth((age - 9) / 7) * 28)
  ctx.moveTo(24, -20); ctx.quadraticCurveTo(18, -1, 23, 11 + smooth((age - 10) / 7) * 20)
  ctx.stroke()
  ctx.restore()
  for (let leaf = 0; leaf < Math.round(100 * options.intensity); leaf++) {
    const branch = branches[(leaf * 37) % branches.length]
    const elapsed = age - 8 - random(leaf + 55) * 7
    if (elapsed < 0) continue
    const life = (elapsed + random(leaf) * 9) % 12
    ctx.save()
    ctx.globalAlpha = options.brightness * smooth(elapsed) * Math.min(1, life, (12 - life) / 2)
    ctx.translate(branch.to.x + life * (12 + random(leaf + 3) * 16) + Math.sin(age + leaf) * 17, branch.to.y + life * 28)
    ctx.rotate(life * .7 + leaf)
    ctx.fillStyle = leaf % 3 ? '#c06454' : '#e8a68b'
    ctx.beginPath()
    ctx.ellipse(0, 0, 4.5, 1.7 + Math.sin(age + leaf) ** 2 * 1.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function walker(ctx: CanvasRenderingContext2D, age: number, index: number) {
  const stride = Math.sin(age * 2.3 + index * 1.7)
  ctx.fillStyle = '#9dbbc9'
  ctx.fill(new Path2D('M-19 -122L-35 -17-21 -30-13 -11-2 -36 9 -13 25 -33 35 -16 19 -122Z'))
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#d6e9ed'
  ctx.lineWidth = 8
  for (const side of [-1, 1]) {
    const gait = stride * side
    ctx.beginPath()
    ctx.moveTo(side * 9, -62)
    ctx.lineTo(side * 10 + gait * 6, -31)
    ctx.lineTo(side * 11 + gait * 12, -Math.max(0, gait) * 6)
    ctx.lineTo(side * 11 + gait * 12 + 5, -Math.max(0, gait) * 6)
    ctx.stroke()
  }
  ctx.fillStyle = '#e2f0f2'
  ctx.fill(new Path2D('M-20 -122L-29 -111-20 -91-14 -59 0 -52 14 -59 20 -91 29 -111 20 -122 8 -128-8 -128Z'))
  ctx.fillStyle = '#89a8b7'
  ctx.fill(new Path2D('M-20 -122L0 -113 14 -59 0 -52-14 -59-20 -91Z'))
  ctx.strokeStyle = '#f0fafb'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let plate = 0; plate < 3; plate++) {
    ctx.moveTo(-18 + plate * 3, -109 + plate * 14)
    ctx.lineTo(-3, -104 + plate * 14)
    ctx.lineTo(16 - plate * 2, -110 + plate * 14)
  }
  ctx.moveTo(-3, -116); ctx.lineTo(0, -62)
  ctx.stroke()
  ctx.lineWidth = 6
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(side * 23, -115)
    ctx.lineTo(side * 29 - stride * side * 4, -83)
    ctx.lineTo(side * 25 - stride * side * 6, -61)
    ctx.stroke()
  }
  if (index !== 2) {
    ctx.fillStyle = '#c9e1e8'
    ctx.fill(new Path2D('M-9 -156Q-20 -151 -18 -132L-24 -119-15 -125-13 -137-10 -142Z M8 -156Q19 -150 17 -132L23 -118 14 -128 12 -139 9 -143Z'))
  }
  ctx.fillStyle = '#e9f4f5'
  ctx.beginPath()
  ctx.ellipse(0, -145, 10, 15, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#b2ccd5'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(-8, -150); ctx.lineTo(-2, -148)
  ctx.moveTo(8, -150); ctx.lineTo(2, -148)
  ctx.moveTo(-7, -145); ctx.lineTo(-3, -137); ctx.lineTo(0, -142); ctx.lineTo(3, -137); ctx.lineTo(7, -145)
  ctx.moveTo(-4, -135); ctx.lineTo(4, -135)
  ctx.stroke()
  ctx.strokeStyle = '#f2fcff'
  if (index === 2) {
    for (let spike = -2; spike <= 2; spike++) {
      ctx.beginPath()
      ctx.moveTo(spike * 4, -154)
      ctx.lineTo(spike * 6, -170 + Math.abs(spike) * 3)
      ctx.stroke()
    }
  }
  if (index % 2 === 0) {
    ctx.strokeStyle = '#bddae7'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(32, -48); ctx.lineTo(32, -183); ctx.lineTo(37, -170)
    ctx.stroke()
  }
  ctx.fillStyle = '#6de6ff'
  ctx.shadowColor = '#57ccff'
  ctx.shadowBlur = 3
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(side * 3.5, -147, 2.2, 1, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0
}

function wall(ctx: CanvasRenderingContext2D, age: number, cache: Cache, options: VisualOptions, aspect: number) {
  const { left, right, top, bottom, slabs } = cache.wall
  const choreography = wallPerformance(age)
  for (const slab of slabs) {
    const timing = wallPerformance(age - Math.abs(slab.column - 6.5) * .12 - slab.row * .1)
    if (timing.rise === 0) continue
    const fall = slab.column === 0 || slab.column === 13 ? 0 : timing.collapse
    const side = slab.column < 7 ? -1 : 1
    ctx.save()
    if (timing.rise < 1) {
      ctx.beginPath()
      ctx.rect(left, bottom - (bottom - top + 40) * timing.rise, right - left, (bottom - top + 40) * timing.rise)
      ctx.clip()
    }
    ctx.translate(slab.x + side * fall * (80 + random(slab.seed) * 140),
      slab.y + fall * fall * (HEIGHT + slab.height * 2))
    ctx.rotate((random(slab.seed + 3) - .5) * fall * 1.8)
    ctx.globalAlpha = options.brightness
    ctx.clip(slab.shape)
    const ice = ctx.createLinearGradient(-slab.width / 2, 0, slab.width / 2, 0)
    ice.addColorStop(0, '#f7feff')
    ice.addColorStop(.4, '#c5dfe8')
    ice.addColorStop(.72, '#edf9fc')
    ice.addColorStop(1, '#9fbfce')
    ctx.fillStyle = ice
    ctx.fillRect(-slab.width, -slab.height, slab.width * 2, slab.height * 2)
    ctx.strokeStyle = '#91b3c0'
    ctx.lineWidth = .8
    ctx.stroke(slab.veins)
    ctx.fillStyle = '#ffffff'
    ctx.globalAlpha = options.brightness * .25
    ctx.beginPath()
    ctx.moveTo(-slab.width * .45, -slab.height)
    ctx.lineTo(-slab.width * .12, -slab.height)
    ctx.lineTo(-slab.width * .36, slab.height)
    ctx.closePath()
    ctx.fill()
    if (timing.fracture > 0) {
      ctx.beginPath()
      ctx.rect(-slab.width, -slab.height, slab.width * 2, slab.height * 2 * timing.fracture)
      ctx.clip()
      ctx.globalAlpha = options.brightness
      ctx.strokeStyle = '#152f3e'
      ctx.lineWidth = 2 + timing.collapse * 7
      ctx.beginPath()
      ctx.moveTo(-slab.width * .1, -slab.height)
      ctx.lineTo(slab.width * .12, -slab.height * .2)
      ctx.lineTo(-slab.width * .19, slab.height * .15)
      ctx.lineTo(slab.width * .08, slab.height)
      ctx.moveTo(slab.width * .12, -slab.height * .2)
      ctx.lineTo(slab.width * .55, -slab.height * .4)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.globalAlpha = options.brightness * choreography.collapse
  ctx.fillStyle = '#d1e6ee'
  for (let shard = 0; shard < 22; shard++) {
    const x = left + random(shard + 117) * (right - left), width = 8 + random(shard + 14) * 19
    ctx.beginPath()
    ctx.moveTo(x - width, bottom + 3)
    ctx.lineTo(x - width * .2, bottom - 8 - random(shard + 2) * 10)
    ctx.lineTo(x + width, bottom + 3)
    ctx.closePath()
    ctx.fill()
  }
  if (choreography.arrival === 0) return
  const center = (left + right) / 2
  for (let i = 0; i < 5; i++) {
    const arrival = wallPerformance(age - Math.abs(i - 2) * .35).arrival
    if (arrival === 0) continue
    const spacing = Math.min(170, (right - left) * .12) * (.45 + arrival * .55)
    ctx.save()
    ctx.globalAlpha = options.brightness * arrival
    ctx.translate(center + (i - 2) * spacing, bottom - 7 + Math.sin(age * 2.3 + i * 1.7) * 1.5)
    const scale = (.75 + arrival * .8) * (i === 2 ? 1.1 : 1)
    ctx.scale(scale, scale * aspect)
    walker(ctx, age - 16, i)
    ctx.restore()
  }
  climbingWights(ctx, age, options, aspect)
}

function climbingWights(ctx: CanvasRenderingContext2D, age: number, options: VisualOptions, aspect: number) {
  for (const index of [1, 2] as const) {
    for (let wave = 0; wave < 4; wave++) {
      const pose = wightPerformance(age, options.mapping, index, wave, aspect)
      if (!pose || pose.opacity === 0) continue
      const gait = Math.sin(pose.local * 7 + wave)
      ctx.save()
      ctx.translate(pose.x, pose.y)
      ctx.rotate(pose.rotation)
      ctx.scale(pose.direction * pose.scale, pose.scale * aspect)
      ctx.globalAlpha = options.brightness * pose.opacity
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#b7cccf'
      ctx.lineWidth = 3.5
      for (const side of [-1, 1]) {
        const swing = gait * side
        ctx.beginPath()
        ctx.moveTo(side * 5, -2)
        if (pose.phase === 'climb') {
          ctx.lineTo(7 + side * 4, 8 + swing * 6)
          ctx.lineTo(16, 20 + swing * 7)
        } else {
          ctx.lineTo(side * 7 + swing * 6, 12)
          ctx.lineTo(side * 7 + swing * 9, 27 - Math.max(0, swing) * 6)
        }
        ctx.stroke()
        const reach = pose.phase === 'climb' ? -28 + swing * 8 :
          pose.phase === 'crest' ? -28 + 55 * pose.progress :
          pose.phase === 'cross' ? 27 * (1 - smooth(pose.progress / .15)) + swing * 5 : -15 + swing * 22
        ctx.beginPath()
        ctx.moveTo(side * 6, -17)
        ctx.lineTo(pose.phase === 'climb' ? 5 : side * 12, (reach - 17) / 2)
        ctx.lineTo(pose.phase === 'climb' || pose.phase === 'crest' ? 16 : side * 17, reach)
        ctx.stroke()
      }
      ctx.fillStyle = '#536b79'
      ctx.fill(new Path2D('M-6 -21L7 -21 10 -11 6 -4 9 5 2 1-3 7-5 0-10 3-7 -8Z'))
      ctx.strokeStyle = '#d5deda'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-2, -18); ctx.lineTo(0, -4)
      ctx.moveTo(-5, -15); ctx.lineTo(4, -12)
      ctx.moveTo(-4, -10); ctx.lineTo(5, -8)
      ctx.stroke()
      ctx.fillStyle = '#ccdbd8'
      ctx.beginPath()
      ctx.ellipse(0, -29, 6, 8, -.1, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#13232c'
      ctx.fillRect(-4, -31, 8, 3)
      ctx.fillStyle = '#8be9ff'
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.arc(side * 2.5, -30, 1.3, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }
}

function overhead(ctx: CanvasRenderingContext2D, age: number, options: VisualOptions, aspect: number) {
  const moonX = (options.mapping.perches[1].right.x + options.mapping.perches[2].left.x) / 2 + 130
  const moonY = 145
  ctx.save()
  ctx.translate(moonX, moonY)
  ctx.scale(1, aspect)
  ctx.globalAlpha = options.brightness
  ctx.fillStyle = '#d0e0e6'
  ctx.beginPath()
  ctx.arc(0, 0, 43, 0, Math.PI * 2)
  ctx.fill()
  for (let crater = 0; crater < 12; crater++) {
    ctx.globalAlpha = options.brightness * .12
    ctx.fillStyle = '#566e82'
    ctx.beginPath()
    const angle = random(crater) * Math.PI * 2, radius = random(crater + 40) * 30
    ctx.ellipse(Math.cos(angle) * radius, Math.sin(angle) * radius, 2 + random(crater + 9) * 8, 2 + random(crater + 3) * 5, angle, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  const passage = (age - 5) / 14
  if (passage > 0 && passage < 1) {
    ctx.save()
    ctx.globalAlpha = options.brightness
    ctx.translate(-1100 + passage * (WIDTH + 2200), 305 + Math.sin(passage * Math.PI) * 40)
    const scale = (8.8 + Math.sin(passage * Math.PI) * 1.2) * .9
    ctx.scale(scale, scale)
    if (options.dragon) {
      // Center the foot-anchored flight atlas on its torso, not its lowest wing.
      ctx.translate(0, (options.dragon.anchorY - 165) * 128 / options.dragon.bodyWidth * aspect)
      drawCreatureSprite(ctx, options.dragon, age * .7, aspect)
    }
    else {
      ctx.scale(1.6, aspect * 1.6)
      ctx.fillStyle = '#d1a0a5'
      ctx.fill(new Path2D('M-65 4Q-28 -9 -6 -4L13 -12 30 -9 46 -20 56 -16 42 -11 29 -6 15 1 4 5-7 2Z'))
      ctx.scale(1, .8 + Math.sin(age * 4.8) * .2)
      ctx.fill(new Path2D('M0 -2Q-22 -63 -53 -55L-42 -24-28 -32-13 -6Z M2 -2Q20 -66 55 -59L42 -25 28 -35 15 -7Z'))
    }
    ctx.restore()
  }
  ctx.globalAlpha = options.brightness
  const comet = smooth((age - 2) / 3) * smooth((22 - age) / 3)
  const x = WIDTH - 90 - age * 26, y = 65 + age * 3.5
  const tail = ctx.createLinearGradient(x, y, x + 120, y - 45)
  tail.addColorStop(0, '#ffb28e')
  tail.addColorStop(.2, '#c36549')
  tail.addColorStop(1, '#a7462b00')
  ctx.globalAlpha = options.brightness * comet * .8
  ctx.strokeStyle = tail
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y); ctx.lineTo(x + 120, y - 45)
  ctx.stroke()
}

function winter(ctx: CanvasRenderingContext2D, age: number, options: VisualOptions, aspect: number) {
  const phase = age / winterDuration * Math.PI * 2
  const count = Math.round(650 + options.intensity * 350)
  for (let i = 0; i < count; i++) {
    const depth = i % 3
    const travel = (random(i + 231) + age / winterDuration * (depth + 1)) % 1
    const x = (random(i + 77) * (WIDTH + 160) + Math.sin(phase + i) * 70
      + Math.sin(phase * 4 + i * .7) * (12 + depth * 9) + WIDTH + 160) % (WIDTH + 160) - 80
    const y = travel * (HEIGHT + 80) - 40
    ctx.globalAlpha = options.brightness * (.25 + depth * .3)
    ctx.fillStyle = depth === 0 ? '#c4e1ef' : '#f0faff'
    ctx.beginPath()
    ctx.ellipse(x, y, .9 + depth * 1.4, 1.2 + depth * 2.1, -.3, 0, Math.PI * 2)
    ctx.fill()
  }
  const ceiling = Math.min(options.mapping.perches[0].left.y, options.mapping.perches[0].right.y)
  const scale = Math.max(.1, Math.min(1, (ceiling - 45) / (310 * aspect)))
  ctx.save()
  ctx.translate(WIDTH / 2, Math.max(20, Math.min(250, (ceiling - 24) / 2)))
  ctx.scale(scale, scale * aspect)
  ctx.globalAlpha = options.brightness
  ctx.fillStyle = '#f0faff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 168px "Cormorant Garamond", Georgia, serif'
  ctx.letterSpacing = '10px'
  ctx.fillText('WINTER', 0, -55)
  ctx.font = '600 88px "Cormorant Garamond", Georgia, serif'
  ctx.letterSpacing = '8px'
  ctx.fillText('IS COMING...', 0, 85)
  ctx.restore()
}

export function drawCinematic(ctx: CanvasRenderingContext2D, scene: Exclude<RoomScene, 'houses'>, age: number, options: VisualOptions, aspect: number) {
  ctx.save()
  if (scene === 'shadow') overhead(ctx, age, options, aspect)
  else if (scene === 'winter') winter(ctx, age, options, aspect)
  else {
    const cache = prepare(ctx, options.mapping)
    if (scene === 'weirwood') tree(ctx, age, cache, options)
    else wall(ctx, age, cache, options, aspect)
  }
  ctx.restore()
}
