// Ready-made characters for every level, so that nobody has to fill in a sheet before the first fight.
import type { HeroSpec, ItemSpec } from '@fukuro/rules'

type Build = (level: number) => Omit<HeroSpec, 'name'>
const upTo = <T>(level: number, entries: [number, T][]): T[] => entries.filter(([at]) => at <= level).map(([, entry]) => entry)
/** Fills slots per spell level, in order, repeating the list if there are more slots than wishes. */
const prepare = (wishes: string[][], slots: number[]) => slots.flatMap((count, level) => Array.from({ length: count }, (_, i) => ({ spell: `action.${wishes[level]![i % wishes[level]!.length]}`, level })))
const better = (level: number, item: string, more: Partial<ItemSpec> = {}): ItemSpec => ({ item, ...(level >= 3 ? { enhancement: 1 } : level >= 2 ? { masterwork: true } : {}), ...more })

export const HEROES: Record<string, { name: string; about: string; build: Build }> = {
  fighter: {
    name: 'Brana', about: 'Human fighter with a greatsword. Strong, armored, straightforward.',
    build: (level) => ({
      ancestry: 'ancestry.human', alignment: 'NG', freeScore: 'str', scores: { str: 16, dex: 13, con: 14, int: 10, wis: 12, cha: 8 },
      classes: [{ id: 'class.fighter', level, choices: {
        'bonus-feat': upTo(level, [[1, 'feature.cleave'], [2, 'feature.improved-initiative'], [4, 'feature.weapon-specialization:item.greatsword']]),
        'weapon-training': upTo(level, [[5, 'feature.weapon-training-heavy-blades']]),
      } }],
      feats: upTo(level, [[1, 'feature.power-attack'], [1, 'feature.weapon-focus:item.greatsword'], [3, 'feature.toughness'], [5, 'feature.dodge']]),
      skills: { climb: level, intimidate: level },
      equipment: [better(level, 'item.greatsword'), { item: level >= 4 ? 'item.full-plate' : level >= 2 ? 'item.breastplate' : 'item.chainmail' }, { item: 'item.shortbow' }],
    }),
  },
  wizard: {
    name: 'Iselin', about: 'Human evoker. Fragile, but few things get up after a fireball.',
    build: (level) => {
      const base = { 1: [3, 1], 2: [4, 2], 3: [4, 2, 1], 4: [4, 3, 2], 5: [4, 3, 2, 1] }[Math.min(5, level)]!
      // One bonus slot each for high Intelligence and for the school.
      const slots = base.map((n, i) => (i === 0 ? n : n + 2))
      return {
        ancestry: 'ancestry.human', alignment: 'N', freeScore: 'int', scores: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
        classes: [{ id: 'class.wizard', level, choices: { school: ['feature.evoker'], 'bonus-feat': upTo(level, [[5, 'feature.spell-focus:evocation']]) } }],
        feats: upTo(level, [[1, 'feature.improved-initiative'], [1, 'feature.dodge'], [3, 'feature.toughness']]),
        skills: { spellcraft: level },
        spells: { 'class.wizard': { prepared: prepare([['ray-of-frost'], ['magic-missile', 'mage-armor', 'sleep', 'burning-hands', 'shield'], ['scorching-ray', 'web'], ['fireball', 'haste']], slots) } },
        equipment: [{ item: 'item.quarterstaff' }, { item: 'item.light-crossbow' }],
      }
    },
  },
}
export function hero(kind: string, level: number, name?: string): HeroSpec {
  const found = HEROES[kind]
  if (!found) throw new Error(`there is no ready-made hero "${kind}"; there are: ${Object.keys(HEROES).join(', ')}`)
  return { name: name ?? found.name, ...found.build(level) }
}
