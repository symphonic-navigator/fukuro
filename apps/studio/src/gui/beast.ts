// A creature of the bestiary, ready to be shown, and only what the party knows of it. The book and the window in the fight share it.
import { beastWord, challengeWord, hurtsIt, type BeastPage, type BeastPart as Known } from '@fukuro/crpg'
import type { Beast, BeastPart } from '@fukuro/game'
import type { Content, GameState } from '@fukuro/rules'

const skillOf = (content: Content) => (id: string) => content.skill(id)?.name ?? id
const words = (list: readonly string[]) => list.map((w, i) => (i ? w.replaceAll('-', ' ') : beastWord(w)))

function finderOf(state: GameState, content: Content, { study }: BeastPage, { roll }: Known): NonNullable<BeastPart['finder']> {
  const who = roll && state.creatures[roll.who]
  if (!who || !roll) return { who: null, words: `Nobody here is trained in ${study.skills.map(skillOf(content)).join(' or ')}.` }
  if (roll.die > 20) return { who: null, words: `Too hard for now: ${who.name} would need ${roll.die} on the die.` }
  return { who: roll.who, words: `${who.name} finds out with ${roll.die <= 1 ? 'any roll' : `${roll.die} or more`}, next time you meet.` }
}
/** Of an ability that its kin has too, the party may know this one and not the others. */
function someOf({ study, known }: BeastPage, step: Known['step']) {
  if (step !== 'nature' && step !== 'gifts') return []
  return [...study.gifts.filter((g) => g.nature === (step === 'nature')), ...(step === 'gifts' ? study.attacks.flatMap((a) => a.riders) : [])].filter((g) => known.features.has(g.id))
}
const told = ({ id, name, text }: { id: string; name: string; text: string }) => ({ id, name, text })
const made = new WeakMap<BeastPage, { state: GameState; beast: Beast }>()

export function beastOf(state: GameState, content: Content, page: BeastPage): Beast {
  const old = made.get(page)
  if (old?.state === state) return old.beast
  const { key, study: c, known, parts, place, fresh } = page
  const knows = (step: Known['step']) => parts.some((p) => p.step === step && p.how !== null)
  const kinds = c.subtypes.filter((t) => t !== 'extraplanar')
  const beast: Beast = {
    key, name: c.name, text: c.text, kind: `${beastWord(c.size)} ${c.type}${kinds.length > 0 ? `, ${kinds.join(', ')}` : ''}`, challenge: challengeWord(c.challenge),
    met: known.met, beaten: known.beaten, place, fresh,
    parts: parts.map((p) => ({ id: p.step, how: p.how, from: p.from, some: p.how ? [] : someOf(page, p.step).map(told), finder: p.how ? null : finderOf(state, content, page, p) })),
    defence: !knows('defence') ? null : { hp: c.hp, ac: c.ac, touch: c.touch, flat: c.flat, ...c.saves, cmd: c.cmd },
    nature: !knows('nature') ? null : {
      hurts: hurtsIt(c), reductions: c.reductions.map((r) => ({ but: words(r.bypass), amount: r.amount })), resists: c.resist.map((r) => ({ what: beastWord(r.type), amount: r.amount })), immune: words(c.immune),
      spellResistance: c.spellResistance, heals: c.fastHealing,
    },
    attack: !knows('attack') ? null : {
      attacks: c.attacks.map(({ name, count, bonus, dice, damage, crit: [from, times] }) => ({ name, count, bonus, dice, damage, crit: from < 20 || times > 2 ? `${from < 20 ? `${from}–20 ` : ''}×${times}` : '' })),
      speed: c.speed, initiative: c.initiative, scores: c.scores,
    },
    gifts: !knows('gifts') ? null : [...new Map([...c.attacks.flatMap((a) => a.riders), ...c.gifts].map((g) => [g.id, told(g)])).values()],
    trained: known.level < 4 ? null : c.trained.map((t) => ({ name: skillOf(content)(t.skill), bonus: t.bonus })),
  }
  made.set(page, { state, beast })
  return beast
}
