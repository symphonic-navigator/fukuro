// The windows of the shell itself: the key of a painter, permission to spend money, how to install. The game can neither see nor press them.
import type { Painter } from '@fukuro/portraits'

type Child = Node | string
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const { class: name, ...rest } = props
  const it = Object.assign(document.createElement(tag), rest)
  if (name) it.className = name
  it.append(...children)
  return it
}
/** Opens a window and resolves with what it was closed with. Escape closes it too. */
export function openWindow<T>(title: string, fill: (close: (value: T) => void) => Child[], fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let result = fallback
    const dialog = make('dialog', { class: 'shell-window' })
    dialog.append(make('h2', {}, title), ...fill((value) => { result = value; dialog.close() }))
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result) })
    document.body.append(dialog)
    dialog.showModal()
  })
}
const row = (...children: Child[]) => make('div', { class: 'row' }, ...children)
const dollars = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2).replace(/0$/, '')}`

export const allowPainting = (painter: Painter, price: number, limit: number): Promise<boolean> =>
  openWindow<boolean>('Paint pictures?', (close) => [
    make('p', {}, `The game wants to have a picture painted by ${painter.name}. One costs about ${dollars(price)} of your credit there.`),
    make('p', { class: 'dim' }, `If you agree, up to ${dollars(limit)} may be spent before this question comes again. ${painter.privacy}`),
    row(make('button', { class: 'main', onclick: () => close(true) }, 'Agree'), make('button', { onclick: () => close(false) }, 'No')),
  ], false)

export const askForKey = (painter: Painter, take: (key: string) => Promise<void>): Promise<void> =>
  openWindow<void>(`Connect with ${painter.name}`, (close) => {
    const field = make('input', { type: 'password', autocomplete: 'off', placeholder: 'Your key', ariaLabel: `Key of ${painter.name}` })
    const problem = make('p', { role: 'alert' })
    const button = make('button', { class: 'main' }, 'Connect')
    const send = () => {
      button.disabled = true
      problem.textContent = ''
      take(field.value).then(() => close(), (error: Error) => { problem.textContent = error.message; button.disabled = false })
    }
    button.onclick = send
    field.onkeydown = (event) => { if (event.key === 'Enter') send() }
    return [
      make('p', {}, `The key stays on this device, outside of the game: the game never sees it. You get one at `, make('a', { href: painter.site, target: '_blank', rel: 'noreferrer' }, new URL(painter.site).host), '.'),
      field, problem,
      row(button, make('button', { onclick: () => close() }, 'Cancel')),
    ]
  }, undefined)

const NS = 'http://www.w3.org/2000/svg'
function drawing(paths: string[]): SVGElement {
  const svg = document.createElementNS(NS, 'svg')
  for (const [name, value] of Object.entries({ viewBox: '0 0 48 48', width: '44', height: '44', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) svg.setAttribute(name, value)
  for (const d of paths) svg.appendChild(document.createElementNS(NS, 'path')).setAttribute('d', d)
  return svg
}
const SHARE = ['M24 29V7', 'M16 14l8-8 8 8', 'M17 20h-5v22h24V20h-5']
const PLUS = ['M10 6h28a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z', 'M24 15v18M15 24h18']
const DONE = ['M9 25l10 10 20-22']

/** An iPhone lets no page install itself. The player has to do it, in three steps. */
export const installGuide = (name: string, inSafari: boolean, takeAlong: (() => void) | null): Promise<void> =>
  openWindow<void>(`Put ${name} on your home screen`, (close) => {
    const step = (paths: string[], title: string, text: string) => make('li', {}, drawing(paths), make('div', {}, make('b', {}, title), make('p', {}, text)))
    return [
      make('p', {}, 'Then it opens like an app, in full screen, and also without a network.'),
      make('ol', { class: 'steps' },
        step(SHARE, 'Tap Share', inSafari ? 'The square with the arrow, at the edge of the screen. If you do not see it, tap the three dots first.' : 'The square with the arrow, in the address bar or in the menu of your browser. If there is none, open this page in Safari.'),
        step(PLUS, 'Tap "Add to Home Screen"', 'It is further down in the list. "View more" or "Edit actions" shows it if it is missing.'),
        step(DONE, 'Tap "Add"', `Leave "Open as Web App" on, if you see it. From now on open ${name} from there.`)),
      ...(takeAlong ? [
        make('p', {}, 'The game on the home screen begins without your saves. Take the latest one along: keep the file now, and open it there under "Load", "From a file".'),
        make('button', { onclick: takeAlong }, 'Keep my latest save as a file'),
      ] : []),
      row(make('button', { class: 'main', onclick: () => close() }, 'Got it')),
    ]
  }, undefined)

export function showProblem(title: string, text: string, details: string): void {
  void openWindow<void>(title, () => {
    const box = make('textarea', { readOnly: true, value: details, rows: 6 })
    const copy = make('button', { onclick: () => { void navigator.clipboard?.writeText(details).then(() => { copy.textContent = 'Copied' }, () => box.select()) } }, 'Copy')
    return [make('p', {}, text), box, row(make('button', { class: 'main', onclick: () => location.reload() }, 'Start anew'), copy)]
  }, undefined)
}
