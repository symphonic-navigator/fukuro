// Lists of tracks as YAML files, one list per file.
import { MusicListSchema, type MusicList } from '@fukuro/crpg'
import { parse, stringify } from 'yaml'

/** "Heavy Song (Live)" is called "heavy-song-live". */
export const trackName = (title: string): string => title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
/** Lists that cannot be read are left out, and `problems` says why. */
export function readLists(files: Readonly<Record<string, string>>): { lists: Record<string, MusicList>; problems: string[] } {
  const [lists, problems]: [Record<string, MusicList>, string[]] = [{}, []]
  for (const [name, text] of Object.entries(files)) {
    try {
      const read = MusicListSchema.safeParse(parse(text))
      if (read.success) lists[name] = read.data
      else problems.push(...read.error.issues.map((issue) => `${name}.yaml: ${issue.path.join('.') || 'the file'}: ${issue.message}`))
    } catch (error) {
      problems.push(`${name}.yaml: this is not valid YAML: ${(error as Error).message.split('\n')[0]}`)
    }
  }
  return { lists, problems }
}
export const writeList = (list: MusicList): string => stringify(list)
