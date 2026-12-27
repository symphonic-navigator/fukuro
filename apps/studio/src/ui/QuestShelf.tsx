// The list of all quests, story by story, and the way to begin a new one.
import { useMemo, useState } from 'react'
import { find } from '../find.ts'
import type { OpenFiles } from '../open-files.ts'
import { knownIn, newQuest, type Told } from '../quests.ts'
import { Pick } from './parts.tsx'

interface Row { id: string; name: string; words: string; path: string; steps: number; ends: number; planned: boolean }
const count = (it: unknown) => (Array.isArray(it) ? it.length : 0)
const some = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function QuestShelf({ files, told, onRead }: { files: OpenFiles; told: Readonly<Record<string, Told>>; /** The page is wanted, not the text. */ onRead(): void }) {
  const [words, setWords] = useState('')
  const [name, setName] = useState('')
  const [fault, setFault] = useState<string | null>(null)
  const stories = Object.keys(told)
  const own = files.file?.path.startsWith('stories/') ? files.file.path.split('/')[1]! : ''
  const [picked, setPicked] = useState('')
  const story = stories.includes(picked) ? picked : stories.includes(own) ? own : (stories[0] ?? '')
  const rows = useMemo(() => Object.entries(told).map(([story, { definitions }]) => ({
    story,
    quests: definitions.flatMap(({ data, source }): Row[] => {
      const it = data as Record<string, unknown> | null
      if (typeof it?.['id'] !== 'string' || !it['id'].startsWith('quest.') || !source) return []
      return [{ id: it['id'], name: String(it['name'] ?? it['id']), words: `${it['id']} ${it['summary'] ?? ''} ${story}`, path: `stories/${source.replaceAll('\\', '/')}`, steps: count(it['stages']), ends: count(it['outcomes']), planned: it['not-built-yet'] === true }]
    }),
  })), [told])
  const shown = rows.map((it) => ({ ...it, quests: words.trim() ? find(words, it.quests, 200) : it.quests })).filter((it) => it.quests.length > 0)
  const go = (row: Row) => { onRead(); void files.look(row.path, `id: ${row.id}`) }
  const begin = async () => {
    if (!name.trim()) return
    const { slug, id, text } = newQuest(name.trim(), knownIn(told[story]!))
    const taken = new Set([...(files.files ?? []).map((it) => it.path), ...files.unsaved])
    let path = `stories/${story}/${slug}.yaml`
    for (let n = 2; taken.has(path); n++) path = `stories/${story}/${slug}-${n}.yaml`
    const wrong = await files.begin(path, text)
    setFault(wrong)
    if (wrong) return
    setName('')
    onRead()
    void files.look(path, `id: ${id}`)
  }
  return (
    <>
      <input type="search" className="field flex-none" placeholder="Search the quests" aria-label="Search the quests" value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown.map(({ story, quests }) => (
          <section key={story} className="mb-3">
            <h3 className="mb-1 font-bold text-dim">{story}</h3>
            {quests.map((it) => (
              <button key={it.id} className={`block w-full rounded px-2 py-1 text-left hover:bg-raised ${files.file?.path === it.path ? 'bg-raised' : ''}`} title={it.path} onClick={() => go(it)}>
                <span className="block font-bold">{it.name}{files.unsaved.includes(it.path) && <span title="Not saved" className="text-blood"> •</span>}</span>
                <span className="text-sm text-dim">{some(it.steps, 'step')}, {some(it.ends, 'end')}{it.planned && ', only planned'}</span>
              </button>
            ))}
          </section>
        ))}
        {shown.length === 0 && <p className="text-dim">{words.trim() ? 'No quest is called that.' : stories.length > 0 ? 'No quests yet.' : 'This game has no story yet. A quest needs one to live in.'}</p>}
      </div>
      {files.canWrite && stories.length > 0 && (
        <form className="grid flex-none gap-1.5 border-t border-line pt-2" onSubmit={(e) => { e.preventDefault(); void begin() }}>
          <input className="field" aria-label="Name of a new quest" placeholder="Name of a new quest" value={name} onChange={(e) => { setName(e.target.value); setFault(null) }} />
          <div className="flex gap-1.5">{stories.length > 1 && <Pick label="In which story" value={story} options={stories.map((it) => ({ value: it, label: `in ${it}` }))} onPick={setPicked} />}<button className="btn btn-main flex-1" disabled={!name.trim()}>New quest</button></div>
          {fault && <p role="alert" className="text-sm text-blood">{fault}</p>}
        </form>
      )}
    </>
  )
}
