// What is wrong with the scene that is being built, or with any scene. A click leads there.
import { useState } from 'react'
import type { FileProblems } from '../review.ts'
import type { SceneProblem } from '../scene-check.ts'
import { nameIn } from '../scene-file.ts'
import { content, type Studio } from '../studio.ts'

export const faultsIn = (problems: readonly SceneProblem[] | null) => (problems ?? []).filter((it) => it.severity === 'fault').length

function List({ problems, onShow }: { problems: readonly SceneProblem[]; onShow: (where: string) => void }) {
  return (
    <ul className="grid gap-1.5">
      {problems.map((it, i) => (
        <li key={i} className={`rounded border-l-4 bg-ground/60 px-2.5 py-1.5 ${it.severity === 'fault' ? 'border-blood' : 'border-[#d9b45f]'}`}>
          {it.where ? <button className="text-left underline decoration-line underline-offset-4 hover:decoration-jade" onClick={() => onShow(it.where)}>{it.text}</button> : it.text}
        </li>
      ))}
    </ul>
  )
}
export function Problems({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { problems } = studio.review
  const [all, setAll] = useState<FileProblems[] | string | null>(null)
  const checkAll = async () => {
    setAll('Looking …')
    setAll(await studio.review.all(studio.scenes, content, (done, of) => setAll(`Looking at scene ${done + 1} of ${of} …`)))
  }
  return (
    <section aria-label="Problems" className="panel absolute bottom-16 left-1/2 z-10 grid max-h-[45vh] w-[min(620px,calc(100vw-16px))] -translate-x-1/2 content-start gap-2 overflow-y-auto p-3 lg:bottom-2">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Problems</h2>
        <button className="btn" onClick={() => void checkAll()} title="As they are saved">Check all scenes</button><button className="btn" onClick={onClose}>Close</button></div>
      {problems === null ? <p className="text-dim">Looking …</p> : problems.length === 0 ? <p className="text-dim">This scene is fine.</p> : <List problems={problems} onShow={(where) => studio.show(where)} />}
      {problems?.some((it) => it.severity === 'hint') && <p className="text-sm text-dim">Red: this does not work. Yellow: perhaps you mean it that way.</p>}
      {typeof all === 'string' && <p role="status">{all}</p>}
      {Array.isArray(all) && <h3 className="mt-2 text-lg font-bold">All scenes</h3>}
      {Array.isArray(all) && all.length === 0 && <p className="text-dim">All {Object.keys(studio.scenes).length} are fine.</p>}
      {Array.isArray(all) && all.map(({ file, problems }) => (
        <details key={file} open={faultsIn(problems) > 0}>
          <summary className="font-bold">{nameIn(studio.scenes[file] ?? '') || file} <span className="text-dim">({problems.length})</span></summary>
          <div className="py-1"><List problems={problems} onShow={(where) => { if (studio.editor.file === file) return studio.show(where); if (studio.editor.dirty) return studio.say('Save this scene first, then the other one can be opened.', true); void studio.openScene(file).then(() => studio.show(where)) }} /></div>
        </details>
      ))}
    </section>
  )
}
