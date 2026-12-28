// Ready-made characters for every level, so that nobody has to fill in a sheet before the first fight.
import type { HeroSpec, ItemSpec } from '@fukuro/rules'

type Build = (level: number) => Omit<HeroSpec, 'name'>
const upTo = <T>(level: number, entries: [number, T][]): T[] => entries.filter(([at]) => at <= level).map(([, entry]) => entry)
/** Fills slots per spell level, in order, repeating the list if there are more slots than wishes. One of each cantrip will do. */
const prepare = (wishes: string[][], slots: number[]) => slots.flatMap((count, level) => Array.from({ length: level === 0 ? Math.min(count, wishes[0]!.length) : count }, (_, i) => ({ spell: `action.${wishes[level]![i % wishes[level]!.length]}`, level })))
/** Slots of a cleric or wizard, with one bonus slot each for a high ability and for domain or school. */
const fullCaster = (level: number): number[] => ({ 1: [3, 1], 2: [4, 2], 3: [4, 2, 1], 4: [4, 3, 2], 5: [4, 3, 2, 1] } as Record<number, number[]>)[Math.min(5, level)]!.map((n, i) => (i === 0 ? n : n + 2))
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
      raised: upTo(level, [[4, 'str']]),
      skills: { climb: level, intimidate: level, swim: level },
      equipment: [better(level, 'item.greatsword'), { item: level >= 4 ? 'item.full-plate' : level >= 2 ? 'item.breastplate' : 'item.chainmail' }, { item: 'item.shortbow' }],
    }),
  },
  'two-handed-fighter': {
    name: 'Haldor', about: 'Human fighter with the Two-Handed Fighter archetype and a greataxe. One blow, everything in it.',
    build: (level) => ({
      ancestry: 'ancestry.human', alignment: 'CG', freeScore: 'str', scores: { str: 17, dex: 12, con: 14, int: 8, wis: 12, cha: 10 },
      classes: [{ id: 'class.fighter', level, archetypes: ['archetype.two-handed-fighter'], choices: {
        'bonus-feat': upTo(level, [[1, 'feature.cleave'], [2, 'feature.improved-initiative'], [4, 'feature.weapon-specialization:item.greataxe']]),
        'weapon-training': upTo(level, [[5, 'feature.two-handed-training']]),
      } }],
      feats: upTo(level, [[1, 'feature.power-attack'], [1, 'feature.weapon-focus:item.greataxe'], [3, 'feature.iron-will'], [5, 'feature.toughness']]),
      raised: upTo(level, [[4, 'str']]),
      skills: { climb: level, survival: level },
      equipment: [better(level, 'item.greataxe'), { item: level >= 2 ? 'item.breastplate' : 'item.chainmail' }, { item: 'item.javelin' }, { item: 'item.potion-of-cure-light-wounds' }],
    }),
  },
  rogue: {
    name: 'Pell', about: 'Halfling rogue with a blade in each hand from level 3. Deadly beside a friend, in trouble alone.',
    build: (level) => ({
      ancestry: 'ancestry.halfling', alignment: 'CN', scores: { str: 12, dex: 17, con: 14, int: 12, wis: 10, cha: 10 },
      classes: [{ id: 'class.rogue', level, choices: { talent: upTo(level, [[2, 'feature.bleeding-attack'], [4, 'feature.slow-reactions']]) } }],
      feats: upTo(level, [[1, 'feature.weapon-finesse'], [3, 'feature.two-weapon-fighting'], [5, 'feature.improved-initiative']]),
      skills: { acrobatics: level, stealth: level, perception: level, 'escape-artist': level, bluff: level, 'disable-device': level, 'sleight-of-hand': level, 'sense-motive': level, climb: level },
      raised: upTo(level, [[4, 'dex']]),
      equipment: [
        better(level, 'item.short-sword'), ...(level >= 3 ? [{ item: 'item.short-sword', slot: 'off-hand' as const, masterwork: true }] : []),
        { item: level >= 2 ? 'item.chain-shirt' : 'item.studded-leather' }, { item: 'item.shortbow' }, { item: 'item.potion-of-cure-light-wounds' },
      ],
    }),
  },
  cleric: {
    name: 'Dagna', about: 'Dwarf cleric with hammer and shield. Heals, blesses, and burns the undead.',
    build: (level) => ({
      ancestry: 'ancestry.dwarf', alignment: 'LG', scores: { str: 14, dex: 10, con: 13, int: 8, wis: 15, cha: 15 },
      classes: [{ id: 'class.cleric', level, choices: { domain: ['feature.healing-domain', 'feature.war-domain'] } }],
      feats: upTo(level, [[1, 'feature.selective-channeling'], [3, 'feature.combat-casting'], [5, 'feature.toughness']]),
      raised: upTo(level, [[4, 'wis']]),
      skills: { heal: level },
      spells: { 'class.cleric': { prepared: prepare([['stabilize'], ['bless', 'shield-of-faith', 'divine-favor', 'command'], ['spiritual-weapon', 'hold-person', 'bulls-strength'], ['searing-light', 'prayer']], fullCaster(level)) } },
      equipment: [better(level, 'item.warhammer'), { item: 'item.heavy-shield' }, { item: level >= 3 ? 'item.breastplate' : 'item.scale-mail' }, { item: 'item.light-crossbow' }],
    }),
  },
  wizard: {
    name: 'Iselin', about: 'Human evoker. Fragile, but few things get up after a fireball.',
    build: (level) => ({
      ancestry: 'ancestry.human', alignment: 'N', freeScore: 'int', scores: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
      classes: [{ id: 'class.wizard', level, choices: { school: ['feature.evoker'], 'bonus-feat': upTo(level, [[5, 'feature.spell-focus:evocation']]) } }],
      feats: upTo(level, [[1, 'feature.improved-initiative'], [1, 'feature.dodge'], [3, 'feature.toughness'], [5, 'feature.combat-casting']]),
      raised: upTo(level, [[4, 'int']]),
      skills: { spellcraft: level, 'knowledge-arcana': level, 'knowledge-dungeoneering': level, 'knowledge-history': level, 'knowledge-planes': level, linguistics: level, perception: level },
      spells: { 'class.wizard': { known: upTo(level, [
        ...['magic-missile', 'mage-armor', 'sleep', 'burning-hands', 'shield', 'color-spray', 'enlarge-person'].map((s): [number, string] => [1, s]), [2, 'summon-monster-1'],
        [3, 'scorching-ray'], [3, 'web'], [3, 'mirror-image'], [4, 'invisibility'], [4, 'bulls-strength'], [5, 'fireball'], [5, 'haste'],
      ]).map((s) => `action.${s}`), prepared: prepare([['ray-of-frost', 'daze'], ['magic-missile', 'mage-armor', 'sleep', 'burning-hands', 'shield'], ['scorching-ray', 'web', 'mirror-image'], ['fireball', 'haste']], fullCaster(level)) } },
      equipment: [{ item: 'item.quarterstaff' }, { item: 'item.light-crossbow' }],
    }),
  },
}
export function hero(kind: string, level: number, name?: string): HeroSpec {
  const found = HEROES[kind]
  if (!found) throw new Error(`there is no ready-made hero "${kind}"; there are: ${Object.keys(HEROES).join(', ')}`)
  return { name: name ?? found.name, ...found.build(level) }
}
