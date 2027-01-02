// Which look the interface has right now, where its seam lies, and the flicker when a story changes it. Where the pictures come from is up to `find`.
import '../own-looks.ts'
import { fetchSkin, FLICKER_LENGTH, flickerAt, sidesOf, SKINS, skinNames, skinOf, setScenery, startLamp, stir, watchHolds, watchRoom, wearSkin, type Hand } from '@fukuro/ui'
import { bytesOf } from '@fukuro/assets-heroes'
import { interfaceTold } from '@fukuro/crpg'
import { leanOf, type CreatureState, type Leaning } from '@fukuro/rules'
import { measureBook } from '../game/book.ts'
import { content, type Studio } from '../studio.ts'

/** What somebody leans to, from -1 for the low end to 1 for the high one. */
export function leaningOf(creature: Pick<CreatureState, 'leanings' | 'alignment'> | undefined, leaning: Leaning | undefined): number {
  if (!creature || !leaning) return 0
  const { value } = leanOf(creature, leaning)
  return value >= 0 ? value / Math.max(1, leaning.max) : value / Math.max(1, -leaning.min)
}
/** What a creature of the running game leans to. Only the leaning that the content has given the seam to shows. */
export const leanIn = (studio: Studio, id: string | null): number => leaningOf(id === null ? undefined : studio.session?.snapshot.shown.creatures[id], content.leanings.find((l) => l.seam))

/** The look the story has put on, where the party is now. Null: that of the game. */
export const toldIn = ({ tale }: Studio): string | null => (tale ? interfaceTold(tale.game.world, tale.scene, tale.story.content.settings['told-interface']) : null)

const TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg' }
const find = async (address: string): Promise<string> => (address.startsWith('data:') ? address : URL.createObjectURL(new Blob([await bytesOf(address)], { type: TYPES[address.split('.').at(-1)!] ?? 'image/webp' })))
export const handOf = ({ pad }: Studio): Hand => (!pad.active ? 'mouse' : pad.keys ? 'keys' : 'pad')

/** Keeps the look in step with the game. Once, when the page begins. */
export function followLook(studio: Studio): void {
  watchRoom()
  watchHolds()
  measureBook(() => !/\b(narrow|tight)\b/.test(document.documentElement.dataset['room'] ?? ''))
  startLamp()
  /** Whose look is worn: another game or a loaded one gets its look without any show, and so does whoever tries one on. */
  let last: { world: object | null; skin: string } | null = null
  const problem = (error: unknown) => console.error('The pictures of the interface cannot be loaded.', error)
  const follow = () => {
    const { tale, desk } = studio
    const skin = skinOf(studio.dressing?.look ?? toldIn(studio) ?? studio.interface)
    setScenery({ lean: leanIn(studio, tale?.leader ?? desk?.selected ?? null), hand: handOf(studio), pad: studio.pad.type })
    if (last?.skin === skin) { last.world = studio.session; return }
    const shown = last !== null && last.world === studio.session && studio.session !== null && !studio.dressing?.open
    const before = last?.skin
    last = { world: studio.session, skin }
    void fetchSkin(skin, find, bytesOf).catch(problem).then(() => {
      if (last?.skin !== skin) return
      if (shown && before) flicker(before, skin)
      else wearSkin(skin)
    })
  }
  studio.subscribe(follow)
  follow()
  // The others are fetched when there is nothing better to do, so that a change does not have to wait.
  setTimeout(() => { for (const name of skinNames()) if (sidesOf(name).length > 1 || !Object.hasOwn(SKINS, name)) void fetchSkin(name, find, bytesOf).catch(problem) }, 8000)
}

let running = 0
/** The lamp goes out a few times, and when it burns again the knots are others. */
export function flicker(from: string, to: string): void {
  cancelAnimationFrame(running)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return wearSkin(to)
  let dark = document.querySelector<HTMLElement>('.g-dark')
  if (!dark) {
    dark = document.createElement('div')
    dark.className = 'g-dark'
    document.body.append(dark)
  }
  const begun = performance.now()
  running = requestAnimationFrame(function go(now) {
    const { dark: how, next } = flickerAt(now - begun)
    dark.style.opacity = String(how)
    wearSkin(next ? to : from)
    stir()
    if (now - begun < FLICKER_LENGTH) running = requestAnimationFrame(go)
    else dark.remove()
  })
}
