// The page of potions: what the selected hero can use up on themselves. Which things those are: game/drinks.ts.
import type { Ability } from '@fukuro/crpg'
import type { Pages, Thing } from '@fukuro/game'
import { drinksOf } from '../game/drinks.ts'
import type { Studio } from '../studio.ts'
import { sheetOfAbility } from './facts.ts'
import { likeOf, sheetOfThing, thingOf } from './things.ts'

export function potionsOf({ desk: open, commander: orders }: Studio): Pages['potions'] {
  const [desk, commander] = [open!, orders!]
  const id = desk.selected!
  const { content, snapshot: { state } } = commander.session
  const all = drinksOf(commander, id)
  const itemOf = (a: Ability) => state.items[a.item!]!
  const baseOf = (a: Ability) => itemOf(a).base
  const isPotion = (a: Ability) => content.item(baseOf(a)).tags.includes('potion')
  const problemOf = (a: Ability) => (!desk.onTheRoad && commander.actor !== id ? 'it is not their turn' : a.problem)
  // The same sort keeps its name while one after the other is drunk, so the light stays on it.
  const rowOf = (a: Ability): Thing => thingOf(likeOf(itemOf(a)), content, { id: baseOf(a), kind: 'usable', count: a.left ?? 1, deed: isPotion(a) ? 'Drink it' : 'Use it', problem: problemOf(a) })
  const chapters = [{ title: 'Potions', of: all.filter(isPotion) }, { title: 'Also for yourself', of: all.filter((a) => !isPotion(a)) }].filter(({ of }) => of.length > 0)
  const first = chapters[0]?.of[0]
  const now = all.find((a) => baseOf(a) === desk.chosen) ?? first ?? null
  const strikes = now && !desk.onTheRoad && problemOf(now) === null ? commander.openingWords(commander.openingsOfUsing(now)) : null
  return {
    data: {
      chapters: chapters.map(({ title, of }) => ({ title, things: of.map(rowOf) })),
      now: now && baseOf(now),
      about: now && sheetOfThing(likeOf(itemOf(now)), content, null, sheetOfAbility(now, state, content, id).facts.filter((it) => it.name !== 'Left').map((it): [string, string] => [it.name, it.value])),
      costs: !now || desk.onTheRoad ? [] : ['Takes a standard action.', ...(strikes ? [`${strikes}.`] : [])],
    },
    orders: {
      use: (base) => {
        const it = all.find((a) => baseOf(a) === base)
        if (!it) return
        const problem = problemOf(it)
        if (problem) desk.complain(`Not possible: ${problem}.`)
        else desk.useThing(id, it)
      },
    },
  }
}
