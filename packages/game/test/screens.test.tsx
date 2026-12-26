import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { Calls, Screens, type Screen } from '../src/index.ts'
import { GamePanels, ScreenView } from '../src/view.tsx'

const screen = (name: string): Screen => ({ name, doc: '', show: ({ screen: it }) => <p>{it.name} {it.can('quit') ? 'quit' : ''}</p> })
function open() {
  const seen: string[] = []
  const calls = new Calls((text) => seen.push(text))
  const screens = new Screens([screen('title'), screen('credits'), screen('thanks')], {
    can: (action) => action === 'new-game', do: (action) => seen.push(`do ${action}`), over: (name) => seen.push(`over ${name}`), every: () => () => {}, changed() {},
  }, calls)
  return { screens, seen, calls }
}
test('a screen leads to others and back, and the host hears when the last one is over', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { screens, seen } = open()
  expect(screens.open('intro')).toBe(false)
  expect(screens.open('title')).toBe(true)
  const title = screens.powers(screens.now!)
  title.go('credits')
  const credits = screens.powers(screens.now!)
  expect(screens.now?.name).toBe('credits')
  // It is not in front any more.
  title.do('new-game')
  credits.go('thanks')
  screens.powers(screens.now!).go('title')
  expect(screens.now?.name).toBe('title')
  title.do('new-game')
  title.do('fly')
  title.go('nowhere')
  title.done()
  expect(screens.now).toBeNull()
  expect(seen).toEqual(['do new-game', 'The screen "title" broke off: nothing here can do "fly"', 'The screen "title" broke off: there is no screen "nowhere"', 'over title'])
  vi.restoreAllMocks()
})
test('screens and panels come onto the page, panels only when it is their time', () => {
  const { screens, calls } = open()
  screens.open('credits')
  expect(renderToStaticMarkup(<ScreenView screens={screens} calls={calls} />)).toContain('<p>credits </p>')
  const game = { scene: 'Hall', mode: 'fight', round: 1, turn: null, hour: 1, day: 1, people: [], state: () => 3 } as const
  const page = renderToStaticMarkup(<GamePanels calls={calls} every={() => () => {}} change={() => null} game={game} panels={[
    { name: 'round', doc: '', place: 'top', show: ({ game: it }) => <b>Round {it.round}, {String(it.state('state.x'))}</b> },
    { name: 'walk', doc: '', place: 'left', during: 'calm', show: () => <b>walking</b> },
  ]} />)
  expect(page).toContain('<b>Round 1, 3</b>')
  expect(page).not.toContain('walking')
})
