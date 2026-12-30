// Which line is recorded, which is missing, and which says something else by now. Derived from the stories, so it grows with them.
import { answersOf, linesOf, varies, type StoryContent } from '@fukuro/story'
import { z } from 'zod'

const Voice = z.strictObject({
  /** What the voice is called where it comes from: a speaker, or a voice of a service. */
  voice: z.string().optional(),
  /** Its ID there, for a program that makes recordings. */
  id: z.string().optional(),
  /** How it shall sound. */
  note: z.string().optional(),
})
/** The file `sounds/voices.yaml`: who speaks for whom. */
export const VoicesSchema = z.strictObject({
  /** Voices that speak for the hero of the player. Without any, what the hero says is read and not heard. */
  hero: z.record(z.string().regex(/^hero-[a-z]+$/, 'must look like hero-woman'), Voice.extend({ /** The pronoun of the heroes it speaks for, unless the player has chosen another voice. */ for: z.enum(['she', 'he', 'they']).optional() })).default({}),
  /** `narrator`, or a character. */
  cast: z.record(z.string().regex(/^(narrator|character\.[a-z0-9][a-z0-9-]*)$/, 'must look like character.some-name, or be narrator'), Voice).default({}),
})
export type Voices = z.infer<typeof VoicesSchema>
/** The file `sounds/spoken.yaml`, by recording: what it says, and which file that was. Written by `pnpm story recorded`. */
export const SpokenSchema = z.record(z.string(), z.strictObject({ text: z.string(), file: z.string() }))
export type SpokenNotes = z.infer<typeof SpokenSchema>

/** `changed`: there is a recording, but the text was another one then. */
export type VoiceState = 'recorded' | 'changed' | 'missing'
export interface VoiceLine {
  /** The recording without its ending: line-<ID>, or line-<ID>.<voice of the hero>. */
  recording: string
  id: string; story: string
  /** The dialogue, the remark or the contribution it stands in. */
  in: string
  /** `answer`: the player picks it. `remark`: said in passing. */
  kind: 'line' | 'answer' | 'remark'
  /** `narrator`, a character, or a voice of the hero. */
  speaker: string
  text: string; state: VoiceState
  /** Whether the recording lies here and can be played. */
  here: boolean
  /** What was said instead, if it is `changed`. */
  said?: string
  /** The text is another one for every hero, so that no recording fits. */
  varies: boolean
}
export interface VoiceSpeaker { speaker: string; name: string; voice: string | null; id: string | null; note: string | null; lines: number; recorded: number; changed: number; missing: number; /** Letters of what is changed or missing: what recording it costs. */ letters: number }
export interface VoiceInventory { speakers: VoiceSpeaker[]; lines: VoiceLine[] }

export interface VoiceSources { stories: readonly { name: string; content: StoryContent }[]; voices: Voices; spoken: SpokenNotes; /** By recording. */ here: (recording: string) => boolean }
/** Everything that somebody has to say, once for each voice of the hero. */
export function voiceInventory({ stories, voices, spoken, here }: VoiceSources): VoiceInventory {
  const heroes = Object.keys(voices.hero)
  const names = new Map<string, string>([['narrator', 'Narrator'], ['main', 'The hero'], ['speaker', 'Whoever goes first'], ...heroes.map((it) => [it, `The hero (${voices.hero[it]!.for ?? it.slice('hero-'.length)})`] as const)])
  // What the game says for all its stories, such as who steps in, is recorded once.
  const met = new Set<string>()
  const lines = stories.flatMap(({ name: story, content }) => {
    const all = [...linesOf(content).map((it) => ({ ...it, voice: it.voice ?? 'narrator' })), ...(heroes.length > 0 ? answersOf(content).map((it) => ({ ...it, voice: 'main', kind: 'answer' as const })) : [])]
    return all.flatMap(({ id, text, voice, kind, in: at }): VoiceLine[] => {
      if (at === 'settings' && met.has(id)) return []
      met.add(id)
      if (!names.has(voice)) names.set(voice, content.nameOf(voice))
      const byHero = (voice === 'main' || voice === 'speaker') && heroes.length > 0
      return (byHero ? heroes : [voice]).map((speaker) => {
        const recording = byHero ? recordingOf(id, speaker) : recordingOf(id)
        const [note, lies] = [Object.hasOwn(spoken, recording) ? spoken[recording]! : undefined, here(recording)]
        const state: VoiceState = note && note.text !== text ? 'changed' : note || lies ? 'recorded' : 'missing'
        return { recording, id, story, in: at, kind, speaker, text, state, here: lies, ...(state === 'changed' ? { said: note!.text } : {}), varies: varies(text) }
      })
    })
  })
  const known: Readonly<Record<string, z.infer<typeof Voice>>> = { ...voices.cast, ...voices.hero }
  const speakers = [...new Set(lines.map((it) => it.speaker))].map((speaker): VoiceSpeaker => {
    const own = lines.filter((it) => it.speaker === speaker)
    const count = (state: VoiceState) => own.filter((it) => it.state === state).length
    const { voice = null, id = null, note = null } = known[speaker] ?? {}
    return { speaker, name: names.get(speaker)!, voice, id, note, lines: own.length, recorded: count('recorded'), changed: count('changed'), missing: count('missing'), letters: own.filter((it) => it.state !== 'recorded').reduce((sum, it) => sum + it.text.length, 0) }
  })
  return { speakers: speakers.sort((a, b) => b.lines - a.lines), lines }
}
export const recordingOf = (id: string, heroVoice?: string): string => `line-${id}${heroVoice === undefined ? '' : `.${heroVoice}`}`

/**
 * The notes after somebody has recorded something. `files`: recording → a mark of the file that lies here now. Another file than the noted one says
 * what stands in the story now. `fits`: IDs of texts whose old recording is still right. What no story says any more is dropped.
 */
export function noteSpoken(lines: readonly VoiceLine[], before: SpokenNotes, files: Readonly<Record<string, string>>, fits: readonly string[] = []): SpokenNotes {
  return Object.fromEntries(lines.flatMap(({ recording, id, text }) => {
    const [note, file] = [before[recording], files[recording]]
    if (file !== undefined && note?.file !== file) return [[recording, { text, file }]]
    return note ? [[recording, fits.includes(id) ? { ...note, text } : note]] : []
  }).sort(([a], [b]) => (a! < b! ? -1 : 1)))
}

/** The voice in which somebody says what the hero says. Whoever has no pronoun at all, such as a hero nobody has made yet, gets the first one. `own`: what was chosen for them, `hero`: whether it is the hero of the player. */
export function heroVoiceOf(voices: Voices, { own, pronoun, hero }: { own: string | null; pronoun: string | undefined; hero: boolean }): string | null {
  if (own !== null && Object.hasOwn(voices.hero, own)) return own
  if (!hero) return null
  const all = Object.entries(voices.hero)
  return (pronoun === undefined ? all[0] : all.find(([, it]) => it.for === pronoun))?.[0] ?? null
}
