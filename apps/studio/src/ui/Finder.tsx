// Ctrl + K: everything by its name. Things to put down, what is in the scene, other scenes, and what the buttons do.
import { useEffect, useMemo, useState } from 'react'
import type { GameFile } from '../project.ts'
import { nameIn } from '../scene-file.ts'
import { catalog, content, isOwn, library, type Studio } from '../studio.ts'
import { partsOf } from '../blocks.ts'
import { thingsToPlace } from '../things.ts'
import { scenesToGo } from './blocks.tsx'
import { Chooser, type Entry } from './Chooser.tsx'

/** What the buttons do, by name. `open` shows one of the windows. */
export interface Command { name: string; keys?: string; act(): void }

export function Finder({ studio, commands, onClose }: { studio: Studio; commands: readonly Command[]; onClose: () => void }) {
  const { editor, scenes } = studio
  const [files, setFiles] = useState<readonly GameFile[]>(studio.files?.files ?? [])
  useEffect(() => { void studio.files?.load().then(setFiles) }, [])
  const entries = useMemo((): Entry[] => {
    const { scene } = editor
    return [
      ...commands.map(({ name, keys, act }) => ({ key: `do ${name}`, name, kind: keys ?? 'do this', act })),
      ...partsOf(scene, (key) => editor.prepared.state.creatures[editor.prepared.ids[key]!]!.name).map(({ where, name, kind }) => ({ key: `in ${where}`, name, kind: `${kind}, in this scene`, words: where, act: () => studio.show(where) })),
      ...Object.entries(scenes).filter(([file]) => file !== editor.file).map(([file, text]) => ({ key: `scene ${file}`, name: nameIn(text) || file, kind: 'open the scene', words: `scene ${file}`, act: () => void studio.go(file) })),
      ...thingsToPlace({ content, catalog, story: studio.storyOf(scene), level: 3, own: isOwn, scenes: scenesToGo(studio).map(({ value, label }) => ({ file: value, name: label })) }).map((it) => ({ key: `put ${it.key}`, name: it.name, kind: `put down${it.extra ? `, ${it.extra}` : ''}`, words: it.words, wish: it.wish, act: () => editor.use(it.tool) })),
      ...(studio.files ? Object.entries(library.folders) : []).flatMap(([story, { definitions }]) => definitions.flatMap(({ data }) => { const it = data as { id?: unknown; name?: unknown; summary?: unknown } | null; return typeof it?.id === 'string' && it.id.startsWith('quest.') ? [{ key: `quest ${story} ${it.id}`, name: String(it.name ?? it.id), kind: `quest in ${story}`, words: `quest ${it.id} ${it.summary ?? ''}`, act: () => studio.showQuests(it.id as string, story) }] : [] })),
      ...files.map(({ path }) => ({ key: `file ${path}`, name: path.slice(path.lastIndexOf('/') + 1), kind: `file in ${path.slice(0, Math.max(0, path.lastIndexOf('/'))) || 'the game'}`, words: path, act: () => void studio.files!.show(path) })),
    ]
  }, [files])
  return (
    <Chooser title="Find anything" placeholder="Find anything: a thing to put down, somebody in the scene, another scene, a command" entries={entries} onClose={onClose}>
      <p className="border-t border-line px-4 py-1.5 text-sm text-dim">↑ ↓ to walk, Enter to take, Escape to close</p>
    </Chooser>
  )
}
