// What the keys do while a story is played. Whatever is not in here goes on to the fight.
import type { Studio } from '../studio.ts'
import { aloneItem, orderItems } from '../game/orders.ts'
import { placeOf } from './goods.ts'
import { WAYS_IN_ROW } from './meeting.ts'
import type { Tale } from './tale.ts'

/** Through what one can begin a fight with: beside each other, or a row on. */
const WAY_KEYS: Readonly<Record<string, number>> = { arrowleft: -1, arrowright: 1, arrowup: -WAYS_IN_ROW, arrowdown: WAYS_IN_ROW }
/** Says whether the key meant the story. */
export function taleKey({ desk, stage, dreams, overture, recap }: Studio, tale: Tale, { key: raw, code, repeat, shiftKey, target }: KeyboardEvent): boolean {
  const key = raw.toLowerCase()
  const once = (run: () => void) => { if (!repeat) run(); return true }
  // A sequence has the camera: one can skip it, and nothing else.
  if (overture?.now) return ['enter', ' ', 'escape'].includes(key) ? once(() => overture.end()) : !/^(f\d+)$/.test(key)
  if (tale.showing) return [' ', 'enter', 'escape'].includes(key) ? once(() => tale.skip()) : !/^(tab|shift|f\d+)$/.test(key)
  if (dreams?.holds) return ['enter', ' ', 'escape'].includes(key) ? once(() => dreams.skip()) : !/^(f\d+)$/.test(key)
  if (tale.goods) {
    const { goods } = tale
    if (key === 'escape' || key === 'u') return once(() => goods.leave())
    if (key === 'z' && goods.canUndo) return once(() => goods.undo())
    if (key === 'n') return once(() => { const at = placeOf(desk?.chosen ?? null); if (at) goods.ask(at.side, at.id) })
    return !['w', 'a', 's', 'd', 'q', 'e', 'enter', ' ', 'tab', 'shift'].includes(key) && !key.startsWith('arrow')
  }
  if (tale.night) {
    if (['escape', 'enter', ' '].includes(key)) return once(() => void tale.wake())
    return key !== 'tab' && key !== 'shift'
  }
  if (tale.ready.open) {
    if (key === 'escape') return once(() => tale.ready.show(false))
    if (key === 'z') return once(() => { if (tale.ready.canTakeBack) tale.ready.takeBack() })
    return !/^(tab|shift|f\d+)$/.test(key)
  }
  if (tale.company) {
    if (key === 'escape' || key === 'n') return once(() => tale.showCompany(false))
    return !['w', 'a', 's', 'd', 'q', 'e', 'enter', ' ', 'tab', 'shift'].includes(key) && !key.startsWith('arrow')
  }
  if (tale.map) {
    const { map } = tale
    // A mark that was clicked keeps the focus. Enter means going there, not picking it once more.
    const onButton = (target as HTMLElement | null)?.tagName === 'BUTTON' && !(target as HTMLElement).closest('.player-map-signs')
    if (key === 'escape' || key === 'm') return once(() => tale.showMap(false))
    if (key === 'tab') return (map.step(shiftKey ? -1 : 1), true)
    if (key === 'enter' && !onButton) return once(() => void tale.goOnMap())
    if (key === 'y') return once(() => tale.followMark())
    if (key === '+' || key === '-') return (map.zoomBy(key === '+' ? 1.25 : 0.8), true)
    if (key === 'pageup' || key === 'pagedown') return once(() => map.climb(key === 'pageup' ? 1 : -1))
    // The keys for the camera move the map.
    return !['w', 'a', 's', 'd', 'q', 'e', 'enter', ' ', 'shift'].includes(key) && !key.startsWith('arrow')
  }
  if (key === 'escape' && tale.journalOpen) return once(() => tale.showJournal(false))
  if (tale.fighting) return false
  const onButton = (target as HTMLElement | null)?.tagName === 'BUTTON' && !(target as HTMLElement).closest('.no-keys')
  const { talk, asking, meeting } = tale
  if (meeting) {
    if (key === 'enter' && !onButton) return once(() => (meeting.do === 'strike' ? tale.strikeNow() : tale.sneakUp()))
    if (key === 'x' && meeting.do === 'sight') return once(() => tale.planStrike())
    if (key === 'tab' && meeting.do === 'strike') return (tale.nextStriker(shiftKey ? -1 : 1), true)
    if (key === 't' && meeting.do === 'strike') return once(() => tale.nextStruck(shiftKey ? -1 : 1))
    if (WAY_KEYS[key] !== undefined && meeting.do === 'strike') return (tale.nextWay(WAY_KEYS[key]), true)
    if (key === 'escape') return once(() => tale.goOnWalking())
    // The camera still turns.
    return !['w', 'a', 's', 'd', 'q', 'e', 'enter', ' ', 'tab', 'shift'].includes(key) && !/^(arrow|f\d)/.test(key)
  }
  if (talk || asking) {
    const options = asking ? asking.question.options : talk!.view.options
    const pick = (index: number) => {
      const option = options[index]
      if (!option) return
      if (asking) void tale.answer(option.id)
      else void tale.choose(talk!.view.options[index]!)
    }
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)?.[1]
    if (digit) return once(() => pick((Number(digit) + 9) % 10))
    if (key === 'escape') return once(() => void tale.leave())
    if (key === ' ' || (key === 'enter' && !onButton)) return once(() => { if (tale.busy) tale.skip(); else if (tale.readOn) tale.readOn(); else if (options.length === 1) pick(0) })
    // Walking around with the camera is still possible, nothing else.
    return !['w', 'a', 's', 'd', 'q', 'e', 'g', 'c', 'tab', 'enter', 'shift'].includes(key) && !key.startsWith('arrow')
  }
  if (tale.busy) return key === ' ' && once(() => tale.skip())
  if (key === 'y') return once(() => void tale.takeAll(tale.hit))
  if (key === 'v') return once(() => tale.sneak())
  if (key === 't') return once(() => tale.setRounds())
  if (key === 'p') return once(() => { if (desk) (shiftKey ? aloneItem(tale, desk) : orderItems(tale, desk).find((it) => it.id === 'split')!).run() })
  if (tale.hurdle && key === 'enter' && !onButton) return once(() => void tale.goThrough())
  if (tale.hurdle && key === 'x' && tale.disarmable) return once(() => void tale.disarm(tale.disarmable!.key))
  if (tale.hurdle && key === 'escape') return once(() => tale.decline())
  if (key === 'enter' && !onButton && tale.finish !== null) return once(() => tale.confirm())
  if (key === 'enter' && !onButton && tale.inRounds) return once(() => tale.endRound())
  // The blank skips what is playing. If nothing is, it gets the party ready, where the game has that.
  if (key === ' ' && !onButton) return once(() => { if (tale.walking || tale.aims || !desk?.preparing.isThere) tale.skip(); else desk.preparing.open() })
  if (key === 'z' && tale.ready.canTakeBack) return once(() => tale.ready.takeBack())
  if (key === 'escape' && tale.aims) return once(() => void desk?.unaim(true))
  if (key === 'f' && shiftKey && recap.offered) return once(() => recap.page())
  if (key === 'f') return once(() => { if (tale.leader) stage?.focus(tale.leader) })
  if (key === 'tab' && (target === document.body || !onButton)) return once(() => desk?.next(shiftKey ? -1 : 1))
  return key === 'l' || key === 'enter' && !onButton
}
