// What a movement can say about a body: a few parts, each with a few numbers. The numbers are those a person would use, degrees and centimeters.

export type Unit = '°' | 'cm' | ''
export interface Channel {
  /** Such as "right-hand.height". */
  key: string
  /** The word in the file. */
  word: string
  label: string
  unit: Unit
  least: number
  most: number
  /** Where it is when a movement says nothing about it. */
  usual: number
}
/** Something that not every body has. */
export type Extra = 'wings' | 'tail'
export const EXTRAS: readonly Extra[] = ['wings', 'tail']
export interface Part { id: PartId; name: string; extra?: Extra; channels: readonly Channel[] }
export type PartId = 'way' | 'hips' | 'chest' | 'head' | 'right-hand' | 'left-hand' | 'right-foot' | 'left-foot' | 'wings' | 'tail'

type Row = [word: string, label: string, unit: Unit, least: number, most: number, usual?: number]
const part = (id: PartId, name: string, rows: Row[], extra?: Extra): Part => ({
  id, name, ...(extra ? { extra } : {}), channels: rows.map(([word, label, unit, least, most, usual = 0]) => ({ key: `${id}.${word}`, word, label, unit, least, most, usual })),
})
/** Places of a hand are counted from the ground below the hips, for the plain woman of 1.70 m. The chest carries them along. Longer arms reach further. */
const HAND: Row[] = [
  ['outward', 'Outward', 'cm', -20, 70, 34], ['height', 'Height', 'cm', 60, 195, 96], ['forward', 'Forward', 'cm', -50, 70, 6],
  ['elbow-outward', 'Elbow outward', '', -1.2, 1.2, 0.4], ['elbow-up', 'Elbow up', '', -1.2, 1.2, -0.3], ['elbow-forward', 'Elbow forward', '', -1.2, 1.2, -1],
  ['bend', 'Wrist bend', '°', -70, 70], ['turn', 'Wrist turn', '°', -70, 70], ['tilt', 'Wrist tilt', '°', -70, 70],
]
/** Places of a foot are counted from where it stands. */
const FOOT: Row[] = [
  ['outward', 'Outward', 'cm', -35, 45], ['height', 'Height', 'cm', -2, 80], ['forward', 'Forward', 'cm', -70, 70],
  ['heel-lift', 'Heel lift', '°', -90, 90], ['toes-outward', 'Toes outward', '°', -70, 70], ['toe-bend', 'Toe bend', '°', -70, 70], ['knee-outward', 'Knee outward', '', -0.6, 1.8, 0.22],
]
export const PARTS: readonly Part[] = [
  part('way', 'Way', [['sideways', 'Sideways', 'cm', -150, 150], ['height', 'Height', 'cm', 0, 150], ['forward', 'Forward', 'cm', -200, 150], ['turn', 'Turn', '°', -2200, 2200]]),
  part('hips', 'Hips', [['sideways', 'Sideways', 'cm', -25, 25], ['height', 'Up and down', 'cm', -50, 15, -1.5], ['forward', 'Forward', 'cm', -30, 30], ['lean', 'Lean forward', '°', -70, 70], ['turn', 'Turn', '°', -70, 70], ['tilt', 'Tilt', '°', -70, 70]]),
  part('chest', 'Chest', [['lean', 'Lean forward', '°', -70, 70], ['turn', 'Turn', '°', -70, 70], ['tilt', 'Tilt', '°', -70, 70]]),
  part('head', 'Head', [['nod', 'Nod', '°', -70, 70], ['turn', 'Turn', '°', -70, 70], ['tilt', 'Tilt', '°', -70, 70]]),
  part('right-hand', 'Right hand', HAND), part('left-hand', 'Left hand', HAND), part('right-foot', 'Right foot', FOOT), part('left-foot', 'Left foot', FOOT),
  part('wings', 'Wings', [['beats', 'Beats a second', '', 0, 10, 1.6], ['reach', 'How far', '', 0, 1, 0.16]], 'wings'),
  part('tail', 'Tail', [['swing', 'Swing', '°', -80, 80], ['lift', 'Lift', '', -0.3, 1.6, 0.12], ['curl', 'Curl at the tip', '', -1, 1.2, 0.35]], 'tail'),
]
export const CHANNELS: ReadonlyMap<string, Channel & { part: PartId; extra?: Extra }> = new Map(PARTS.flatMap((it) => it.channels.map((channel) => [channel.key, { ...channel, part: it.id, ...(it.extra ? { extra: it.extra } : {}) }] as const)))
export const partOf = (id: string): Part | undefined => PARTS.find((it) => it.id === id)
