// The files sounds/voices.yaml and sounds/spoken.yaml: who speaks for whom, and what is recorded.
import { SpokenSchema, VoicesSchema, type SpokenNotes, type Voices } from '@fukuro/crpg'
import { parse, stringify } from 'yaml'
import type { z } from 'zod'

/** What makes no sense is left out and told. */
function read<S extends z.ZodType>(schema: S, text: string): { it: z.infer<S>; problems: string[] } {
  try {
    const { success, data, error } = schema.safeParse(parse(text) ?? {})
    return success ? { it: data, problems: [] } : { it: schema.parse({}), problems: error.issues.map((it) => `${it.path.join('.') || 'the file'}: ${it.code === 'invalid_key' ? it.issues[0]?.message ?? it.message : it.message}`) }
  } catch (error) {
    return { it: schema.parse({}), problems: [(error as Error).message.split('\n')[0]!] }
  }
}
export function readVoices(text: string): { voices: Voices; problems: string[] } { const { it, problems } = read(VoicesSchema, text); return { voices: it, problems } }
export function readSpoken(text: string): { spoken: SpokenNotes; problems: string[] } { const { it, problems } = read(SpokenSchema, text); return { spoken: it, problems } }
/** From below to above: whoever lies above has the last word about a voice. */
export const voicesOnTop = (layers: readonly Voices[]): Voices => ({ hero: Object.assign({}, ...layers.map((it) => it.hero)), cast: Object.assign({}, ...layers.map((it) => it.cast)) })
export const writeSpoken = (spoken: SpokenNotes): string => `# What is recorded, and what it says. Written by "pnpm story recorded", not by hand.\n${stringify(spoken, { lineWidth: 0 })}`
