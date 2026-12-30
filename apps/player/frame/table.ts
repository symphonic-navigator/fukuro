// The play of the Studio, as the menus around it see it.
import type { Studio } from '../../studio/src/studio.ts'
import type { Table } from './player.ts'

/** The moment of saving is no news: the same game gives the same text. */
const timeless = (text: string): string => text.replace(/"savedAt":"[^"]*"/g, '"savedAt":""')

/** Screens of the game that come in between: each goes on when the player has seen it. */
export interface Between { intro(): Promise<void>; over(): Promise<void>; /** The title goes away, because the player chooses a level or makes a hero. */ clear(): void }
export function tableOf(studio: Studio, between: Between): Table {
  return {
    text: () => { const text = studio.mode === 'play' ? studio.saveText(studio.album.lasting) : null; return text && timeless(text) },
    before: () => { const text = studio.mode === 'play' ? studio.saveText(studio.album.lasting, true) : null; return text && timeless(text) },
    async load(text, anyway) {
      if (await studio.loadText(text, anyway)) return true
      const missing = studio.lacking?.words
      studio.lacking = null
      return missing ?? false
    },
    async begin() {
      // Whatever a loaded save has put on the table goes away: a new game begins where the game begins.
      await studio.openStart()
      studio.forgetLevel()
      if (studio.hasLevels) {
        const choosing = studio.chooseLevel()
        between.clear()
        if (!(await choosing)) return false
      }
      await between.intro()
      const making = studio.make()
      if (studio.making) between.clear()
      const scene = await making
      if (!scene) return false
      studio.play(undefined, scene)
      if (studio.mode !== 'play') throw new Error(studio.notice?.text ?? 'The game cannot begin.')
      return true
    },
    async end() {
      const lost = studio.tale?.outcome === 'lost'
      studio.edit()
      if (lost) await between.over()
      await studio.openStart()
    },
    pause: (on) => studio.pause(on),
    place: () => studio.session?.scene.name ?? '',
    moment: () => (studio.tale ? (studio.tale.fighting ? 'fight' : studio.tale.talk || studio.tale.asking || studio.tale.showing || studio.curtain?.dark || studio.dreams.holds ? 'talk' : 'walk') : studio.session?.snapshot.state.encounter?.winner === null ? 'fight' : 'walk'),
    say: (text, bad) => studio.say(text, bad),
  }
}
