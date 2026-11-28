import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { Expand, Eye, EyeOff, Flame, MonitorUp, Move, Pause, Play, RotateCcw, ScanEye, Snowflake, Upload, X } from 'lucide-react'
import { DEFAULT_MAPPING, editPerch, exclusionPolygon, framePolygon, HEIGHT, HOUSES, isMapping, movePerchPoint, STORAGE_KEY, WIDTH } from './model'
import type { Atmosphere, House, Mapping, Point } from './model'
import { drawAnimal, renderScene } from './render'
import type { SceneOptions, TestVariant, VisibilityTest } from './render'
import { ROOM_SCENES, sequenceCue, SHOW_DURATION } from './sequences'
import type { RoomScene, RoomSequence } from './sequences'
import MappingEditor from './MappingEditor'
import ProjectorOutput from './ProjectorOutput'
import ProjectionMusic from './ProjectionMusic'
import { useProjectionAssets } from './useProjectionAssets'
import { clockAt, isOutputMessage, outputChannelName, outputSettings, sharedNow } from './outputSync'
import type { OutputState, SharedClock, Soundtrack } from './outputSync'
import './projection.css'

function HouseIcon({ house }: { house: House }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 140, 115)
    ctx.save()
    ctx.translate(72, 108)
    ctx.fillStyle = HOUSES.find(h => h.id === house)!.color
    ctx.strokeStyle = ctx.fillStyle
    drawAnimal(ctx, house, 0, 0)
    ctx.restore()
  }, [house])
  return <canvas ref={ref} width={140} height={115} aria-hidden="true" />
}

function loadMapping(): { mapping: Mapping; error: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { mapping: DEFAULT_MAPPING, error: '' }
    const mapping: unknown = JSON.parse(saved)
    if (!isMapping(mapping)) throw new Error('Invalid mapping')
    return { mapping, error: '' }
  } catch {
    return { mapping: DEFAULT_MAPPING, error: 'Saved alignment could not be loaded. Align the perches again.' }
  }
}

function ChapterDesk({ scene, auto, age, onScene, onTour, onReplay }: {
  scene: RoomScene; auto: boolean; age: number
  onScene: (scene: RoomScene) => void; onTour: () => void; onReplay: () => void
}) {
  const chapter = ROOM_SCENES.find(item => item.id === scene)!
  return <div className="pr-chapters">
    <div className="pr-chapter-list">{ROOM_SCENES.map(item =>
      <button type="button" key={item.id} aria-pressed={scene === item.id} onClick={() => onScene(item.id)}>
        <kbd>{item.key}</kbd><span><strong>{item.title}</strong><small>{item.note}</small></span>
      </button>)}</div>
    <p className="pr-chapter-status"><span>{auto ? `Director's loop · ${SHOW_DURATION}s` : 'Single chapter loop'}</span><output aria-label="Chapter time">{Math.floor(age)} / {chapter.duration}s</output></p>
    <div className="pr-cue-buttons">
      <button type="button" aria-pressed={auto} onClick={onTour}>{auto ? 'Houses only' : 'Run all scenes'}</button>
      <button type="button" onClick={onReplay}><RotateCcw size={12} /> Replay chapter</button>
    </div>
  </div>
}

export default function ProjectionRoom() {
  const id = new URLSearchParams(window.location.search).get('output')
  if (id !== null) return /^[a-f0-9]{32}$/.test(id) ? <ProjectorOutput id={id} /> :
    <div className="projection-room"><p className="pr-error" role="alert">Invalid projector link. Open a projector window from the projection controls.</p></div>
  return <ProjectionController />
}

