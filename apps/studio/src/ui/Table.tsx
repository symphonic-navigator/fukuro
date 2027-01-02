// The stage inside the page: pointer, wheel, touch and keys.
import { PLACES } from '@fukuro/crpg'
import { useEffect, useRef, useState } from 'react'
import type { Hit } from '@fukuro/render'
import { Pilot } from '../pad/pilot.ts'
import type { RawPad } from '@fukuro/ui'
import type { Picked } from '../several.ts'
import { inTheWay } from '../gui/screen.ts'
import type { Studio } from '../studio.ts'
import { hasSets, replaceable, resetSets, takeSet } from '../game/sets.ts'
import { bookKey, openChapter } from '../game/book.ts'
import { openLevel } from '../game/rises.ts'
import { LOCK } from '../game/desk.ts'
import { taleKey } from '../story/keys.ts'

/** Windows, menus, questions and conversations, also those of a game. The bars that are always there are none. */
const OPEN = 'dialog[open], [data-ui-window], [role=dialog], [role=alertdialog], .g-talk'

interface Finger { x: number; y: number }
/** All slots, also the empty ones. A page inside a frame may be denied the controllers. */
function pads(): readonly (RawPad | null)[] {
  try {
    return navigator.getGamepads?.() ?? []
  } catch {
    return []
  }
}
/** So long a click still counts for whoever the camera has just moved away from under the mouse, in milliseconds. */
const SLIP = 400
export function Table({ studio }: { studio: Studio }) {
  const ref = useRef<HTMLDivElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  /** The frame somebody draws around several things, on the screen. */
  const [frame, setFrame] = useState<{ left: number; top: number; width: number; height: number } | null>(null)

  useEffect(() => {
    const element = ref.current!
    let dispose = () => {}
    let over = false
    studio.attach(element).then((stage) => {
      if (over) {
        if (studio.stage === stage) studio.stage = null
        return stage.dispose()
      }
      const { canvas, camera } = stage
      const fingers = new Map<number, Finger>()
      let start: { x: number; y: number; button: number; hit: Hit } | null = null
      let dragging: 'camera' | 'turn' | 'thing' | 'frame' | null = null
      let framing: { also: readonly Picked[] } | null = null
      let pinch: { distance: number; angle: number } | null = null
      let touched: string | null = null
      let turnedAt = -Infinity
      let holding: ReturnType<typeof setTimeout> | undefined
      /** The number of a stance is held. */
      let waiting: { code: string; use: (lock: boolean) => void; timer: ReturnType<typeof setTimeout> } | null = null
      const pick = (event: { clientX: number; clientY: number }) => stage.pick(event.clientX, event.clientY, studio.mode === 'edit' || studio.table === studio.tale || (studio.session?.scene.objects.length ?? 0) > 0)
      /** Two hits are the same for a finger if they mean the same thing. */
      const same = (hit: Hit) => JSON.stringify([hit.actor, hit.actor ? null : hit.square, hit.thing?.kind === 'object' ? hit.thing.index : null])

      /** In a finished game nobody edits: behind the title the table is only a picture. */
      const closed = () => studio.paused || (studio.leave !== null && studio.mode === 'edit')
      const stopFrame = () => { framing = null; setFrame(null) }
      const drawFrame = (event: PointerEvent) => {
        const box = canvas.getBoundingClientRect()
        const [left, right] = [Math.min(start!.x, event.clientX), Math.max(start!.x, event.clientX)]
        const [top, bottom] = [Math.min(start!.y, event.clientY), Math.max(start!.y, event.clientY)]
        setFrame({ left: left - box.left, top: top - box.top, width: right - left, height: bottom - top })
        studio.editor.frame((x, y, height) => { const at = stage.toScreen({ x, y, height }); return at.x >= left && at.x <= right && at.y >= top && at.y <= bottom }, framing!)
      }
      /** What the mouse points at while it lies still. The camera may move under it, and then it has to be asked again. */
      const still = { at: null as PointerEvent | null, hit: null as Hit | null, asked: 0, /** Who was under it a moment ago. A click that comes now was meant for them. */ slipped: null as { hit: Hit; until: number } | null }
      const pointing = (event: PointerEvent): Hit => { const hit = pick(event); Object.assign(still, { at: event, hit, slipped: null }); return hit }
      const askAgain = (now: number) => {
        if (!still.at || !still.hit || fingers.size > 0 || studio.mode !== 'play' || closed() || studio.pad.active || now - still.asked < 100) return
        if (camera.moving) still.asked = now
        else if (still.asked === 0) return
        else still.asked = 0
        const hit = pick(still.at)
        if (same(hit) === same(still.hit)) return
        if (still.hit.actor) still.slipped = { hit: still.hit, until: now + SLIP }
        still.hit = hit
        studio.point(hit)
      }
      const down = (event: PointerEvent) => {
        if (closed()) return
        if (event.pointerType === 'touch' && studio.bare) return studio.hideAll(false)
        canvas.setPointerCapture(event.pointerId)
        fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (fingers.size === 2) {
          if (dragging === 'thing') studio.editor.release()
          stopFrame()
          dragging = null
          start = null
          pinch = null
          return
        }
        const meant = event.pointerType === 'mouse' && still.at && still.slipped && performance.now() < still.slipped.until && Math.hypot(event.clientX - still.at.clientX, event.clientY - still.at.clientY) < 4 ? still.slipped.hit : null
        const hit = meant ?? pick(event)
        start = { x: event.clientX, y: event.clientY, button: event.button === 0 && event.ctrlKey ? 1 : event.button, hit }
        dragging = null
        // A finger that stays opens the numbers, as pointing with a mouse shows them.
        clearTimeout(holding)
        if (event.pointerType === 'touch' && studio.mode === 'play' && hit.actor) holding = setTimeout(() => {
          if (!start || dragging || fingers.size !== 1) return
          start = null
          if (studio.desk?.bestiary.isFoe(hit.actor)) return void studio.lookClosely(hit.actor)
          studio.inspect(hit.actor)
          if (studio.side !== 'numbers') studio.showSide('numbers')
        }, 500)
        if (studio.mode !== 'edit' || start.button !== 0) return
        const { editor } = studio
        const many = editor.tool.type === 'several'
        if ((many && !editor.holds(hit, hit.actor)) || (event.shiftKey && (many || editor.tool.type === 'select'))) framing = { also: event.shiftKey ? editor.chosen : [] }
        else if (editor.press(hit, hit.actor)) dragging = 'thing'
      }
      const move = (event: PointerEvent) => {
        const last = fingers.get(event.pointerId)
        if (last && fingers.size === 2) {
          fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
          const [a, b] = [...fingers.values()] as [Finger, Finger]
          const now = { distance: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
          if (pinch) {
            studio.zoom(pinch.distance / Math.max(1, now.distance))
            const turn = now.angle - pinch.angle
            if (Math.abs(turn) < 1) camera.rotate(-turn, 0)
          }
          pinch = now
          return
        }
        if (!last || !start) {
          if (event.pointerType !== 'touch') studio.point(pointing(event))
          return
        }
        const [dx, dy] = [event.clientX - last.x, event.clientY - last.y]
        fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
        if (dragging === 'thing') return studio.point(pick(event))
        if (dragging === null && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return
        dragging ??= framing ? 'frame' : start.button === 0 ? 'camera' : 'turn'
        if (dragging === 'frame') return drawFrame(event)
        if (dragging === 'turn') camera.rotate(dx * 0.006, dy * 0.005)
        else {
          const scale = (camera.distance * 0.5) / canvas.clientHeight
          camera.pan(-dx * scale, (dy * scale) / Math.sin(camera.pitch))
        }
      }
      const up = (event: PointerEvent) => {
        clearTimeout(holding)
        fingers.delete(event.pointerId)
        if (!start || fingers.size > 0) return
        const { hit, button } = start
        start = null
        const was = dragging
        const framed = framing
        dragging = null
        stopFrame()
        if (was === 'thing') return studio.editor.release()
        if (was === 'turn') turnedAt = performance.now()
        if (was) return
        if (button === 2) return void (studio.takeBack() || (studio.desk?.bestiary.isFoe(hit.actor) && studio.lookClosely(hit.actor)))
        if (button === 1) return
        // With the tool a click on nothing starts anew. With Shift it is a slip of the hand.
        if (framed) return void (studio.editor.toggle(hit, hit.actor) || (framed.also.length === 0 && !event.shiftKey && studio.editor.choose([])))
        if (studio.mode === 'edit') return studio.editor.click(hit)
        // A finger has no hover: the first tap shows what would happen, the second one does it.
        if (event.pointerType === 'touch' && touched !== same(hit)) {
          touched = same(hit)
          studio.point(hit)
          // What is dangerous asks with the first tap, so that the second one is the yes.
          if (studio.table !== studio.tale) studio.commander?.ask(hit)
          if (hit.actor) studio.inspect(hit.actor)
          return
        }
        touched = null
        // A click beside the open group only closes it.
        if (studio.desk?.leaveBar()) return
        if (hit.actor) studio.inspect(hit.actor)
        studio.click(hit)
      }
      // Lifting a finger is not leaving: what it pointed at stays.
      const leave = (event: PointerEvent) => { if (event.pointerType !== 'touch' && fingers.size === 0) { still.at = null; studio.point(null) } }
      const lost = (event: PointerEvent) => {
        fingers.delete(event.pointerId)
        if (dragging === 'thing') studio.editor.release()
        stopFrame()
        start = null
        dragging = null
      }
      const wheel = (event: WheelEvent) => {
        event.preventDefault()
        studio.zoom(Math.exp(event.deltaY * 0.0012))
      }
      const menu = (event: Event) => event.preventDefault()
      // On some systems the menu opens when the button is let go, and by then the pointer may be over a panel.
      const lateMenu = (event: Event) => { if (dragging === 'turn' || performance.now() - turnedAt < 300) event.preventDefault() }
      // The middle button would scroll or paste.
      const middle = (event: MouseEvent) => { if (event.button === 1) event.preventDefault() }
      // Something is dragged out of the list. The browser sends no moves of the pointer meanwhile.
      const carried = (event: DragEvent) => studio.mode === 'edit' && !closed() && studio.editor.carrying && (event.preventDefault(), true)
      const above = (event: DragEvent) => { if (carried(event)) { event.dataTransfer!.dropEffect = 'copy'; studio.point(pick(event)) } }
      const drop = (event: DragEvent) => { if (carried(event)) studio.editor.drop(pick(event)) }
      const out = () => { if (studio.editor.carrying) studio.point(null) }
      canvas.addEventListener('dragover', above)
      canvas.addEventListener('drop', drop)
      canvas.addEventListener('dragleave', out)
      canvas.addEventListener('pointerdown', down)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
      canvas.addEventListener('pointercancel', lost)
      canvas.addEventListener('pointerleave', leave)
      canvas.addEventListener('wheel', wheel, { passive: false })
      canvas.addEventListener('contextmenu', menu)
      canvas.addEventListener('mousedown', middle)
      canvas.addEventListener('auxclick', middle)
      addEventListener('contextmenu', lateMenu)

      const held = new Set<string>()
      let byMouse = false
      const typing = (event: KeyboardEvent) => /^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement).tagName)
      const keydown = (event: KeyboardEvent) => {
        // Alone, or the menu of the browser would take the keys.
        if (event.key === 'Alt' && studio.mode === 'play' && studio.tale && !closed()) { event.preventDefault(); if (!event.repeat) studio.glance(true); return }
        const bare = !event.ctrlKey && !event.metaKey && !event.altKey && !event.defaultPrevented
        // What is open has the keys: they walk through it, as a controller does. A screen of the game itself has them before that.
        const plays = studio.mode === 'play' || studio.leave !== null || studio.making !== null || studio.choosingNow !== null
        if (plays && bare && (!studio.backstage.screens.now || document.querySelector('dialog[open]')) && pilot.type(event)) return event.preventDefault()
        if (studio.backstage.screens.now) return
        if (typing(event) || closed() || document.querySelector('dialog[open]')) return
        const key = event.key.toLowerCase()
        const { editor, commander, desk } = studio
        if (event.ctrlKey || event.metaKey) {
          if (studio.mode !== 'edit') return
          if (key === 'z') (event.preventDefault(), event.shiftKey ? editor.redo() : editor.undo())
          if (key === 'y') (event.preventDefault(), editor.redo())
          if (key === 'd') (event.preventDefault(), editor.duplicate())
          // Marked text is what somebody wants to copy then.
          if (key === 'c' && !getSelection()?.toString() && editor.copy()) (event.preventDefault(), studio.say('Copied. Ctrl + V puts it down where the pointer is, also in another scene.'))
          if (key === 'x' && editor.cut()) (event.preventDefault(), studio.say('Cut out. Ctrl + V puts it down where the pointer is.'))
          if (key === 'v' && editor.copied) (event.preventDefault(), editor.paste())
          if (key === 's') (event.preventDefault(), void studio.saveScene())
          return
        }
        if (key === 'f8' && studio.mode === 'play') { event.preventDefault(); if (!event.repeat) studio.hideAll(!studio.bare); return }
        if (key === 'escape' && studio.bare) { event.preventDefault(); return studio.hideAll(false) }
        if (studio.tale && studio.dreams.holds) { if (taleKey(studio, studio.tale, event)) event.preventDefault(); return }
        if (studio.overture.now) { if (studio.tale && taleKey(studio, studio.tale, event)) event.preventDefault(); return }
        // Whatever belongs to the choice comes before the keys of the road.
        if (studio.tale?.meeting && taleKey(studio, studio.tale, event)) return event.preventDefault()
        held.add(key)
        if (key === 'z' && desk?.page === 'spells') return event.repeat ? undefined : desk.spells.undo()
        if (key === 'z' && desk?.page === 'preparations') return event.repeat ? undefined : desk.preparing.undo()
        // The page of gear: a number takes the set, N puts a piece in the place of another one everywhere, Z goes back.
        if (desk?.page === 'gear' && hasSets(studio) && !event.repeat && !document.querySelector('[role=alertdialog]')) {
          const set = /^Digit([1-8])$/.exec(event.code)?.[1]
          if (set) return takeSet(studio, Number(set) - 1)
          if (key === 'z') return resetSets(studio)
          if (key === 'n' && desk.chosen && replaceable(studio, desk.selected!, desk.chosen).length > 0) return desk.setPack({ ask: { is: 'replace', item: desk.chosen } })
        }
        if (key === 'h' && event.shiftKey && !event.repeat && openChapter(studio) === null && openLevel(studio)) return event.preventDefault()
        if (commander && !event.repeat && bookKey(studio, key, event.shiftKey)) return event.preventDefault()
        // Held, as with a trigger: a wheel lies open, and letting go picks.
        if (commander && !event.repeat && !studio.tale?.talk && !studio.tale?.asking) {
          if (key === 'r') return pilot.wheel('menu', key)
          if (key === 'o' && !pilot.opens) return pilot.wheel(studio.table === studio.tale ? 'orders' : 'party', key)
          if (key === 'z' && !desk!.page && !pilot.opens && !studio.tale?.busy && !studio.tale?.ready.canTakeBack && !commander.session.score.open && hasSets(studio)) return pilot.wheel('sets', key)
          if ((key === 'x' || key === 'c') && !desk!.page && !studio.tale?.busy) return key === 'x' ? studio.enterBar() : desk!.again()
        }
        if (studio.tale && taleKey(studio, studio.tale, event)) return event.preventDefault()
        if (key === 'escape') {
          if (!commander) editor.tool.type === 'patrol' ? editor.use(editor.tool) : editor.select(null)
          else if (!(desk!.drop() || desk!.close() || desk!.leaveBar() || desk!.unaim(true) || (commander.session.score.meeting && (commander.session.score.meet(false), true)) || commander.session.score.undo() || commander.session.score.close()) && !event.repeat) {
            const away = inTheWay(studio)
            if (away) { event.preventDefault(); return away() }
            if (!studio.menu) return
            // Otherwise the same press would close the window of the menu again.
            event.preventDefault()
            studio.menu.toggle()
          }
        }
        if (key === 'delete' && studio.mode === 'edit' && !event.repeat) editor.remove()
        if (key === 'm' && studio.mode === 'edit' && !event.repeat) studio.showMap(!studio.mapOpen)
        if (key === 'g' && !event.repeat) studio.set({ showGrid: !studio.settings.showGrid })
        if (key === 'c' && !event.repeat && !studio.leave) studio.set({ showCamera: !studio.settings.showCamera })
        if (commander && desk) {
          const { actor } = commander
          // Twelve keys in a row for the twelve places of a row. What is printed on the last two differs from country to country.
          const slot = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'].indexOf(event.code)
          if (slot >= 0 && !event.repeat && !document.querySelector('[role=alertdialog]')) {
            // In the book a number puts what is pointed at there. Elsewhere it uses what lies there.
            const chosen = desk.page === 'skills' && desk.selected ? commander.kitOf(desk.selected).find((a) => a.key === desk.chosen) : undefined
            if (desk.wheel?.kind === 'sets') { desk.setWheel(null); takeSet(studio, slot) } else if (chosen) desk.put(PLACES + slot, chosen.shortcut)
            else if (!desk.page) {
              // With Shift it is the upper row.
              const place = event.shiftKey ? PLACES + slot : slot
              // A number that is held locks a stance. So such a place waits until it is let go.
              const use = (lock: boolean) => { waiting = null; desk.pressKey(place, lock); pilot.showLight() }
              if (desk.canLock(desk.abilityAt({ slot: place })) && !desk.isGroupAt(place)) waiting = { code: event.code, use, timer: setTimeout(() => use(true), LOCK) }
              else use(false)
            }
          }
          // Whoever walks through the buttons with the Tab key can go on doing so.
          if (key === 'tab' && (byMouse || event.target === document.body)) (event.preventDefault(), desk.next(event.shiftKey ? -1 : 1))
          else if (key === 'tab') byMouse = false
          if (key === 'y' && !event.repeat) { if (commander.session.score.open) studio.readSheet(); else studio.lookClosely() }
          if (key === 'l' && !event.repeat) studio.showSide(studio.side === 'log' ? null : 'log')
          const { score } = commander.session
          if (key === 'p' && !event.repeat) score.toggle()
          if (key === 't' && !event.repeat) score.meet(!score.meeting)
          if ((key === 'delete' || key === 'backspace') && score.selected !== null) score.remove(score.selected)
          if (key === 'enter') commander.confirm()
          // A button that was clicked keeps the focus, but only whoever walks with the Tab key means it.
          if (key === ' ' && (byMouse || (event.target as HTMLElement).tagName !== 'BUTTON')) {
            event.preventDefault()
            if (score.open && !score.playing) { if (!event.repeat) void score.play() }
            else if (actor && !event.repeat) commander.endTurn()
            else if (!actor) commander.session.skip()
          }
          if (key === 'f' && actor) stage.focus(actor)
        } else {
          if (key === 'delete' || key === 'backspace') editor.remove()
          if (key === 'r') editor.turn(event.shiftKey ? 45 : 15)
        }
      }
      const keyup = (event: KeyboardEvent) => {
        if (event.key === 'Alt' && studio.glancing) { event.preventDefault(); studio.glance(false) }
        if (waiting?.code === event.code) { clearTimeout(waiting.timer); waiting.use(false) }
        held.delete(event.key.toLowerCase())
        // A blank would press the button that has the focus.
        if (pilot.keys.release(event.key)) event.preventDefault()
      }
      const blur = () => { if (waiting) clearTimeout(waiting.timer); waiting = null; held.clear(); pilot.keys.clear(); studio.glance(false) }
      addEventListener('keydown', keydown)
      addEventListener('keyup', keyup)
      addEventListener('blur', blur)
      // Whoever takes the mouse or taps gets it back. A nudge of the table is not enough.
      const mouse = (event: PointerEvent) => {
        const down = event.type === 'pointerdown'
        byMouse ||= down
        if (!down && !(studio.pad.active && Math.abs(event.movementX) + Math.abs(event.movementY) > 2)) return
        pilot.mouse()
        if (studio.pad.active) studio.setPad({ active: false })
      }
      addEventListener('pointermove', mouse, true)
      addEventListener('pointerdown', mouse, true)
      const pilot = new Pilot(studio, stage)
      let last = performance.now()
      let frame = requestAnimationFrame(function walk(now) {
        // First of all, so that no error below can be the last picture.
        frame = requestAnimationFrame(walk)
        const dt = Math.min(0.1, (now - last) / 1000)
        // While somebody looks at what a quality costs, the whole rate counts.
        stage.calm = studio.settings.calm && !studio.tuning && document.querySelector(OPEN) !== null
        // In the dark of a night, behind a picture, and behind the screen on which somebody goes up a level, nobody would see the scene: the graphics chip has nothing to do.
        stage.covered = studio.dreams.dark || studio.backstage.screens.picture !== null || document.querySelector('dialog.cs[data-ui-window=level][open]') !== null
        last = now
        const axis = (plus: string[], minus: string[]) => Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)))
        const [x, y, turn] = [axis(['d', 'arrowright'], ['a', 'arrowleft']), axis(['w', 'arrowup'], ['s', 'arrowdown']), axis(['q'], ['e'])]
        if (closed()) held.clear()
        askAgain(now)
        // On the map the keys move its pointer, which is up to the pilot.
        if (!studio.tale?.map) {
          if (x || y) camera.pan(x * dt * camera.distance * 0.45, y * dt * camera.distance * 0.45)
          if (turn) camera.rotate(turn * dt * 1.8, 0)
        }
        if (studio.guard.ok) studio.recorder.run('controller', () => pilot.step(pads(), dt))
        studio.recorder.run('time', () => studio.tick(dt))
        studio.recorder.beat()
      })
      dispose = () => {
        cancelAnimationFrame(frame)
        removeEventListener('keydown', keydown)
        removeEventListener('keyup', keyup)
        removeEventListener('blur', blur)
        removeEventListener('contextmenu', lateMenu)
        removeEventListener('pointermove', mouse, true)
        removeEventListener('pointerdown', mouse, true)
        if (studio.stage === stage) studio.stage = null
        stage.dispose()
      }
    }).catch((error: Error) => setProblem(error.message))
    return () => {
      over = true
      dispose()
    }
  }, [studio])

  return (
    <div ref={ref} className="screen-size absolute inset-0 overflow-hidden">
      {frame && <div className="pointer-events-none absolute border-2 border-dashed border-jade bg-jade/10" style={frame} />}
      {problem && <p className="absolute inset-0 grid place-items-center p-8 text-center text-lg">This browser cannot draw the table. It needs WebGPU or WebGL 2. ({problem})</p>}
    </div>
  )
}
