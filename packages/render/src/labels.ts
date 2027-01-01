// Names, health bars and floating words, as HTML above the canvas: sharp at every size.
import { Vector3, type PerspectiveCamera } from 'three/webgpu'
import type { Actor } from './actors.ts'
import type { Bad, Mark, Overlays } from './view.ts'

const [GOOD, BAD] = ['#4fe06a', '#ff4a3a']
const STYLE = `
.fk-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none;font:600 12px/1.2 system-ui,sans-serif;user-select:none}
.fk-label{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:2px;will-change:transform}
.fk-label>*{zoom:var(--ui-scale,1)}
.fk-name{color:#f3efe4;text-shadow:0 1px 2px #000,0 0 6px #000;white-space:nowrap;opacity:0;transition:opacity .15s}
.fk-label.is-named .fk-name{opacity:1}
.fk-bar{width:44px;height:5px;border-radius:3px;background:#0b0d12cc;box-shadow:0 0 0 1px #000a;overflow:hidden}
.fk-bar>i{display:block;height:100%;border-radius:3px;transition:width .3s,background .3s}
.fk-bar.is-against{border-radius:0;height:7px;clip-path:polygon(4px 0,calc(100% - 4px) 0,100% 50%,calc(100% - 4px) 100%,4px 100%,0 50%)}.fk-bar.is-against>i{border-radius:0}
.fk-bar.is-low>i{animation:fk-low 1s ease-in-out infinite alternate}@keyframes fk-low{to{filter:brightness(1.7)}}@media(prefers-reduced-motion:reduce){.fk-bar.is-low>i{animation:none}}
.fk-signs{font-size:19px;font-weight:800;line-height:.8;color:#ffd75e;letter-spacing:1px;text-shadow:0 1px 2px #000,0 0 5px #000;min-height:0}
.fk-states{padding:1px 7px 2px;border-radius:4px;font-size:13px;font-weight:800;white-space:nowrap;color:#fff;background:#a32314;box-shadow:0 0 0 1px #000a,0 0 8px #ff3b20;animation:fk-alarm .5s ease-in-out 8 alternate,fk-serious 1.2s ease-in-out 4s infinite alternate}
.fk-states:empty{display:none}.fk-states.is-against{color:#ffe08a;background:#14100ccc;box-shadow:0 0 0 1px #000a;animation:none}
@keyframes fk-alarm{to{background:#ff4a2e;box-shadow:0 0 0 2px #fff,0 0 16px 3px #ff3b20}}@keyframes fk-serious{to{background:#d43a22;box-shadow:0 0 0 1px #ffb3a4,0 0 14px 2px #ff3b20}}
.fk-dying{display:grid;justify-items:center;gap:1px;color:#fff;text-shadow:0 1px 2px #000,0 0 5px #000;white-space:nowrap}.fk-dying[hidden]{display:none}
.fk-dying>b{position:relative;isolation:isolate;min-width:76px;padding:1px 6px 2px;border-radius:4px;overflow:hidden;font-size:14px;font-weight:800;text-align:center;background:#0b0d12d9;box-shadow:0 0 0 1px #000a}
.fk-dying>b>i{position:absolute;inset:0 auto 0 0;z-index:-1;background:#a35a14;transition:width .3s}.fk-dying.is-deadly>b>i{background:#b3261a}.fk-dying.is-stable>b>i{background:#4a5a66}
.fk-dying>small{font-size:12px;font-weight:700}
.fk-note{font-size:17px;font-weight:800;color:color-mix(in srgb,var(--skin-good,${GOOD}) 75%,#fff);text-shadow:0 1px 2px #000,0 0 6px #000;white-space:nowrap}
.fk-note.is-off{font-size:13px;font-weight:700;color:#e8d9c8}.fk-note.is-bad{color:color-mix(in srgb,var(--skin-bad,${BAD}) 75%,#fff)}
.fk-note:empty{display:none}
.fk-strike{position:absolute;left:0;top:0;padding:0 5px 1px;border-radius:4px;font-size:calc(14px*var(--ui-scale,1));font-weight:800;white-space:nowrap;color:#fff;background:#a32314;box-shadow:0 0 0 1px #000a}
.fk-word{position:absolute;left:0;top:0;opacity:0;font-weight:800;font-size:calc(19px*var(--ui-scale,1));white-space:nowrap;text-shadow:0 2px 3px #000,0 0 8px #000b}
.fk-harm{color:#ff6b57}.fk-critical{color:#ffb02e;font-size:calc(27px*var(--ui-scale,1))}.fk-heal{color:#7fe08a}.fk-miss{color:#c9ced8}.fk-good{color:#ffe08a}.fk-info{color:#a9d4ff}.fk-dealt{color:#fff3dc}.fk-bad{color:#ff8a75}.fk-wound{color:#ff3f28;font-size:calc(29px*var(--ui-scale,1))}.fk-grave{color:#ff5a40;width:max-content;max-width:min(17em,80vw);white-space:normal;text-align:center;font-size:calc(25px*var(--ui-scale,1));animation:fk-grave .25s ease-in-out infinite alternate}@keyframes fk-grave{to{color:#fff;text-shadow:0 2px 3px #000,0 0 14px #ff3b20}}@media(prefers-reduced-motion:reduce){.fk-states,.fk-grave{animation:none}}.fk-miss,.fk-good,.fk-info,.fk-bad{font-size:calc(15px*var(--ui-scale,1))}
`
export type Tone = 'harm' | 'heal' | 'miss' | 'good' | 'info' | 'critical' | Bad

