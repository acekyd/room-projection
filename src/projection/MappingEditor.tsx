import { useId, useState } from 'react'
import { editPerch, frameHeight, HEIGHT, WIDTH } from './model'
import type { Mapping } from './model'

function NumberControl({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<{ value: number; text: string } | null>(null)
  const hint = useId()
  const text = draft?.value === value ? draft.text : String(Math.round(value))
  const number = Number(text)
  const valid = text.trim() !== '' && Number.isFinite(number) && number >= min && number <= max
  return <label className="pr-number"><span>{label}</span>
    <input type="number" min={min} max={max} step="1" value={text} aria-label={label} aria-invalid={!valid} aria-describedby={!valid ? hint : undefined}
      onChange={event => {
        const next = event.target.value
        setDraft({ value, text: next })
        const parsed = Number(next)
        if (next.trim() && Number.isFinite(parsed) && parsed >= min && parsed <= max) onChange(parsed)
      }} />
    {!valid && <small id={hint} role="status">Enter {Math.ceil(min)} to {Math.floor(max)}.</small>}
  </label>
}

export default function MappingEditor({ mapping, onChange, selected, onSelect, guideSize, onGuideSize }: {
  mapping: Mapping
  onChange: (mapping: Mapping) => void
  selected: number
  onSelect: (index: number) => void
  guideSize: number
  onGuideSize: (value: number) => void
}) {
  const perch = mapping.perches[selected]
  const width = perch.right.x - perch.left.x
  const gap = mapping.perches[2].left.x - mapping.perches[1].right.x
  const rightWidth = mapping.perches[2].right.x - mapping.perches[2].left.x
  const gapLimit = WIDTH - rightWidth - mapping.perches[1].right.x
  return <div className="pr-mapping-editor">
    <p className="pr-editor-note">Drag a whole line to move it; drag a gold handle to resize or tilt it. Values use a {WIDTH} x {HEIGHT} output grid, not room centimetres.</p>
    <label className="pr-bottom-control">Surface
      <select aria-label="Alignment surface" value={selected} onChange={event => onSelect(+event.target.value)}>
        {mapping.perches.map((p, i) => <option key={p.id} value={i}>{i === 1 ? 'Left frame' : i === 2 ? 'Right frame' : p.name}</option>)}
      </select>
    </label>
    <div className="pr-number-grid" key={perch.id}>
      <NumberControl label="Left position" value={perch.left.x} min={0} max={WIDTH - width}
        onChange={x => onChange(editPerch(mapping, selected, { x }))} />
      <NumberControl label="Top position" value={perch.left.y} min={0} max={selected === 0 ? HEIGHT - 1 : HEIGHT}
        onChange={y => onChange(editPerch(mapping, selected, { y }))} />
      <NumberControl label="Line length" value={width} min={60} max={WIDTH}
        onChange={width => onChange(editPerch(mapping, selected, { width }))} />
      <NumberControl label="Right-end tilt" value={perch.right.y - perch.left.y} min={-HEIGHT + 1} max={HEIGHT - 1}
        onChange={slope => onChange(editPerch(mapping, selected, { slope }))} />
      {selected > 0 && <NumberControl label="Frame height" value={frameHeight(perch, selected)} min={20} max={HEIGHT}
        onChange={height => onChange(editPerch(mapping, selected, { height }))} />}
    </div>
    <div className="pr-nudges" aria-label="Move selected surface">
      {([['Left', -10, 0], ['Up', 0, -10], ['Down', 0, 10], ['Right', 10, 0]] as const).map(([label, x, y]) =>
        <button key={label} type="button" onClick={() => onChange(editPerch(mapping, selected, { x: perch.left.x + x, y: perch.left.y + y }))}>{label}</button>)}
    </div>
    {gapLimit >= 0 ? <NumberControl label="Gap between frames" value={gap} min={0} max={gapLimit}
      onChange={value => onChange(editPerch(mapping, 2, { x: mapping.perches[1].right.x + value }))} /> :
      <p className="pr-editor-note">Move the left frame left or shorten a line to make room for a gap.</p>}
    <label className="pr-bottom-control">Guide thickness: {guideSize}px
      <input aria-label="Guide thickness" type="range" min="4" max="18" step="1" value={guideSize} onChange={e => onGuideSize(+e.target.value)} />
    </label>
    <NumberControl label="TV mask bottom" value={mapping.tvBottom}
      min={Math.floor(Math.max(mapping.perches[0].left.y, mapping.perches[0].right.y)) + 1} max={HEIGHT}
      onChange={tvBottom => onChange({ ...mapping, tvBottom })} />
    <p className="pr-editor-note">Edits save automatically. In projection: C aligns; E shows or hides controls. Hide guides before the show.</p>
  </div>
}
