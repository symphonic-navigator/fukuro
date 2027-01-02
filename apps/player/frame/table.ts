// The play of the Studio, as the menus around it see it.
import type { Studio } from '../../studio/src/studio.ts'
import type { Table } from './player.ts'

/** The moment of saving is no news: the same game gives the same text. */
const timeless = (text: string): string => text.replace(/"savedAt":"[^"]*"/g, '"savedAt":""')

const LATE = 'The line is very slow. Some figures come later.'

/** Screens of the game that come in between: each goes on when the player has seen it. */
export interface Between { intro(): Promise<void>; over(): Promise<void>; /** The title goes away, because the player chooses a level or makes a hero. */ clear(): void }
export function tableOf(studio: Studio, between: Between): Table {
  /** To the title, which opens as soon as nobody is busy any more. */
  const back = async (): Promise<false> => {
    await studio.arrival.cover()
    void studio.arrival.done()
    return false
  }
  return {
    text: () => { const text = studio.mode === 'play' ? studio.saveText(studio.album.lasting) : null; return text && timeless(text) },
    before: () => { const text = studio.mode === 'play' ? studio.saveText(studio.album.lasting, true) : null; return text && timeless(text) },
    async load(text, anyway) {
      const { arrival } = studio
      await arrival.cover()
      try {
        // Time and sound stand still until everything is there.
        studio.pause(true)
        if (await studio.loadText(text, anyway)) {
          // The title would keep its own scene on the table, and nobody would wait for the right one.
          between.clear()
          if (!(await arrival.done())) studio.say(LATE, true)
          return true
        }
        const missing = studio.lacking?.words
        studio.lacking = null
        return missing ?? false
      } finally {
        studio.pause(false)
        void arrival.drop()
      }
    },
    async begin() {
      const { arrival } = studio
      await arrival.cover()
      try {
        // Whatever a loaded save has put on the table goes away: a new game begins where the game begins.
        await studio.openStart()
        studio.forgetLevel()
        if (studio.hasLevels) {
          const choosing = studio.chooseLevel()
          between.clear()
          // The figures come while the player reads.
          await arrival.done(true)
          if (!(await choosing)) return back()
        } else await arrival.drop()
        await between.intro()
        await arrival.cover()
        const making = studio.make()
        if (studio.making) {
          between.clear()
          await arrival.done()
        }
        const scene = await making
        if (!scene) return back()
        await arrival.cover(scene.name, studio.editor.file)
        between.clear()
        // Time and sound stand still until everything is there.
        studio.pause(true)
        studio.play(undefined, scene)
        if (studio.mode !== 'play') throw new Error(studio.notice?.text ?? 'The game cannot begin.')
        if (!(await arrival.done())) studio.say(LATE, true)
        return true
      } catch (error) {
        void arrival.drop()
        throw error
      } finally {
        studio.pause(false)
      }
    },
    async end() {
      const lost = studio.tale?.outcome === 'lost'
      if (!lost) await studio.arrival.cover()
      studio.edit()
      if (lost) { await between.over(); await studio.arrival.cover() }
      await studio.openStart()
      void studio.arrival.done()
    },
    pause: (on) => studio.pause(on),
    place: () => studio.session?.scene.name ?? '',
    moment: () => (studio.tale ? (studio.tale.fighting ? 'fight' : studio.tale.talk || studio.tale.asking || studio.tale.showing || studio.curtain?.dark || studio.dreams.holds ? 'talk' : 'walk') : studio.session?.snapshot.state.encounter?.winner === null ? 'fight' : 'walk'),
    say: (text, bad) => studio.say(text, bad),
  }
}
