export type SpriteSheet = {
  width: number
  height: number
  columns: number
  frames: number
  fps: number
  anchorX: number
  anchorY: number
  bodyWidth: number
  contentTop: number
}

export type CreatureSprite = SpriteSheet & { image: CanvasImageSource }

export function spriteFrame(sheet: SpriteSheet, time: number) {
  const index = ((Math.floor(time * sheet.fps) % sheet.frames) + sheet.frames) % sheet.frames
  return {
    x: index % sheet.columns * sheet.width,
    y: Math.floor(index / sheet.columns) * sheet.height,
  }
}

export function drawCreatureSprite(ctx: CanvasRenderingContext2D, sprite: CreatureSprite, time: number, aspect: number) {
  const frame = spriteFrame(sprite, time)
  const scale = 128 / sprite.bodyWidth
  ctx.save()
  ctx.scale(scale, scale * aspect)
  ctx.drawImage(sprite.image, frame.x, frame.y, sprite.width, sprite.height,
    -sprite.anchorX, -sprite.anchorY, sprite.width, sprite.height)
  ctx.restore()
}
