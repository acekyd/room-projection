import { HOUSES, tableauPose, WIDTH } from './model'
import type { House } from './model'
import type { SceneOptions } from './render'
import { drawCreatureSprite } from './sprites'
import { lionPerformance, smooth, wolfPerformance } from './sequences'

function path(ctx: CanvasRenderingContext2D, value: string) {
  ctx.fill(new Path2D(value))
}

function guardian(ctx: CanvasRenderingContext2D, house: Exclude<House, 'dragon'>, time: number, walking = false) {
  const age = time % 10
  const crouch = house === 'lion' && !walking ? smooth(age / 2.5) * (1 - smooth((age - 6) / 3)) : 0
  const bodyY = -48 + crouch * 19
  ctx.strokeStyle = ctx.fillStyle
  ctx.lineCap = 'round'
  for (const [index, x] of [-38, -27, 20, 30].entries()) {
    const gait = walking ? Math.sin(time * 10 + index * 2.3) : 0
    const paw = house === 'stag' && index === 3 && age > 4 && age < 7 ? Math.sin((age - 4) / 3 * Math.PI) : 0
    ctx.lineWidth = house === 'stag' ? 3 : 5
    ctx.beginPath()
    ctx.moveTo(x, bodyY + 9)
    ctx.lineTo(x - gait * 5 + (index > 1 ? crouch * 13 : 0), -19 + crouch * 6)
    ctx.lineTo(x + gait * 10 - paw * 12, -Math.max(0, gait) * 7 - paw * 13)
    ctx.lineTo(x + gait * 10 + 5 - paw * 12, -Math.max(0, gait) * 7 - paw * 13)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.ellipse(-8, bodyY + 4, 39, 13, crouch * .08, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = house === 'lion' ? 3 : 7
  ctx.beginPath()
  ctx.moveTo(-43, bodyY)
  ctx.bezierCurveTo(-72, bodyY + 15, -72, -70 + Math.sin(time * 2) * 12, -58, -67 + Math.sin(time * 2) * 15)
  ctx.stroke()
  ctx.save()
  ctx.translate(22, bodyY)
  if (house === 'wolf') {
    const howl = walking ? 0 : smooth((age - 1) / 2) * (1 - smooth((age - 6.5) / 2))
    ctx.rotate(-howl * .9)
    path(ctx, 'M-8 9L1 -20 9 -34 15 -27 24 -31 25 -17 42 -8 40 -2 23 -3 5 15Z')
    path(ctx, `M22 -3L40 ${-1 + howl * 7}L20 ${4 + howl * 5}Z`)
  } else if (house === 'lion') {
    ctx.beginPath()
    ctx.ellipse(9, -5, 20, 24, 0, 0, Math.PI * 2)
    ctx.fill()
    path(ctx, 'M14 -15L37 -9 36 -1 16 -1Z')
    path(ctx, `M15 0L34 ${2 + crouch * 10}L15 ${8 + crouch * 8}Z`)
  } else {
    const dip = smooth((age - 3) / 2) * (1 - smooth((age - 6) / 2))
    ctx.rotate(dip * .8 + Math.sin(age * 2) * .035)
    path(ctx, 'M-9 10L0 -29 12 -44 28 -38 37 -31 34 -25 16 -27 7 11Z')
    ctx.scale(1 - Math.sin(age * .6) ** 2 * .18, 1)
    ctx.lineWidth = 2.5
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(12, -42); ctx.lineTo(12 + side * 12, -65); ctx.lineTo(12 + side * 20, -86)
      ctx.moveTo(12 + side * 12, -65); ctx.lineTo(12 + side * 28, -73)
      ctx.moveTo(12 + side * 17, -80); ctx.lineTo(12 + side * 9, -89)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function snowbank(ctx: CanvasRenderingContext2D, width: number) {
  ctx.fillStyle = '#bde8ff'
  path(ctx, `M${-width / 2} 0Q${-width * .35} -17 ${-width * .2} -9Q0 -24 ${width * .2} -11Q${width * .4} -18 ${width / 2} 0Z`)
  ctx.strokeStyle = '#e2f5ff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(-width * .4, -3)
  ctx.quadraticCurveTo(0, -14, width * .4, -4)
  ctx.stroke()
}

function grove(ctx: CanvasRenderingContext2D, width: number) {
  ctx.strokeStyle = '#9bc6d4'
  ctx.lineWidth = 2
  for (const direction of [-1, 1]) {
    const x = width * .43 * direction
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, -100)
    for (let i = 0; i < 5; i++) {
      const y = -20 - i * 17
      ctx.moveTo(x, y)
      ctx.lineTo(x + direction * (29 - i * 3), y - 22)
      ctx.moveTo(x, y - 6)
      ctx.lineTo(x - direction * 16, y - 27)
    }
    ctx.stroke()
  }
}

export function drawTableaux(ctx: CanvasRenderingContext2D, time: number, options: SceneOptions, aspect: number) {
  for (const house of ['wolf', 'stag', 'lion'] as const) {
    if (options.house !== 'all' && options.house !== house) continue
    const pose = tableauPose(house, options.mapping, options.size)
    const perch = options.mapping.perches[pose.index]
    const width = (perch.right.x - perch.left.x) * (house === 'lion' ? .42 : .9)
    if (options.elements) {
      ctx.save()
      ctx.translate(pose.x, pose.y - 2)
      ctx.globalAlpha = options.brightness * .65
      if (house === 'wolf') snowbank(ctx, width)
      if (house === 'stag') grove(ctx, width)
      if (house === 'lion') {
        ctx.strokeStyle = '#d4ae65'
        ctx.lineWidth = 3
        for (let sword = -3; sword <= 3; sword++) {
          ctx.save()
          ctx.rotate(sword * .14)
          ctx.beginPath()
          ctx.moveTo(sword * 11, -5)
          ctx.lineTo(sword * 11, -105 + Math.abs(sword) * 12)
          ctx.moveTo(sword * 11 - 7, -64 + Math.abs(sword) * 9)
          ctx.lineTo(sword * 11 + 7, -64 + Math.abs(sword) * 9)
          ctx.stroke()
          ctx.restore()
        }
      }
      const particles = house === 'lion' ? 27 : 18
      for (let i = 0; i < Math.round(particles * options.intensity); i++) {
        const phase = (time * (house === 'lion' ? 19 : house === 'wolf' ? 9 : 5) + i * 11) % 140
        const x = Math.sin(i * 127.1) * width * .45 + Math.sin(time * .3 + i) * 8
        const y = house === 'lion' ? -phase : -140 + phase
        ctx.globalAlpha = options.brightness * Math.sin(phase / 140 * Math.PI) * .8
        ctx.fillStyle = house === 'lion' ? '#ffae62' : '#cdefff'
        ctx.beginPath()
        ctx.ellipse(x, y, house === 'lion' ? 1.5 : 2, house === 'lion' ? 3 : 2, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    const performance = house === 'wolf' ? wolfPerformance(time, options.mapping, options.size) :
      house === 'lion' ? lionPerformance(time, options.mapping, options.size) : null
    const layers = performance?.layers ?? [{ sprite: house, time: (time * .8 + (house === 'lion' ? 2.8 : 6.2)) % 10, direction: pose.direction, opacity: 1 }]
    for (const layer of layers) {
      if (layer.opacity <= 0) continue
      ctx.save()
      ctx.translate(performance?.x ?? pose.x, (performance?.y ?? pose.y) - 2)
      ctx.scale(layer.direction * pose.scale, pose.scale)
      ctx.globalAlpha = options.brightness * layer.opacity
      const image = options.sprites?.[layer.sprite]
      if (image) drawCreatureSprite(ctx, image, layer.time, aspect)
      else {
        ctx.scale(1, aspect)
        ctx.fillStyle = HOUSES.find(h => h.id === house)!.color
        guardian(ctx, house, layer.time, layer.sprite === 'wolfWalk' || layer.sprite === 'lionWalk')
      }
      ctx.restore()
    }
  }
}

export function drawRelics(ctx: CanvasRenderingContext2D, time: number, brightness: number, ravenStart: number | null) {
  ctx.save()
  ctx.globalAlpha = brightness * .35
  ctx.fillStyle = '#b5d8eb'
  ctx.translate(120, 870)
  path(ctx, 'M-3 0L-3 -146 0 -168 3 -146 3 0Z M-27 -42Q0 -50 27 -42L27 -36-27 -36Z M-5 -30H5V-7H-5Z')
  ctx.restore()
  const age = ravenStart === null ? time % 43 - 2 : (time - ravenStart) % 43
  if (age < 0 || age >= 10) return
  for (let i = 0; i < 5; i++) {
    const x = -100 + age / 10 * (WIDTH + 300) - i * 50
    const y = 95 + Math.sin(age * .5 + i) * 22 + i * 12
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1.2 - i * .1, .45 + (Math.sin(time * 5.2 + i) + 1) * .35)
    ctx.globalAlpha = brightness * (.8 - i * .1)
    ctx.fillStyle = '#a3bccb'
    path(ctx, 'M0 0Q-13 -19 -34 -10L-19 1-6 4 0 12 6 4 19 1 34 -10Q13 -19 0 0Z')
    ctx.restore()
  }
}

export function drawDragonFire(ctx: CanvasRenderingContext2D, time: number, strength: number, mouthX: number, mouthY: number) {
  if (strength <= 0) return
  ctx.save()
  const alpha = ctx.globalAlpha
  ctx.translate(mouthX, mouthY)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha *= strength
  const length = 210 + strength * 100
  const gradient = ctx.createLinearGradient(0, 0, length, 95)
  gradient.addColorStop(0, '#fff0bf')
  gradient.addColorStop(.15, '#ffc15c')
  gradient.addColorStop(.55, '#e85a2680')
  gradient.addColorStop(1, '#d7310d00')
  ctx.fillStyle = gradient
  ctx.shadowColor = '#ff9c40'
  ctx.shadowBlur = 5
  for (let layer = 0; layer < 7; layer++) {
    const reach = length * (.72 + layer % 4 * .08)
    const angle = -.03 + layer * .046
    ctx.globalAlpha = alpha * strength * .35
    ctx.beginPath()
    for (let step = 0; step <= 48; step++) {
      const u = step <= 24 ? step / 24 : (48 - step) / 24
      const side = step <= 24 ? -1 : 1
      const width = Math.sin(u * Math.PI) * (12 + layer % 3 * 4)
      const ripple = Math.sin(u * 21 - time * 2.6 + layer * 1.7) * 14 * u * (1 - u)
      const x = u * reach
      const y = x * angle + side * width + ripple
      if (step === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.shadowBlur = 0
  for (let i = 0; i < 30; i++) {
    const phase = (time * 95 + i * 17.1) % length
    ctx.globalAlpha = alpha * strength * (1 - phase / length) * .65
    ctx.fillStyle = '#ffd28a'
    ctx.beginPath()
    ctx.ellipse(phase, phase * .2 + Math.sin(i * 7.3) * phase * .1, 2.5, 1, .2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
