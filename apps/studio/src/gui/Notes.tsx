// Explanations for every hand. Whatever has a `title` tells it to the mouse that rests there, to the light of keyboard and controller, and to a finger that stays.
// Words of the rules (<Told>) open a card when they are pressed, and the words on the card open the next one.
import { Glossaries, keysIn, Told, toUi, uiHeight, uiWidth, useHand, useKeySwaps, type Term } from '@fukuro/ui'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'

interface Box { left: number; right: number; top: number; bottom: number }
interface Note { by: 'mouse' | 'light' | 'press'; at: Box; text: string | null; terms: readonly Term[]; /** The words that were opened before this one. */ trail: readonly Term[] }
/** Milliseconds: for a mouse that rests, for the light, for a finger. */
const [REST, LIT, STAY] = [450, 800, 450]
/** This many words are explained below a note that nobody can press. */
const ALONG = 3
const [NOTED, TERM] = ['[title]:not([title=""])', '[data-term]']

/** What the title says, unless it stands there already. */
export function noteOf(it: Element, title: string): string | null {
  const same = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
  const said = same(title)
  return said === '' || same(it.textContent ?? '').includes(said) ? null : title
}
/** Beside what it is about: below, or above if there is no room. */
export function placeBeside(at: Box, { width, height }: { width: number; height: number }, room: { width: number; height: number }, gap = 8): { left: number; top: number } {
  const below = at.bottom + gap + height <= room.height || at.top < room.height - at.bottom
  return { left: Math.max(gap, Math.min(room.width - width - gap, (at.left + at.right) / 2 - width / 2)), top: Math.max(gap, Math.min(room.height - height - gap, below ? at.bottom + gap : at.top - gap - height)) }
}

