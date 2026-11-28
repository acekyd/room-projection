import { useEffect, useState } from 'react'
import wolfReference from '../assets/direwolf-reference.png'
import spriteSheets from '../assets/projection/sprites.json'
import motionSheets from '../assets/projection/motions.json'
import { boostProjectionPixels } from './render'
import type { House } from './model'
import type { CreatureSprite } from './sprites'

export function useProjectionAssets(realistic: boolean, testing: boolean, onError: (error: string) => void) {
  const [sprites, setSprites] = useState<Partial<Record<House | 'wolfWalk' | 'lionWalk', CreatureSprite>>>({})
  const [wolfImages, setWolfImages] = useState<{ original: HTMLImageElement; boosted: HTMLCanvasElement } | null>(null)
  useEffect(() => {
    if (!realistic || testing) return
    let active = true
    const sources = {
      wolf: new URL('../assets/projection/wolf-action.webp', import.meta.url).href,
      wolfWalk: new URL('../assets/projection/wolf.webp', import.meta.url).href,
      lion: new URL('../assets/projection/lion-action.webp', import.meta.url).href,
      lionWalk: new URL('../assets/projection/lion.webp', import.meta.url).href,
      stag: new URL('../assets/projection/stag-action.webp', import.meta.url).href,
      dragon: new URL('../assets/projection/dragon.webp', import.meta.url).href,
    }
    for (const id of Object.keys(sources) as (keyof typeof sources)[]) {
      const image = new Image()
      image.onload = () => {
        if (!active) return
        const sheet = id === 'dragon' ? spriteSheets.dragon : id === 'wolfWalk' ? spriteSheets.wolf :
          id === 'lionWalk' ? spriteSheets.lion : motionSheets[id]
        if (image.naturalWidth !== sheet.width * sheet.columns
          || image.naturalHeight !== sheet.height * Math.ceil(sheet.frames / sheet.columns)) {
          onError(`The ${id} asset has invalid dimensions. Use silhouettes or reload to retry.`)
          return
        }
        setSprites(current => ({ ...current, [id]: { ...sheet, image } }))
      }
      image.onerror = () => { if (active) onError(`The ${id} asset could not load. Its silhouette is shown instead; reload to retry.`) }
      image.src = sources[id]
    }
    return () => { active = false }
  }, [realistic, testing, onError])

  useEffect(() => {
    if (!testing || wolfImages) return
    let active = true
    const image = new Image()
    image.onload = () => {
      if (!active) return
      const boosted = document.createElement('canvas')
      boosted.width = image.naturalWidth
      boosted.height = image.naturalHeight
      const ctx = boosted.getContext('2d')
      if (!ctx) { onError('Cannot prepare the wolf comparison: Canvas 2D is unavailable.'); return }
      ctx.drawImage(image, 0, 0)
      const pixels = ctx.getImageData(0, 0, boosted.width, boosted.height)
      boostProjectionPixels(pixels.data)
      ctx.putImageData(pixels, 0, 0)
      setWolfImages({ original: image, boosted })
    }
    image.onerror = () => { if (active) onError('The generated wolf could not be loaded. Reload the page to retry the image test.') }
    image.src = wolfReference
    return () => { active = false }
  }, [testing, wolfImages, onError])
  return { sprites, wolfImages }
}
