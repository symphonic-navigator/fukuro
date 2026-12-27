// Texts may speak of the hero of the player, whom the author does not know: <name>, and one of three forms, <she/he/they>.
import type { StoryContent } from './content.ts'
import { PRONOUNS, type Host, type Pronoun } from './host.ts'

export interface Known { name: string; pronoun: Pronoun }
/** Whom a text can speak of. Without a word in front it is the main character. */
export type People = { main: Known; speaker?: Known }

const PLACE = /<([^<>]*)>/g
const read = (inside: string): { of: 'main' | 'speaker'; what: string } => (inside.startsWith('speaker.') ? { of: 'speaker', what: inside.slice(8) } : { of: 'main', what: inside })

/** What cannot be filled in stays as it is; the validator reports it. */
export function fill(text: string, people: People): string {
  return text.replace(PLACE, (whole, inside: string) => {
    const { of, what } = read(inside)
    const who = people[of]
    if (!who) return whole
    if (what === 'name') return who.name
    const forms = what.split('/')
    return forms.length === PRONOUNS.length ? forms[PRONOUNS.indexOf(who.pronoun)]! : whole
  })
}
export const fillFor = (people: People) => (text: string): string => fill(text, people)

export function knownOf<W>(host: Host<W>, content: StoryContent, world: W, character: string): Known {
  const { name, pronoun } = host.person?.(world, character) ?? {}
  return { name: name ?? content.nameOf(character), pronoun: pronoun ?? 'they' }
}
/** Fills texts as they are read in this world. */
export function filler<W>(host: Host<W>, content: StoryContent, world: W, speaker?: string): (text: string) => string {
  // Nobody is looked up for texts without a gap.
  let people: People | undefined
  return (text) => (text.includes('<') ? fill(text, (people ??= { main: knownOf(host, content, world, host.party(world).main), ...(speaker === undefined ? {} : { speaker: knownOf(host, content, world, speaker) }) })) : text)
}

export interface Fault { code: 'unknown-placeholder' | 'no-speaker-placeholder'; message: string }
/** `speaker`: whether somebody is talking where this text is read. */
export function faultsOf(text: string, speaker: boolean): Fault[] {
  return [...text.matchAll(PLACE)].flatMap(([whole, inside = '']): Fault[] => {
    const { of, what } = read(inside)
    if (what !== 'name' && what.split('/').length !== PRONOUNS.length) return [{ code: 'unknown-placeholder', message: `"${whole}" cannot be filled in. Possible: <name>, or three forms for ${PRONOUNS.join(', ')}, such as <she/he/they> or <is/is/are>.` }]
    return of === 'speaker' && !speaker ? [{ code: 'no-speaker-placeholder', message: `Nobody talks here, so "${whole}" stays empty.` }] : []
  })
}
/** Does this text depend on who the hero is? */
export const varies = (text: string): boolean => [...text.matchAll(PLACE)].some(([whole]) => faultsOf(whole, true).length === 0)