export function Notes() {
  const glossary = useContext(Glossaries)
  const hand = useHand()
  const [note, setNote] = useState<Note | null>(null)
  const now = useRef(note)
  now.current = note
  const card = useRef<HTMLDivElement>(null)
  useKeySwaps()

  // The mouse and the finger.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let on: Element | null = null
    let start: { x: number; y: number } | null = null
    let swallow = false
    /** Titles that are gone for now, or the browser would show them as well. */
    const taken = new Map<Element, string>()
    const giveBack = () => { for (const [it, title] of taken) if (!it.hasAttribute('title')) it.setAttribute('title', title); taken.clear() }
    const leave = () => { clearTimeout(timer); on = null; giveBack(); if (now.current?.by === 'mouse') setNote(null) }
    const inside = (it: EventTarget | null) => it instanceof Node && card.current?.contains(it) === true
    const over = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !(event.target instanceof Element) || inside(event.target)) return
      const it = event.target.closest(`${TERM}, ${NOTED}`) ?? (on?.contains(event.target) ? on : null)
      if (it === on) return
      leave()
      if (!it || event.buttons > 0) return
      on = it
      const term = glossary?.term(it.getAttribute('data-term') ?? '')
      const title = it.getAttribute('title') ?? ''
      for (let up: Element | null = it; up; up = up.parentElement) if (up.hasAttribute('title')) { taken.set(up, up.getAttribute('title')!); up.removeAttribute('title') }
      const text = term ? null : noteOf(it, title)
      if (!term && !text) return
      timer = setTimeout(() => { if (it.isConnected && now.current?.by !== 'press') setNote({ by: 'mouse', at: it.getBoundingClientRect(), text, terms: term ? [term] : glossary?.in(text!).slice(0, ALONG) ?? [], trail: [] }) }, REST)
    }
    const down = (event: PointerEvent) => {
      if (inside(event.target)) return
      clearTimeout(timer)
      swallow = false
      if (now.current) setNote(null)
      if (event.pointerType === 'mouse' || !(event.target instanceof Element) || event.target.closest('[data-holds]')) return
      const it = event.target.closest(NOTED)
      // Whoever plays with a finger has no keys.
      const text = it && noteOf(it, it.getAttribute('title')!.replace(/ \((\p{Lu}|Esc|Escape|Space|Delete|F\d+)\)$/u, ''))
      if (!it || !text) return
      start = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => { swallow = true; setNote({ by: 'press', at: it.getBoundingClientRect(), text, terms: glossary?.in(text).slice(0, ALONG) ?? [], trail: [] }) }, STAY)
    }
    const move = (event: PointerEvent) => { if (start && event.pointerType !== 'mouse' && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) { clearTimeout(timer); start = null } }
    const up = (event: PointerEvent) => { if (event.pointerType !== 'mouse') { clearTimeout(timer); start = null } }
    const click = (event: MouseEvent) => {
      const word = event.target instanceof Element && event.detail > 0 ? event.target.closest(TERM) : null
      const term = word && glossary?.term(word.getAttribute('data-term')!)
      if (!term && !swallow) return
      // The button around it means something else, and so does the finger that only wanted to read.
      event.stopPropagation()
      event.preventDefault()
      swallow = false
      if (!term) return
      clearTimeout(timer)
      const old = now.current
      const within = inside(event.target)
      setNote({ by: 'press', at: within ? old!.at : word.getBoundingClientRect(), text: null, terms: [term], trail: within && old ? [...old.trail, ...old.terms.slice(0, 1)] : [] })
    }
    const menu = (event: Event) => { if (swallow) event.preventDefault() }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || now.current?.by !== 'press') return
      event.stopImmediatePropagation()
      event.preventDefault()
      setNote(null)
    }
    const scroll = (event: Event) => { if (now.current && !inside(event.target)) setNote(null) }
    addEventListener('pointerover', over, true)
    addEventListener('pointerdown', down, true)
    addEventListener('pointermove', move, true)
    addEventListener('pointerup', up, true)
    addEventListener('pointercancel', up, true)
    addEventListener('click', click, true)
    addEventListener('contextmenu', menu, true)
    addEventListener('keydown', key, true)
    addEventListener('scroll', scroll, true)
    return () => {
      leave()
      removeEventListener('pointerover', over, true)
      removeEventListener('pointerdown', down, true)
      removeEventListener('pointermove', move, true)
      removeEventListener('pointerup', up, true)
      removeEventListener('pointercancel', up, true)
      removeEventListener('click', click, true)
      removeEventListener('contextmenu', menu, true)
      removeEventListener('keydown', key, true)
      removeEventListener('scroll', scroll, true)
    }
  }, [glossary])

  // The light of keyboard and controller. It rests on something, and that says what it is.
  useEffect(() => {
    if (hand === 'mouse') { setNote((it) => (it?.by === 'light' ? null : it)); return }
    let [on, since]: [Element | null, number] = [null, 0]
    const look = setInterval(() => {
      const it = [...document.querySelectorAll('[data-pad-on]')].at(-1) ?? document.querySelector('button:focus-visible')
      if (it !== on) {
        [on, since] = [it, performance.now()]
        if (now.current?.by === 'light') setNote(null)
      }
      if (!it || now.current || since === 0 || performance.now() - since < LIT) return
      since = 0
      const title = it.getAttribute('title') ?? ''
      // The line at the bottom may say it already.
      const text = [...document.querySelectorAll('.ui-caps-words')].some((line) => line.textContent === title) ? null : noteOf(it, title)
      const terms = [...new Set([...(text ? glossary?.in(text) ?? [] : []), ...[...it.querySelectorAll(TERM)].flatMap((word) => glossary?.term(word.getAttribute('data-term')!) ?? [])])].slice(0, ALONG)
      if (text || terms.length > 0) setNote({ by: 'light', at: it.getBoundingClientRect(), text, terms, trail: [] })
    }, 150)
    return () => clearInterval(look)
  }, [hand, glossary])

  useLayoutEffect(() => {
    const it = card.current
    if (!it || !note) return
    // Above everything, also above a window of the browser.
    it.hidePopover?.()
    it.showPopover?.()
    const { width, height } = it.getBoundingClientRect()
    const at = { left: toUi(note.at.left), right: toUi(note.at.right), top: toUi(note.at.top), bottom: toUi(note.at.bottom) }
    const { left, top } = placeBeside(at, { width: toUi(width), height: toUi(height) }, { width: uiWidth(), height: uiHeight() })
    Object.assign(it.style, { left: `${left}px`, top: `${top}px` })
  }, [note])

  if (!note) return null
  const { text, terms, trail, by } = note
  const last = trail.at(-1)
  return (
    <div ref={card} popover="manual" className="g-note" role="tooltip" data-by={by} data-ui-skip>
      {text && <p>{keysIn(text)}</p>}
      {terms.map((it) => <div key={it.id}><h4>{it.name}</h4><p>{by === 'press' ? <Told without={[it.id]}>{it.text}</Told> : it.text}</p></div>)}
      {last && <button type="button" tabIndex={-1} onClick={() => setNote({ ...note, terms: [last], trail: trail.slice(0, -1) })}>‹ {last.name}</button>}
    </div>
  )
}
/** All words that have an explanation, for whoever wants to look one up. */
export function AllWords() {
  const glossary = useContext(Glossaries)
  return <dl className="g-hints">{glossary?.terms.map((it) => <div key={it.id}><dt>{it.name}</dt><dd><Told without={[it.id]}>{it.text}</Told></dd></div>)}</dl>
}
