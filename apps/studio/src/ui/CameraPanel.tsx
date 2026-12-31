// Where the camera is, in numbers, and a switch that lifts its limits: for finding out what the limits should be.
import type { CameraReport, Follow } from '@fukuro/render'
import { useEffect, useState } from 'react'
import { FOLLOWS } from '../settings.ts'
import type { Studio } from '../studio.ts'
import { Pick } from './parts.tsx'

const one = (n: number) => n.toFixed(1)
const rows = ({ at, eye, rotation, tilt, zoom }: CameraReport): [string, string, string][] => [
  ['Position', at.map(one).join(', '), 'The square it looks at, from the corner of the scene'],
  ['Rotation', `${one(rotation)}°`, 'Around the scene, 0 to 360'],
  ['Tilt', `${one(tilt)}°`, '90 would be straight from above'],
  ['Zoom', one(zoom), 'Distance to the position, in squares: smaller is closer'],
  ['Camera at', eye.map(one).join(', '), 'Where the camera itself is, with its height last'],
]

export function CameraPanel({ studio }: { studio: Studio }) {
  const [report, setReport] = useState<CameraReport | null>(null)
  useEffect(() => {
    const read = () => setReport(studio.stage?.camera.report() ?? null)
    read()
    const timer = setInterval(read, 100)
    return () => clearInterval(timer)
  }, [studio])
  if (!report) return null
  const { settings, freeCamera } = studio
  const text = `Camera: ${rows(report).map(([name, value]) => `${name.toLowerCase()} ${value}`).join(' | ')}`
  const copy = () => void (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => studio.say('Copied.'), () => studio.say(text))
  return (
    <section aria-label="Camera" className={`panel absolute left-2 z-10 grid w-56 gap-2 p-3 text-sm ${studio.mode === 'edit' ? 'top-16 lg:left-[17rem]' : 'top-36'}`}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {rows(report).map(([name, value, about]) => (
          <div key={name} className="contents" title={about}>
            <dt className="text-dim">{name}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <button className="btn" aria-pressed={freeCamera} onClick={() => studio.setFreeCamera(!freeCamera)} title="Lifts the limits of tilt and zoom">No limits</button>
        <button className="btn" onClick={copy} title="Copies the numbers as text">Copy</button>
      </div>
      <Pick label="In a fight the camera follows" value={settings.follow} options={FOLLOWS.map(([value, label]) => ({ value, label }))} onPick={(follow) => studio.set({ follow: follow as Follow })} />
    </section>
  )
}
