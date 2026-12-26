// Saving and loading: slots with a name, the quick one, the automatic one, and files.
import { useRef, useState } from 'react'
import { download } from '../../studio/src/storage.ts'
import type { SaveInfo } from '../wire.ts'
import { Sheet } from './Sheet.tsx'
import { when, type Shown } from './Screens.tsx'

export function Saves({ studio, player, around, game }: Shown) {
  const [name, setName] = useState(() => studio.session?.scene.name ?? '')
  const file = useRef<HTMLInputElement>(null)
  const { lasting } = around.facts
  const asFile = async ({ slot, name }: SaveInfo) => {
    const text = await around.link.ask<string>({ do: 'saves.read', slot })
    download(`${game.id} ${name}.json`, studio.completeSave(text))
  }
  return (
    <Sheet key="saves" studio={studio} name="saves" title={player.playing ? 'Save and load' : 'Load'} onBack={() => player.back()}>
      {player.playing && (
        <form className="save-form" onSubmit={(event) => { event.preventDefault(); player.save(name) }}>
          <input className="field" aria-label="Name of the save" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn btn-main" data-first disabled={!name.trim()}>Save</button>
        </form>
      )}
      {player.saves.length === 0 && <p className="text-dim">Nothing saved yet.</p>}
      <ul className="saves">
        {player.saves.map((save) => (
          <li key={save.slot}>
            <button className="btn save" disabled={player.busy} onClick={() => player.loadSafely(save.slot)}><b>{save.name}</b><small>{save.name === save.place ? '' : `${save.place}, `}{when(save.at)}</small></button>
            <details>
              <summary className="btn" aria-label={`More for ${save.name}`}>…</summary>
              <div>
                <button className="btn" onClick={() => void asFile(save).catch((error: Error) => studio.say(error.message, true))}>Keep as a file</button>
                {save.older && <button className="btn" title="How it was before the update of the game" onClick={() => player.loadSafely(save.slot, true)}>Load the copy from version {save.older}</button>}
                <button className="btn" onClick={() => player.drop(save)}>Delete</button>
              </div>
            </details>
          </li>
        ))}
      </ul>
      <div className="from-file">
        <button className="btn" onClick={() => file.current!.click()}>From a file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden data-ui-skip aria-label="A saved game" onChange={(event) => { const [it] = event.target.files ?? []; event.target.value = ''; if (it) void it.text().then((text) => player.bringIn(text)) }} />
        <p className="text-dim">{lasting === 'no' ? 'This browser keeps nothing here. Keep your saves as files, or they are gone when the page closes.' : lasting === 'maybe' ? 'The saves lie in this browser. It may throw them away when it needs room, so keep important ones as a file.' : 'The saves lie in this browser, on this device only. A file takes one along to another device.'}</p>
      </div>
    </Sheet>
  )
}