interface Lifted { at: Vector3; age: number; life: number; tall: number; lift: number }
/** How far each word wants to be above its place, in pixels. The newest is the lowest, and pushes the older ones up, so that none covers another. */
export function liftsOf(words: readonly Lifted[]): number[] {
  const lifts: number[] = []
  for (let i = words.length - 1; i >= 0; i--) {
    const word = words[i]!
    const above = words.flatMap((other, j) => (j > i && other.at.distanceTo(word.at) < 0.7 ? [lifts[j]! + other.tall] : []))
    lifts[i] = Math.max(14 + (word.age / word.life) * 42, ...above)
  }
  return lifts
}

export class Labels {
  readonly element = document.createElement('div')
  /** What is wanted and what is not, in the colors of the interface around the picture. */
  colors(): { good: string; bad: string } { const style = getComputedStyle(this.element); return { good: style.getPropertyValue('--skin-good').trim() || GOOD, bad: style.getPropertyValue('--skin-bad').trim() || BAD } }
  #labels = new Map<string, { root: HTMLElement; name: HTMLElement; bar: HTMLElement; fill: HTMLElement; signs: HTMLElement; states: HTMLElement; note: HTMLElement; dying: HTMLElement; far: HTMLElement; points: HTMLElement; hope: HTMLElement }>()
  #words: (Lifted & { node: HTMLElement })[] = []
  #strikes: HTMLElement[] = []
  #point = new Vector3()

