import { useEffect, useRef, useState } from 'react'
import { Upload, X } from 'lucide-react'
import type { Soundtrack } from './outputSync'

export default function ProjectionMusic({ track, onChange, connected }: {
  track: Soundtrack | null; onChange: (track: Soundtrack | null) => void; connected: boolean
}) {
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)

  return <section className="pr-music" aria-label="Local soundtrack">
    <p className="pr-kicker">Soundtrack</p>
    <p className="pr-test-note">Load your licensed copy of the theme. It plays in the projector window; nothing is uploaded to a server.</p>
    <input ref={picker} hidden type="file" aria-label="Choose soundtrack file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.opus,.aiff"
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        if (file.size === 0) {
          setError('This audio file is empty. Choose a file containing music.')
          return
        }
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|oga|flac|aac|opus|aiff)$/i.test(file.name)) {
          setError('Choose an audio file, such as MP3, M4A, WAV, or OGG.')
          return
        }
        setError('')
        onChange({ name: file.name, id: crypto.randomUUID(), file })
      }} />
    <button type="button" onClick={() => picker.current?.click()}><Upload size={14} /> {track ? 'Replace music' : 'Load theme music'}</button>
    {track && <>
      <p className="pr-music-name">{track.name}</p>
      <button type="button" onClick={() => { onChange(null); setError('') }}><X size={14} /> Remove music</button>
    </>}
    {error && <p className="pr-error" role="alert">{error}</p>}
    <p className="pr-editor-note">{connected ? 'Press play in the projector window, then hide setup. Cast that tab with audio enabled.' :
      'Open the projector window to play your music.'} Music loops independently of scene pause, speed, and blackout. This control page stays silent.</p>
  </section>
}

export function ProjectorMusic({ track, onShowSetup }: { track: Soundtrack; onShowSetup: () => void }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = audio.current
    if (!element) return
    const url = URL.createObjectURL(track.file)
    element.src = url
    return () => {
      element.pause()
      element.removeAttribute('src')
      element.load()
      URL.revokeObjectURL(url)
    }
  }, [track.file])
  return <section className="pr-music" aria-label="Projector soundtrack">
    <p className="pr-kicker">Soundtrack</p>
    <p className="pr-music-name">{track.name}</p>
    <audio ref={audio} controls loop preload="metadata" aria-label="Soundtrack player"
      onError={() => {
        setError('This audio file could not be played. Try an MP3, M4A, WAV, or OGG supported by your browser.')
        onShowSetup()
      }} />
    {error && <p className="pr-error" role="alert">{error}</p>}
    <p className="pr-editor-note">Press play, then hide setup. Music keeps playing when the controls are hidden. Enable tab audio when casting.</p>
  </section>
}