function ProjectionController() {
  const [initial] = useState(loadMapping)
  const [mapping, setMapping] = useState(initial.mapping)
  const [error, setError] = useState(initial.error)
  const [atmosphere, setAtmosphere] = useState<Atmosphere>('winter')
  const [house, setHouse] = useState<House | 'all'>('all')
  const [animals, setAnimals] = useState(true)
  const [size, setSize] = useState(1.15)
  const [brightness, setBrightness] = useState(.85)
  const [intensity, setIntensity] = useState(.6)
  const [protectTV, setProtectTV] = useState(true)
  const [calibrate, setCalibrate] = useState(false)
  const [reference, setReference] = useState('')
  const [showRoom, setShowRoom] = useState(true)
  const [projecting, setProjecting] = useState(false)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [blackout, setBlackout] = useState(false)
  const [flyover, setFlyover] = useState<number | null>(null)
  const [dracarys, setDracarys] = useState<number | null>(null)
  const [ravens, setRavens] = useState<number | null>(null)
  const [elements, setElements] = useState(true)
  const [selected, setSelected] = useState(0)
  const [guideSize, setGuideSize] = useState(8)
  const [dockOpen, setDockOpen] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [testing, setTesting] = useState(() => new URLSearchParams(window.location.search).get('test') === 'wolf')
  const [testVariant, setTestVariant] = useState<TestVariant>('original')
  const [testWidth, setTestWidth] = useState(128 * size)
  const [testPerch, setTestPerch] = useState(0)
  const [realistic, setRealistic] = useState(true)
  const { sprites: creatureSprites, wolfImages } = useProjectionAssets(realistic, testing, setError)
  const [outputStatus, setOutputStatus] = useState<'closed' | 'connecting' | 'connected'>('closed')
  const [outputAspect, setOutputAspect] = useState<number | null>(null)
  const [outputGuides, setOutputGuides] = useState(false)
  const [soundtrack, setSoundtrack] = useState<Soundtrack | null>(null)
  const music = useRef<Soundtrack | null>(null)
  const [sequence, setSequence] = useState<RoomSequence>({ scene: 'houses', start: 0, auto: true })
  const [cue, setCue] = useState(() => sequenceCue(2, sequence))
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  // A readable first frame also matters when reduced-motion starts paused.
  const clock = useRef(2)
  const options = useRef<SceneOptions>({ mapping, atmosphere, house, animals, size, brightness, intensity, protectTV, flyover, dracarys, ravens, elements, atmosphereStart: 0 })
  const playback = useRef({ paused, speed, blackout })
  const outputLink = useRef<{ window: Window; channel: BroadcastChannel } | null>(null)
  const remoteClock = useRef<SharedClock | null>(null)
  const outgoing = useRef<OutputState | null>(null)
  const drag = useRef<{ index: number; end?: 'left' | 'right'; start: Point; mapping: Mapping } | null>(null)
  const photo = useRef<HTMLInputElement>(null)
  const photoUrl = useRef('')
  const projectionMode = useRef(false)
  const previousTitle = useRef(document.title)
  const visibilityTest: VisibilityTest | undefined = testing ? {
    image: wolfImages?.[testVariant === 'boosted' ? 'boosted' : 'original'] ?? null,
    variant: testVariant, width: testWidth, perch: testPerch,
  } : undefined

  useEffect(() => {
    document.title = 'Room Projection'
    const title = previousTitle.current
    return () => { document.title = title; if (photoUrl.current) URL.revokeObjectURL(photoUrl.current) }
  }, [])

  useEffect(() => {
    const atmosphereStart = options.current.atmosphere === atmosphere ? options.current.atmosphereStart : clock.current
    options.current = { mapping, atmosphere, house, animals, size, brightness, intensity, protectTV, flyover, dracarys, ravens, elements,
      atmosphereStart, visibilityTest, alignment: calibrate && outputStatus !== 'connected',
      sprites: realistic ? creatureSprites : undefined, sequence }
    playback.current = { paused, speed, blackout }
  })

  const sendOutput = useCallback(() => {
    if (!outgoing.current || !outputLink.current) return
    const time = remoteClock.current ? clockAt(remoteClock.current, sharedNow()) : clock.current
    outputLink.current.channel.postMessage({ kind: 'state', state: { ...outgoing.current, time } })
  }, [])

  const sendMusic = useCallback(() => {
    outputLink.current?.channel.postMessage({ kind: 'music', track: music.current })
  }, [])

  useEffect(() => {
    music.current = soundtrack
    sendMusic()
  }, [soundtrack, sendMusic])

  useEffect(() => {
    outgoing.current = {
      settings: outputSettings(options.current), playback: { paused, speed, blackout }, time: clock.current,
      realistic, test: testing ? { variant: testVariant, width: testWidth, perch: testPerch } : undefined,
      guides: outputGuides, guideSize,
    }
    sendOutput()
  }, [mapping, atmosphere, house, animals, size, brightness, intensity, protectTV, flyover, dracarys, ravens, elements,
    sequence, paused, speed, blackout, realistic, testing, testVariant, testWidth, testPerch, outputGuides, guideSize, sendOutput])

  const disconnectOutput = useCallback(() => {
    const link = outputLink.current
    if (!link) return
    link.channel.postMessage({ kind: 'closed', sender: 'controller' })
    link.channel.close()
    if (!link.window.closed) link.window.close()
    outputLink.current = null
    remoteClock.current = null
    setOutputStatus('closed')
    setOutputAspect(null)
  }, [])

  const openOutput = () => {
    if (!('BroadcastChannel' in window)) { setError('Live control is unavailable in this browser. Use a current browser or Enter projection.'); return }
    if (outputLink.current && !outputLink.current.window.closed) { outputLink.current.window.focus(); sendOutput(); return }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
    const url = new URL(window.location.href)
    url.search = ''
    url.searchParams.set('output', id)
    const popup = window.open(url.href, '_blank', 'popup,width=1280,height=800')
    if (!popup) { setError('The projector window was blocked. Allow pop-ups for this site and try again.'); return }
    outputLink.current?.channel.close()
    const channel = new BroadcastChannel(outputChannelName(id))
    outputLink.current = { window: popup, channel }
    remoteClock.current = null
    setOutputStatus('connecting')
    channel.onmessage = event => {
      const message: unknown = event.data
      if (!isOutputMessage(message)) { setError('Invalid projector response. Close and reopen the projector window.'); return }
      if (message.kind === 'ready') { sendOutput(); sendMusic() }
      if (message.kind === 'clock') {
        remoteClock.current = message.clock
        clock.current = clockAt(message.clock, sharedNow())
        setOutputStatus('connected')
        setOutputAspect(message.aspect)
      }
      if (message.kind === 'closed' && message.sender === 'output') {
        remoteClock.current = null
        setOutputStatus('connecting')
      }
    }
    channel.onmessageerror = () => setError('The projector response could not be read. Close and reopen the projector window.')
    sendOutput()
    sendMusic()
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (outputLink.current?.window.closed) {
        outputLink.current.channel.close()
        outputLink.current = null
        remoteClock.current = null
        setOutputStatus('closed')
        setOutputAspect(null)
      }
    }, 500)
    const leaving = () => outputLink.current?.channel.postMessage({ kind: 'closed', sender: 'controller' })
    window.addEventListener('pagehide', leaving)
    return () => {
      leaving()
      window.removeEventListener('pagehide', leaving)
      window.clearInterval(timer)
      outputLink.current?.channel.close()
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = sequenceCue(clock.current, sequence)
      setCue(previous => previous.scene === current.scene && Math.floor(previous.time) === Math.floor(current.time) ? previous : current)
    }, 250)
    return () => window.clearInterval(timer)
  }, [sequence])

  const selectScene = useCallback((scene: RoomScene) => {
    const now = clock.current
    setSequence(current => ({ scene, start: now, auto: false, previous: sequenceCue(now, current) }))
    setPaused(false)
    setBlackout(false)
    setCalibrate(false)
  }, [])

  const toggleTour = () => {
    if (sequence.auto) selectScene('houses')
    else {
      const now = clock.current
      setSequence(current => ({ scene: 'houses', start: now, auto: true, previous: sequenceCue(now, current) }))
      setPaused(false)
      setBlackout(false)
      setCalibrate(false)
    }
  }

  const triggerCue = useCallback((kind: 'flight' | 'fire' | 'ravens') => {
    const now = clock.current
    setSequence(current => sequenceCue(now, current).scene === 'houses' && !current.auto ? current :
      { scene: 'houses', start: now, auto: false, previous: sequenceCue(now, current) })
    if (kind === 'flight') setFlyover(now)
    else if (kind === 'fire') setDracarys(now)
    else { setRavens(now); setElements(true) }
    setPaused(false)
    setBlackout(false)
    setCalibrate(false)
  }, [])

  useEffect(() => {
    let active = true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(mapping)) }
    catch {
      queueMicrotask(() => { if (active) setError('Alignment cannot be saved in this browser. Keep this tab open to retain it.') })
    }
    return () => { active = false }
  }, [mapping])

  useEffect(() => {
    const element = canvas.current
    const container = stage.current
    const ctx = element?.getContext('2d')
    if (!element || !container || !ctx) {
      setError('Canvas is unavailable. Use a browser with Canvas 2D support.')
      return
    }
    const resize = () => {
      const { width, height } = container.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(width * dpr)
      element.height = Math.round(height * dpr)
      ctx.setTransform(element.width / WIDTH, 0, 0, element.height / HEIGHT, 0, 0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    resize()
    let frame = 0
    let previous: number | null = null
    const draw = (timestamp: number) => {
      const delta = previous === null ? 0 : Math.min((timestamp - previous) / 1000, .05)
      previous = timestamp
      if (remoteClock.current) clock.current = clockAt(remoteClock.current, sharedNow())
      else if (!playback.current.paused && !playback.current.blackout && !options.current.visibilityTest && !options.current.alignment) clock.current += delta * playback.current.speed
      if (playback.current.blackout) ctx.clearRect(0, 0, WIDTH, HEIGHT)
      else renderScene(ctx, clock.current, options.current)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [])

  const leaveProjection = useCallback(() => {
    projectionMode.current = false
    setProjecting(false)
    setDockOpen(false)
    if (document.fullscreenElement === stage.current) {
      void document.exitFullscreen().catch(() => setError('Could not exit fullscreen. Press Escape.'))
    }
  }, [])

  const enterProjection = async () => {
    if (!stage.current) return
    setCalibrate(false)
    setDockOpen(false)
    setBlackout(false)
    projectionMode.current = true
    setProjecting(true)
    try {
      if (stage.current.requestFullscreen) await stage.current.requestFullscreen()
      else {
        setError('Fullscreen is unavailable. Projection is open in this tab; use browser fullscreen.')
        setDockOpen(true)
      }
    } catch {
      setError('Fullscreen was blocked. Projection is open in this tab; use browser fullscreen.')
      setDockOpen(true)
    }
    stage.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const keyboard = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') { leaveProjection(); return }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('input, select, textarea, audio')) return
      if (testing) {
        if (event.key === '1') setTestVariant('original')
        if (event.key === '2') setTestVariant('boosted')
        if (event.key === '3') setTestVariant('control')
        if (event.key.toLowerCase() === 'p') setTestPerch(p => (p + 1) % 3)
        if (['+', '=', '-'].includes(event.key)) {
          event.preventDefault()
          setTestWidth(w => Math.max(50, Math.min(768, w + (event.key === '-' ? -20 : 20))))
        }
      }
      if (event.code === 'Space' && event.target instanceof Element && event.target.closest('button, summary, a')) return
      if (event.code === 'Space') { event.preventDefault(); setPaused(p => !p) }
      if (event.key.toLowerCase() === 'b') setBlackout(b => !b)
      if (!testing) {
        const chapter = ROOM_SCENES.find(item => item.key === event.key)
        if (chapter) selectScene(chapter.id)
        if (event.key.toLowerCase() === 'd') triggerCue('flight')
        if (event.key.toLowerCase() === 'f') triggerCue('fire')
        if (event.key.toLowerCase() === 'r') triggerCue('ravens')
      }
      if (event.key.toLowerCase() === 'c') {
        setCalibrate(c => !c)
        if (projectionMode.current) setDockOpen(true)
      }
      if (event.key.toLowerCase() === 'e' && projectionMode.current) {
        setDockOpen(open => !open)
        stage.current?.focus({ preventScroll: true })
      }
    }
    const fullscreen = () => {
      if (!document.fullscreenElement && projectionMode.current) {
        projectionMode.current = false
        setProjecting(false)
        setDockOpen(false)
      }
    }
    window.addEventListener('keydown', keyboard)
    document.addEventListener('fullscreenchange', fullscreen)
    return () => { window.removeEventListener('keydown', keyboard); document.removeEventListener('fullscreenchange', fullscreen) }
  }, [leaveProjection, testing, selectScene, triggerCue])

  const movePoint = (index: number, end: 'left' | 'right', p: Point) => {
    setMapping(current => movePerchPoint(current, index, end, p))
  }

  const pointerPoint = (event: PointerEvent<SVGElement>): Point => {
    const svg = event.currentTarget instanceof SVGSVGElement ? event.currentTarget : event.currentTarget.ownerSVGElement!
    const rect = svg.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / rect.width * WIDTH, y: (event.clientY - rect.top) / rect.height * HEIGHT }
  }

  const pointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return
    const { index, end, start, mapping: original } = drag.current
    const point = pointerPoint(event)
    if (end) movePoint(index, end, point)
    else setMapping(editPerch(original, index, {
      x: original.perches[index].left.x + point.x - start.x,
      y: original.perches[index].left.y + point.y - start.y,
    }))
  }

  const startDrag = (event: PointerEvent<SVGElement>, index: number, end?: 'left' | 'right') => {
    setSelected(index)
    drag.current = { index, end, start: pointerPoint(event), mapping }
    event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId)
    event.preventDefault()
  }

  const nudge = (event: KeyboardEvent<SVGCircleElement>, index: number, end: 'left' | 'right') => {
    if (!event.key.startsWith('Arrow')) return
    event.preventDefault()
    const p = mapping.perches[index][end]
    const amount = event.shiftKey ? 10 : 1
    movePoint(index, end, { x: p.x + (event.key === 'ArrowRight' ? amount : event.key === 'ArrowLeft' ? -amount : 0),
      y: p.y + (event.key === 'ArrowDown' ? amount : event.key === 'ArrowUp' ? -amount : 0) })
  }

  const uploadPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WebP room photo.')
      return
    }
    if (photoUrl.current) URL.revokeObjectURL(photoUrl.current)
    photoUrl.current = URL.createObjectURL(file)
    setReference(photoUrl.current)
    setShowRoom(true)
    event.target.value = ''
  }

  const scenes: { id: Atmosphere; name: string; note: string }[] = [
    { id: 'winter', name: 'The North', note: 'Drifting snow' },
    { id: 'embers', name: 'Fire & blood', note: 'Rising embers' },
    { id: 'both', name: 'A song of ice & fire', note: 'Two sides of the realm' },
    { id: 'frost', name: 'The long night', note: 'Frost & frozen perches' },
    { id: 'none', name: 'Only the houses', note: 'Creatures without the weather' },
  ]
  const polygon = exclusionPolygon(mapping).map(p => `${p.x},${p.y}`).join(' ')
  const roomVisible = showRoom && !projecting && !blackout

  return (
    <div className="projection-room">
      <header className="pr-header">
        <span className="pr-wordmark">The living realm</span>
        <span className="pr-private">A room beyond the screen</span>
      </header>
      <div className="pr-layout">
        <section className="pr-workspace" aria-label="Projection workspace">
          <div className="pr-heading"><div><p className="pr-kicker">{testing ? 'Before we animate' : 'The projection room'}</p><h1>{testing ? 'Test the wolf on your wall.' : 'The room remembers.'}</h1></div>
            <p>{testing ? 'Judge from your seat, not this preview.' : 'Five chapters. One living realm.'}</p></div>
          <div className="pr-stage-toolbar">
            <span className="pr-live"><i /> {testing ? 'Image test' : `${paused ? 'Paused · ' : ''}${ROOM_SCENES.find(item => item.id === cue.scene)!.title}`}</span>
            <div>
              <button type="button" onClick={() => setShowRoom(v => !v)} aria-pressed={showRoom}>{showRoom ? <Eye size={14} /> : <EyeOff size={14} />} Room guide</button>
              <button type="button" onClick={() => setCalibrate(v => !v)} aria-pressed={calibrate}><Move size={14} /> Align perches</button>
            </div>
          </div>
          <div ref={stage} tabIndex={-1} style={outputAspect ? { aspectRatio: outputAspect } : undefined} data-scene={cue.scene} data-scene-age={Math.floor(cue.time)} className={`pr-stage ${projecting ? 'is-projecting' : ''} ${blackout ? 'is-blackout' : ''}`}>
            {roomVisible && <div className="pr-room-guide">
              {reference ? <img src={reference} alt="Your room alignment reference" onError={() => { setReference(''); setError('This photo could not be opened. Try a JPG, PNG, or WebP.') }} /> :
                <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
                  <defs><radialGradient id="pr-wall"><stop stopColor="#263847" /><stop offset="1" stopColor="#101923" /></radialGradient></defs>
                  <rect width={WIDTH} height={HEIGHT} fill="url(#pr-wall)" />
                  <path d="M0 125H1600M1280 1000V280H1540V1000" fill="none" stroke="#64717b" strokeOpacity=".2" strokeWidth="8" />
                  {mapping.perches.slice(1).map((p, i) => <g key={p.id}>
                    <polygon points={framePolygon(p, i + 1).map(point => `${point.x},${point.y}`).join(' ')} fill="#17212b" stroke="#596474" strokeWidth="5" />
                    <path transform={`translate(${p.left.x} ${p.left.y})`} d={i ? 'M75 132L90 67 57 43 90 51 115 30 110 67 122 132Z' : 'M25 35Q40 10 45 35T70 35T95 35'} fill="#43505c" />
                  </g>)}
                  <polygon points={polygon} fill="#080d14" stroke="#45566d" strokeWidth="4" />
                  <text x="740" y="730" textAnchor="middle" fill="#607087" fontFamily="Georgia" fontSize="18" letterSpacing="8">THE SCREEN STAYS YOURS</text>
                  <path d="M265 930H1180V1000H265Z" fill="#182330" stroke="#354250" strokeWidth="3" />
                  {[290, 1195].map(x => <g key={x} stroke="#314c48" strokeWidth="9" fill="none">
                    <path d={`M${x} 950V590m0 80q-95 -100 -115 -65m115 110q110 -140 130 -95m-130 160q-110 -115 -135 -65m135 110q115 -110 130 -65`} />
                  </g>)}
                </svg>}
            </div>}
            <canvas ref={canvas} className="pr-scene" aria-label={testing ? `Static wolf visibility test: ${testVariant}, ${Math.round(testWidth / WIDTH * 100)} percent of output width` : 'Animated house creatures, growing weirwood, breaking ice, a giant flying dragon and Winter is coming in heavy snow'} />
            {calibrate && !blackout && <svg className="pr-calibration" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none"
              onPointerMove={pointerMove} onPointerUp={event => { drag.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
              onPointerCancel={() => { drag.current = null }}>
              {protectTV && <polygon points={polygon} fill="#e58e7018" stroke="#e58e70" strokeDasharray="8 8" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
              {mapping.perches.map((p, index) => <g key={p.id}>
                {index > 0 && <polygon points={framePolygon(p, index).map(point => `${point.x},${point.y}`).join(' ')}
                  fill="none" stroke="#9ccee5" strokeWidth="2" strokeDasharray="7 7" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
                <line className="pr-drag-line" x1={p.left.x} y1={p.left.y} x2={p.right.x} y2={p.right.y} stroke={selected === index ? '#ffffff' : '#9ccee5'}
                  strokeWidth={guideSize} vectorEffect="non-scaling-stroke" onPointerDown={event => startDrag(event, index)} />
                <text x={p.left.x} y={p.left.y + 28} fill="#d8eff7" fontSize="18" fontFamily="monospace">{p.name}</text>
                {(['left', 'right'] as const).map(end => <circle key={end} cx={p[end].x} cy={p[end].y} r={22}
                  fill="#101c29" stroke="#f4c572" strokeWidth="4" vectorEffect="non-scaling-stroke" tabIndex={0} role="slider"
                  aria-label={`${p.name} ${end} endpoint. Arrow keys move; Shift moves faster.`}
                  aria-valuemin={0} aria-valuemax={WIDTH} aria-valuenow={Math.round(p[end].x)}
                  aria-valuetext={`x ${Math.round(p[end].x)}, y ${Math.round(p[end].y)}`}
                  onKeyDown={event => nudge(event, index, end)}
                  onPointerDown={event => startDrag(event, index, end)} />)}
              </g>)}
            </svg>}
            {!projecting && !blackout && <div className="pr-preview-label">{calibrate ? 'Drag whole lines to move; gold handles resize and tilt' : 'Room guide is never included in projection'}</div>}
            {projecting && <button className="pr-exit" onClick={leaveProjection} aria-label="Exit projection"><X size={18} /> Exit</button>}
            {projecting && !dockOpen && <button type="button" className="pr-dock-tab" onClick={() => setDockOpen(true)}>Controls <kbd>E</kbd></button>}
            {projecting && dockOpen && <aside className="pr-output-dock" aria-label="Projection controls">
              <div className="pr-dock-heading"><span>The cue desk</span><button type="button" onClick={() => { setDockOpen(false); stage.current?.focus() }} aria-label="Hide projection controls"><X size={17} /></button></div>
              <div className="pr-cue-buttons">
                <button type="button" aria-pressed={calibrate} onClick={() => setCalibrate(v => !v)}>{calibrate ? 'Hide guides' : 'Align'}</button>
                <button type="button" onClick={() => setPaused(v => !v)}>{paused ? 'Play' : 'Pause'}</button>
                <button type="button" onClick={() => setBlackout(v => !v)}>{blackout ? 'Restore' : 'Blackout'}</button>
                {!testing && <>
                  <button type="button" onClick={() => triggerCue('flight')}>Dragon · D</button>
                  <button type="button" onClick={() => triggerCue('fire')}>Dracarys · F</button>
                  <button type="button" onClick={() => triggerCue('ravens')}>Ravens · R</button>
                </>}
              </div>
              {!testing && <ChapterDesk scene={cue.scene} auto={sequence.auto} age={cue.time} onScene={selectScene}
                onTour={toggleTour} onReplay={() => selectScene(sequenceCue(clock.current, sequence).scene)} />}
              <label className="pr-bottom-control">Light level
                <input aria-label="Output light level" type="range" min=".1" max="1" step=".05" value={brightness} onChange={e => setBrightness(+e.target.value)} />
              </label>
              {!testing && <>
                <label className="pr-bottom-control">House spotlight<select aria-label="Output house" value={house}
                  onChange={e => { const value = e.target.value; if (value === 'all' || HOUSES.some(h => h.id === value)) setHouse(value as House | 'all') }}>
                  <option value="all">All houses</option>{HOUSES.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select></label>
                <label className="pr-bottom-control">Creature size<input aria-label="Output creature size" type="range" min=".4" max="1.5" step=".05" value={size} onChange={e => setSize(+e.target.value)} /></label>
                <label className="pr-check"><input type="checkbox" checked={elements} onChange={e => setElements(e.target.checked)} /> Snowbanks, grove, swords & ravens</label>
              </>}
              <label className="pr-check"><input type="checkbox" checked={protectTV} onChange={e => setProtectTV(e.target.checked)} /> Keep the TV dark</label>
              {calibrate && <MappingEditor mapping={mapping} onChange={setMapping} selected={selected} onSelect={setSelected} guideSize={guideSize} onGuideSize={setGuideSize} />}
              {error && <p className="pr-error" role="alert">{error}</p>}
              <p className="pr-editor-note">Controls are projected while visible. E hides this desk; C toggles guides; Escape exits.</p>
            </aside>}
          </div>
          <div className="pr-transport">
            {!testing && <button type="button" className="pr-play" onClick={() => setPaused(v => !v)} aria-label={paused ? 'Play scene' : 'Pause scene'}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>}
            <button type="button" onClick={() => setBlackout(v => !v)} aria-pressed={blackout}>{blackout ? 'Restore scene' : 'Blackout'}</button>
            <span className="pr-transport-note">{testing ? 'A still image. No animation or atmosphere.' : sequence.auto ? 'The five-chapter director’s loop.' : 'Your cue. Your timing.'}</span>
            <button type="button" className="pr-open-output" onClick={openOutput}><MonitorUp size={16} /> {outputStatus === 'closed' ? 'Open projector window' : 'Show projector window'}</button>
            <button type="button" className="pr-project" onClick={() => void enterProjection()}><Expand size={16} /> Enter projection</button>
          </div>
          <div className="pr-output-link" aria-label="Separate projector controls">
            <p role="status">{outputStatus === 'connected' ? 'Projector connected. Layout edits update the live output; controls stay here.' :
              outputStatus === 'connecting' ? 'Connecting to the projector window...' : 'For live editing while casting, open a separate projector window and cast that tab only.'}</p>
            {outputStatus !== 'closed' && <>
              <label className="pr-check"><input type="checkbox" checked={outputGuides} onChange={e => setOutputGuides(e.target.checked)} /> Show alignment guides on projector</label>
              <button type="button" onClick={disconnectOutput}>Close projector window</button>
            </>}
          </div>
          {testing ? <div className="pr-test-instructions">
            <p><strong>Start at scene size, with the room dark.</strong> Project onto the real wall, then sit where your guests will sit. Look for readable ears, legs, and body shape, not individual hairs.</p>
            <p>Repeat with your TV and usual party lights on. Compare <strong>1: original</strong>, <strong>2: contrast boost</strong>, and <strong>3: white vector control</strong> at the same size and light level.</p>
            <p>If only the white control reads clearly, use a simpler, brighter asset. If the wolf only works enlarged, increase its final size. A visible grey cloud around the original means the background needs cleanup. This preview cannot measure projector brightness or simulate your wall.</p>
          </div> : <div className="pr-bottom-notes">
            <div><span className="pr-note-symbol"><Move size={19} /></span><p><strong>Your room is the stage.</strong> Align the gold endpoints with the top corners of your TV and two frames. Alignment saves on this browser.</p></div>
            <div><span className="pr-note-symbol"><Snowflake size={19} /></span><p><strong>Keep the magic outside the story.</strong> Extend your desktop to the projector, move this window there, then enter projection.</p></div>
          </div>}
          <p className="pr-shortcuts">{testing ? <><kbd>1 / 2 / 3</kbd> compare <kbd>+ / -</kbd> size <kbd>P</kbd> perch</> : <><kbd>1–5</kbd> chapters <kbd>Space</kbd> pause <kbd>D</kbd> dragon <kbd>F</kbd> Dracarys <kbd>R</kbd> ravens</>} <kbd>B</kbd> blackout <kbd>C</kbd> align <kbd>E</kbd> controls <kbd>Esc</kbd> exit</p>
        </section>
        <aside className="pr-controls" aria-label="Scene controls">
          <section hidden={testing}>
            <p className="pr-kicker">The five chapters</p>
            <ChapterDesk scene={cue.scene} auto={sequence.auto} age={cue.time} onScene={selectScene}
              onTour={toggleTour} onReplay={() => selectScene(sequenceCue(clock.current, sequence).scene)} />
            <p className="pr-test-note">Let the room transform, or hold the houses or winter message during the episode. Each chapter plays separately.</p>
          </section>
          <ProjectionMusic track={soundtrack} onChange={setSoundtrack} connected={outputStatus === 'connected'} />
          <section className="pr-test-controls">
            <p className="pr-kicker">Projector visibility test</p>
            <button type="button" className="pr-test-toggle" aria-pressed={testing} onClick={() => setTesting(v => !v)}><ScanEye size={17} /> {testing ? 'Return to animated scene' : 'Test the generated wolf'}</button>
            {testing && <>
              {!wolfImages && <p role="status">Loading the wolf reference...</p>}
              <div className="pr-test-variants">
                {([
                  ['original', '1', 'Original image', 'The generated artwork, including its halo'],
                  ['boosted', '2', 'Contrast boost', 'Brighter highlights, darker background'],
                  ['control', '3', 'White vector control', 'A simpler, brighter visibility reference'],
                ] as const).map(([id, key, title, note]) => <button key={id} type="button" disabled={!wolfImages && id !== 'control'} aria-pressed={testVariant === id} onClick={() => setTestVariant(id)}><kbd>{key}</kbd><span><strong>{title}</strong><small>{note}</small></span></button>)}
              </div>
              <div className="pr-test-sizes">{[1, 2, 4].map(factor => <button key={factor} type="button" aria-pressed={Math.abs(testWidth - 128 * size * factor) < 1} onClick={() => setTestWidth(128 * size * factor)}>{factor === 1 ? 'Scene size' : `${factor}x`}</button>)}</div>
              <label className="pr-bottom-control">Wolf width: {Math.round(testWidth / WIDTH * 100)}% of output<input aria-label="Test wolf width" type="range" min="50" max="768" step=".1" value={testWidth} onChange={e => setTestWidth(+e.target.value)} /></label>
              <label className="pr-bottom-control">Test location<select aria-label="Test location" value={testPerch} onChange={e => setTestPerch(+e.target.value)}>{mapping.perches.map((p, index) => <option key={p.id} value={index}>{p.name}</option>)}</select></label>
              <p className="pr-test-note">Original and boosted use the same generated image. Boosting changes tones; it does not remove the background. Nothing moves during this test.</p>
            </>}
          </section>
          <section hidden={testing}><p className="pr-kicker">House-scene atmosphere</p>
            <div className="pr-scenes">{scenes.map(scene => <button type="button" key={scene.id} className={atmosphere === scene.id ? 'is-selected' : ''} aria-pressed={atmosphere === scene.id}
              onClick={() => setAtmosphere(scene.id)}><span className={`pr-scene-swatch swatch-${scene.id}`} /><span><strong>{scene.name}</strong><small>{scene.note}</small></span><i /></button>)}</div>
          </section>
          <section hidden={testing}><div className="pr-section-row"><p className="pr-kicker">The great houses</p><label className="pr-switch"><input type="checkbox" checked={animals} onChange={e => setAnimals(e.target.checked)} /><span>Animals on</span></label></div>
            <label className="pr-check"><input type="checkbox" checked={realistic} onChange={e => setRealistic(e.target.checked)} /> Realistic animated creatures</label>
            {realistic && <p className="pr-test-note" role="status">{Object.keys(creatureSprites).length < 6 ? 'Loading acting clips; articulated silhouettes appear until ready.' : 'Wolf patrol & howl. Lion prowl, crouch & roar. Stag antler turn & bow. Dragon wingbeats, never footsteps.'}</p>}
            <div className="pr-houses">{HOUSES.map(h => <button type="button" key={h.id} style={{ '--animal-color': h.color } as CSSProperties}
              className={house === h.id ? 'is-selected' : ''} aria-pressed={house === h.id} onClick={() => setHouse(h.id)}>
              <HouseIcon house={h.id} /><strong>{h.name}</strong><small>{h.animal}</small></button>)}</div>
            <label className="pr-check"><input type="checkbox" checked={house === 'all'} onChange={e => setHouse(e.target.checked ? 'all' : 'wolf')} /> Show all houses together</label>
            <label className="pr-check"><input type="checkbox" checked={elements} onChange={e => setElements(e.target.checked)} /> Snowbanks, grove, swords & ravens</label>
          </section>
          <section className="pr-dials">
            <label><span>Light level <output>{Math.round(brightness * 100)}%</output></span><input aria-label="Light level" type="range" min=".1" max="1" step=".05" value={brightness} onChange={e => setBrightness(+e.target.value)} /></label>
            <label hidden={testing}><span>Atmosphere density <output>{Math.round(intensity * 100)}%</output></span><input aria-label="Atmosphere density" type="range" min="0" max="1" step=".05" value={intensity} onChange={e => setIntensity(+e.target.value)} /></label>
            <label hidden={testing}><span>Animal size <output>{Math.round(size * 100)}%</output></span><input aria-label="Animal size" type="range" min=".4" max="1.5" step=".05" value={size} onChange={e => setSize(+e.target.value)} /></label>
            <label hidden={testing}><span>Scene speed <output>{speed.toFixed(2)}x</output></span><input aria-label="Scene speed" type="range" min=".25" max="1.5" step=".05" value={speed} onChange={e => setSpeed(+e.target.value)} /></label>
            <label className="pr-check"><input type="checkbox" checked={protectTV} onChange={e => setProtectTV(e.target.checked)} /> Keep the TV dark</label>
          </section>
          <section hidden={testing}><button type="button" className="pr-dragon" onClick={() => triggerCue('flight')}><Flame size={18} /><span>Summon a dragon<small>A twelve-second flight across the wall</small></span><span aria-hidden="true">↗</span></button>
            <div className="pr-cue-buttons">
              <button type="button" onClick={() => triggerCue('fire')}><Flame size={14} /> Dracarys</button>
              <button type="button" onClick={() => triggerCue('ravens')}>Send ravens</button>
            </div>
          </section>
          <details className="pr-setup" open={calibrate || undefined}><summary>Room alignment & setup</summary>
            <p>Photo proportions are a starting point, not automatic mapping. Final alignment must be done through your stationary projector. Preview and fullscreen use the same normalized coordinates.</p>
            <button type="button" onClick={() => setCalibrate(v => !v)}><Move size={14} /> {calibrate ? 'Finish alignment' : 'Align perches'}</button>
            <input ref={photo} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} />
            <button type="button" onClick={() => photo.current?.click()}><Upload size={14} /> Load room photo</button>
            {reference && <button type="button" onClick={() => { URL.revokeObjectURL(photoUrl.current); photoUrl.current = ''; setReference('') }}>Remove photo</button>}
            {!projecting && <MappingEditor mapping={mapping} onChange={setMapping} selected={selected} onSelect={setSelected} guideSize={guideSize} onGuideSize={setGuideSize} />}
            <button type="button" onClick={() => setMapping(DEFAULT_MAPPING)}><RotateCcw size={14} /> Wider starter layout</button>
            <p>Photos stay in this tab; music is shared locally with the projector window. The mask reduces spill; projected black still leaks light. Sound is opt-in through the projector player. No flashing effects.</p>
          </details>
          {error && <div className="pr-error" role="alert">{error}<button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
        </aside>
      </div>
      <footer className="pr-footer"><span>Made for one night in the realm.</span><span>Original animal artwork / live projection</span></footer>
    </div>
  )
}
