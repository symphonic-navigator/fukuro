// The numbers of a creature, each with the parts it is made of. The hero's page in the book and the panels beside a fight show the same ones.
import { alignmentWord, currentActor, leaningShown, leanOf, look, mainWeapon, profile, skillRanks, type Content, type CountedPart, type GameState } from '@fukuro/rules'
import type { HeroLeaning } from '@fukuro/game'
import { signed } from '@fukuro/ui'

export { signed }
/** One number, as a player reads it. */
export interface Figure { key: string; name: string; value: string; /** What it is good for. */ text: string; parts: CountedPart[]; /** Stands small below the number. */ note?: string; /** Cannot be used: needs training. */ dim?: boolean }
export interface Numbers {
  dead: boolean; acting: boolean
  main: Figure[]; scores: Figure[]; skills: Figure[]
  effects: { name: string; text: string }[]; traits: { id: string; name: string; text: string }[]
  leanings: HeroLeaning[]
}
/** "Wizard, level 3", or "Level 3: Fighter 2, Rogue 1". */
export function levelWords(classes: string, level: number): string {
  if (level === 0) return 'No class'
  return classes.includes(',') ? `Level ${level}: ${classes}` : `${classes.replace(/ \d+$/, '')}, level ${level}`
}
const SAVES = [['Fortitude', 'fort', 'Against poison, illness and whatever wears down the body.'], ['Reflex', 'ref', 'Against fire, traps and falling stones.'], ['Will', 'will', 'Against fear, charms and whatever else reaches for the mind.']] as const
const SCORES = [['str', 'Strength', 'Blows with a weapon in the hand, climbing, swimming.'], ['dex', 'Dexterity', 'Bows, dodging, soft steps.'], ['con', 'Constitution', 'Hit points, and what a body can take.'], ['int', 'Intelligence', 'Knowledge, and how many skills somebody learns.'], ['wis', 'Wisdom', 'What somebody notices, and how firm their will is.'], ['cha', 'Charisma', 'How others listen, and what they can be talked into.']] as const

export function numbersOf(state: GameState, id: string, content: Content): Numbers {
  return look(state, content, (w) => {
    const creature = w.creature(id)
    const weapon = profile(w, id, mainWeapon(w, id))
    const query = { tags: weapon.tags, weapon: weapon.ref, ability: weapon.ability, strength: weapon.strength }
    const figure = (key: string, name: string, text: string, sum: { total: number; parts: CountedPart[] }, value = signed(sum.total)): Figure => ({ key, name, text, parts: sum.parts, value })
    const [hp, ac, damage, speed] = [w.stat(id, 'hp'), w.stat(id, 'ac'), w.stat(id, 'damage.weapon', query), w.stat(id, 'speed')]
    const [touch, flat] = [w.stat(id, 'ac', { tags: ['touch'] }), w.stat(id, 'ac', { tags: ['flat-footed'] })]
    return {
      dead: creature.dead, acting: Boolean(state.encounter) && currentActor(state.encounter!) === id,
      main: [
        figure('hp', 'Hit points', 'How much somebody can take. Whoever has none left falls.', hp, `${w.hp(id)}${creature.temporary ? ` +${creature.temporary}` : ''} / ${hp.total}`),
        figure('ac', 'Armor class', 'An attack has to roll at least this much to hit.', ac, String(ac.total)), figure('touch', 'Touch', 'Armor class against what only has to touch.', touch, String(touch.total)), figure('flat', 'Flat-footed', 'Armor class before one has noticed the attack.', flat, String(flat.total)),
        figure('attack', 'Attack', 'Is added to the die when striking with the weapon in the hand.', w.stat(id, 'attack', query)), figure('damage', 'Damage', 'What a hit takes away in hit points.', damage, `${weapon.dice}${damage.total ? signed(damage.total) : ''}`),
        ...SAVES.map(([name, key, text]) => figure(key, name, text, w.stat(id, `save.${key}`))),
        figure('initiative', 'Initiative', 'Is added to the die that says who goes first in a fight.', w.stat(id, 'initiative')), figure('speed', 'Speed', 'How far somebody gets with one move.', speed, `${speed.total} ft`),
      ],
      scores: SCORES.map(([key, name, text]) => { const sum = creature.scores[key] === null ? null : w.stat(id, `score.${key}`); return { key, name, text, value: sum ? String(sum.total) : '–', parts: sum?.parts ?? [], ...(sum ? { note: signed(Math.floor((sum.total - 10) / 2)) } : {}) } }),
      skills: content.ofKind('skill').map((s): Figure => { const untrained = s.untrained === false && skillRanks(w, id, s.id) === 0; const sum = w.stat(id, s.id); return { key: s.id, name: s.name, text: untrained ? 'Only for those who have learned it.' : s.text ?? '', value: untrained ? '–' : signed(sum.total), parts: untrained ? [] : sum.parts, dim: untrained } }).sort((a, b) => (a.name < b.name ? -1 : 1)),
      effects: Object.values(state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build').map((i) => content.feature(i.feature)).map(({ name, text }) => ({ name, text: text ?? '' })),
      traits: [...new Map(w.actives(id).filter((a) => a.owner === id && a.instance.source === 'build' && a.feature.text).map((a) => [a.feature.id, { id: a.feature.id, name: a.feature.name, text: a.feature.text! }])).values()],
      leanings: content.leanings.filter((l) => leaningShown(l, 'sheet')).map((l): HeroLeaning => {
        const { value, steps } = leanOf(creature, l)
        return {
          id: l.id, name: l.name, text: l.text ?? null, value, min: l.min, max: l.max, low: { name: l.low.name, color: l.low.color ?? null }, high: { name: l.high.name, color: l.high.color ?? null },
          steps: l.steps.map((it) => ({ name: it.name, from: it.from, on: steps.includes(it.id) })), alignment: alignmentWord(l, creature.alignment),
        }
      }),
    }
  })
}