  constructor() {
    this.element.className = 'fk-labels'
    const style = document.createElement('style')
    style.textContent = STYLE
    this.element.append(style)
  }
  say(at: Vector3, text: string, tone: Tone, speed: number): void {
    // It is seen as soon as it has its place. Before that it would stand in the corner of the picture.
    const node = document.createElement('div')
    node.className = `fk-word fk-${tone}`
    node.textContent = text
    this.element.append(node)
    this.#words.push({ node, at: at.clone(), age: 0, life: (tone === 'grave' ? 2.6 : 1.5) / Math.max(0.6, speed), tall: node.offsetHeight, lift: 14 })
  }
  update(dt: number, actors: Iterable<Actor>, camera: PerspectiveCamera, width: number, height: number, named: ReadonlySet<string>, notes: NonNullable<Overlays['notes']> = {}): void {
    const seen = new Set<string>()
    for (const actor of actors) {
      const { view } = actor
      if (view.posture === 'dead' || actor.hidden || actor.nameless) continue
      seen.add(view.id)
      const label = this.#labels.get(view.id) ?? this.#create(view.id)
      const screen = this.#project(this.#point.set(actor.object.position.x, actor.object.position.y + (1 - actor.fallen * 0.75) * actor.height + 0.28, actor.object.position.z), camera, width, height)
      label.root.style.display = screen ? '' : 'none'
      if (!screen) continue
      label.root.style.transform = `translate(${screen.x.toFixed(1)}px,${screen.y.toFixed(1)}px) translate(-50%,-100%)`
      label.root.classList.toggle('is-named', named.has(view.id))
      if (label.name.textContent !== view.label) label.name.textContent = view.label
      label.bar.style.display = view.health === undefined || view.dying ? 'none' : ''
      const health = Math.max(0, Math.min(1, view.health ?? 0))
      label.fill.style.width = `${health * 100}%`
      // The color says whose side they are on, as in the order of turns, and so does the shape. How much is left is the length.
      label.fill.style.background = view.color ?? '#6cc77a'
      label.bar.classList.toggle('is-against', view.against === true)
      label.bar.classList.toggle('is-low', health > 0 && health <= 0.3)
      const { text, fate, bad = false }: Mark = notes[view.id] ?? { text: '' }
      if (label.note.textContent !== text) label.note.textContent = text
      label.note.classList.toggle('is-off', !fate || fate === 'cold')
      label.note.classList.toggle('is-bad', bad && fate !== 'cold')
      const states = (view.states ?? []).join(' · ')
      if (label.states.textContent !== states) {
        label.states.textContent = states
        // Something new has come: it blinks again.
        for (const it of label.states.getAnimations?.() ?? []) it.currentTime = 0
      }
      label.states.classList.toggle('is-against', view.against === true)
      label.dying.hidden = view.dying === undefined
      if (view.dying) {
        const { share, text, hope, stable, deadly } = view.dying
        label.far.style.width = `${share * 100}%`
        if (label.points.textContent !== text) label.points.textContent = text
        if (label.hope.textContent !== hope) label.hope.textContent = hope
        label.dying.classList.toggle('is-stable', stable)
        label.dying.classList.toggle('is-deadly', deadly)
      }
      const signs = (view.signs ?? []).join(' ')
      if (label.signs.textContent !== signs) label.signs.textContent = signs
    }
    for (const [id, { root }] of this.#labels) {
      if (seen.has(id)) continue
      root.remove()
      this.#labels.delete(id)
    }
    const lifts = liftsOf(this.#words)
    this.#words = this.#words.filter((word, i) => {
      // Pushed, not thrown.
      word.lift += (lifts[i]! - word.lift) * Math.min(1, dt * 18)
      word.age += dt
      const t = word.age / word.life
      const screen = t < 1 ? this.#project(this.#point.copy(word.at), camera, width, height) : null
      if (t >= 1) {
        word.node.remove()
        return false
      }
      if (screen) {
        const pop = t < 0.12 ? 0.6 + (t / 0.12) * 0.6 : Math.max(1, 1.2 - (t - 0.12) * 2)
        word.node.style.transform = `translate(${screen.x}px,${screen.y - word.lift}px) translate(-50%,-100%) scale(${pop})`
        word.node.style.opacity = String(t < 0.7 ? 1 : (1 - t) / 0.3)
      } else word.node.style.opacity = '0'
      return true
    })
  }
  /** The letters on the arrows of those who would strike on the way, each above the middle of its arrow. */
  strikes(all: readonly { at: Vector3; text: string }[], camera: PerspectiveCamera, width: number, height: number): void {
    while (this.#strikes.length > all.length) this.#strikes.pop()!.remove()
    for (const [i, { at, text }] of all.entries()) {
      const node = (this.#strikes[i] ??= this.element.appendChild(Object.assign(document.createElement('div'), { className: 'fk-strike' })))
      if (node.textContent !== text) node.textContent = text
      const screen = this.#project(this.#point.copy(at), camera, width, height)
      node.style.display = screen ? '' : 'none'
      if (screen) node.style.transform = `translate(${screen.x.toFixed(1)}px,${screen.y.toFixed(1)}px) translate(-50%,calc(-100% - 10px))`
    }
  }
  #create(id: string) {
    const make = (name: string, tag = 'div') => Object.assign(document.createElement(tag), { className: name })
    const [root, name, bar, signs, states, note, fill] = [make('fk-label'), make('fk-name'), make('fk-bar'), make('fk-signs'), make('fk-states'), make('fk-note'), document.createElement('i')]
    bar.append(fill)
    const [dying, line, far, points, hope] = [make('fk-dying'), document.createElement('b'), document.createElement('i'), document.createElement('span'), document.createElement('small')]
    line.append(far, points)
    dying.append(line, hope)
    dying.hidden = true
    root.append(note, signs, states, name, bar, dying)
    this.element.append(root)
    const label = { root, name, bar, fill, signs, states, note, dying, far, points, hope }
    this.#labels.set(id, label)
    return label
  }
  #project(point: Vector3, camera: PerspectiveCamera, width: number, height: number): { x: number; y: number } | null {
    point.project(camera)
    return point.z > 1 ? null : { x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height }
  }
}
