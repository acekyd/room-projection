import { useCallback, useEffect, useRef, useState } from 'react'
import { Expand } from 'lucide-react'
import { framePolygon, HEIGHT, WIDTH } from './model'
import { renderScene } from './render'
import { sequenceCue } from './sequences'
import { clockAt, isOutputMessage, outputChannelName, sharedNow } from './outputSync'
import type { OutputState, SharedClock, Soundtrack } from './outputSync'
import { useProjectionAssets } from './useProjectionAssets'
import { ProjectorMusic } from './ProjectionMusic'

export default function ProjectorOutput({ id }: { id: string }) {
  const [state, setState] = useState<OutputState | null>(null)
  const [setup, setSetup] = useState(true)
  const [error, setError] = useState(() => 'BroadcastChannel' in window ? '' :
    'Live control is unavailable in this browser. Use a current Chrome, Edge, Firefox, or Safari.')
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef<OutputState | null>(null)
  const anchor = useRef<SharedClock | null>(null)
  const connected = useRef(false)
  const [soundtrack, setSoundtrack] = useState<Soundtrack | null>(null)
  const music = useRef<Soundtrack | null>(null)
  const reportError = useCallback((message: string) => { setError(message); setSetup(true) }, [])
  const assets = useProjectionAssets(state?.realistic ?? false, !!state?.test, reportError)
  const images = useRef(assets)
  useEffect(() => { images.current = assets })

  useEffect(() => {
    const title = document.title
    document.title = 'Projector Output | Room Projection'
    if (!('BroadcastChannel' in window)) {
      return () => { document.title = title }
    }
    const link = new BroadcastChannel(outputChannelName(id))
    const sendClock = () => {
      if (!anchor.current || !connected.current) return
      const now = sharedNow()
      link.postMessage({ kind: 'clock', clock: { ...anchor.current, time: clockAt(anchor.current, now), sentAt: now }, aspect: window.innerWidth / window.innerHeight })
    }
    link.onmessage = event => {
      const message: unknown = event.data
      if (!isOutputMessage(message)) { reportError('Invalid projector update. Close this window and open it again from the controls.'); return }
      if (message.kind === 'closed' && message.sender === 'controller') {
        connected.current = false
        music.current = null
        setSoundtrack(null)
        reportError('The control window disconnected. Open a new projector window from the controls.')
      }
      if (message.kind === 'music') {
        if (music.current?.id !== message.track?.id) {
          music.current = message.track
          setSoundtrack(message.track)
          if (message.track) setSetup(true)
        }
        return
      }
      if (message.kind !== 'state') return
      const next = message.state
      const now = sharedNow()
      anchor.current = {
        ...next.playback, testing: !!next.test, sentAt: now,
        time: anchor.current ? clockAt(anchor.current, now) : next.time,
      }
      current.current = next
      connected.current = true
      setState(next)
      sendClock()
    }
    link.onmessageerror = () => reportError('The projector update could not be read. Close and reopen this window.')
    const announce = () => {
      if (!connected.current) link.postMessage({ kind: 'ready' })
      else sendClock()
    }
    announce()
    const timer = window.setInterval(announce, 250)
    const leaving = () => link.postMessage({ kind: 'closed', sender: 'output' })
    window.addEventListener('pagehide', leaving)
    return () => {
      leaving()
      window.removeEventListener('pagehide', leaving)
      window.clearInterval(timer)
      link.close()
      document.title = title
    }
  }, [id, reportError])

  useEffect(() => {
    const element = canvas.current, container = stage.current
    const ctx = element?.getContext('2d')
    if (!element || !container || !ctx) { reportError('Canvas 2D is unavailable. Open the projector in another browser.'); return }
    const resize = () => {
      const rect = container.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(rect.width * dpr)
      element.height = Math.round(rect.height * dpr)
      ctx.setTransform(element.width / WIDTH, 0, 0, element.height / HEIGHT, 0, 0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    resize()
    let frame = 0
    const draw = () => {
      const output = current.current, clock = anchor.current
      if (!output || !clock || !connected.current || output.playback.blackout) ctx.clearRect(0, 0, WIDTH, HEIGHT)
      else {
        const time = clockAt(clock, sharedNow())
        const test = output.test
        renderScene(ctx, time, {
          ...output.settings, alignment: false,
          sprites: output.realistic ? images.current.sprites : undefined,
          visibilityTest: test ? { ...test, image: images.current.wolfImages?.[test.variant === 'boosted' ? 'boosted' : 'original'] ?? null } : undefined,
        })
        const cue = output.settings.sequence ? sequenceCue(time, output.settings.sequence) : { scene: 'houses', time }
        container.dataset.scene = cue.scene
        container.dataset.sceneAge = String(Math.floor(cue.time))
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); observer.disconnect() }
  }, [reportError])

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'e' || event.key === 'Escape') setSetup(true)
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])

  const fullscreen = async () => {
    if (!stage.current?.requestFullscreen) { reportError('Fullscreen is unavailable. Use browser fullscreen, then hide setup.'); return }
    try {
      await stage.current.requestFullscreen()
      setSetup(false)
    } catch { reportError('Fullscreen was blocked. Use browser fullscreen, then hide setup.') }
  }
  return <div className="projection-room">
    <div ref={stage} className="pr-projector-stage" aria-label="Live projector output">
      <canvas ref={canvas} className="pr-scene" aria-label="Clean projection controlled from the other window" />
      {state?.guides && !state.playback.blackout && <svg className="pr-output-guides" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-label="Projected alignment guides">
        {state.settings.mapping.perches.map((perch, index) => <g key={perch.id}>
          {index > 0 && <polygon points={framePolygon(perch, index).map(point => `${point.x},${point.y}`).join(' ')}
            fill="none" stroke="#9ccee5" strokeWidth="2" strokeDasharray="7 7" vectorEffect="non-scaling-stroke" />}
          <line x1={perch.left.x} y1={perch.left.y} x2={perch.right.x} y2={perch.right.y} stroke="#f4c572" strokeWidth={state.guideSize} vectorEffect="non-scaling-stroke" />
          <text x={perch.left.x} y={perch.left.y + 28} fill="#d8eff7" fontSize="18" fontFamily="monospace">{perch.name}</text>
        </g>)}
      </svg>}
      <aside className="pr-projector-setup" hidden={!setup}>
        <p className="pr-kicker">Projector output</p>
        <h1>{state ? 'The controls stay on your laptop.' : 'Waiting for the control window...'}</h1>
        <p>Move this window to your projector, or cast this tab only. Keep the original window on your laptop to edit the layout live.</p>
        <div className="pr-cue-buttons">
          <button type="button" onClick={() => void fullscreen()}><Expand size={15} /> Fullscreen output</button>
          <button type="button" onClick={() => setSetup(false)} disabled={!state}>Hide setup</button>
        </div>
        {soundtrack && <ProjectorMusic key={soundtrack.id} track={soundtrack} onShowSetup={() => setSetup(true)} />}
        <p className="pr-editor-note">E shows setup again. Do not mirror or cast the whole desktop if you want to hide your controls.</p>
        {error && <p role="alert" className="pr-error">{error}</p>}
      </aside>
      {!setup && <button className="pr-projector-reveal" type="button" onClick={() => setSetup(true)}>Setup · E</button>}
    </div>
  </div>
}
