// Saving and loading: slots with a name, the quick one, the automatic one, and files.
import { Plank, Row } from '@fukuro/ui'
import { useRef, useState } from 'react'
import { download } from '../../studio/src/storage.ts'
import type { SaveInfo } from '../wire.ts'
import { Sheet } from './Sheet.tsx'
import { when, type Shown } from './Screens.tsx'

export function Saves({ studio, player, around, game }: Shown) {
  const [name, setName] = useState(() => studio.session?.scene.name ?? '')
  const [open, setOpen] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const { lasting } = around.facts
  const asFile = async ({ slot, name }: SaveInfo) => {
    const text = await around.link.ask<string>({ do: 'saves.read', slot })
    download(`${game.id} ${name}.json`, studio.completeSave(text))
  }
  return (
    <Sheet key="saves" studio={studio} name="saves" title={player.playing ? 'Save and load' : 'Load'} wide={48} onBack={() => player.back()}>
      {player.playing && (
        <form className="g-save-form" onSubmit={(event) => { event.preventDefault(); if (name.trim()) player.save(name) }}>
          <input type="text" className="g-write" aria-label="Name of the save" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          <Plank data-first="" data-deed="Save" disabled={!name.trim()} onClick={() => player.save(name)}>Save</Plank>
        </form>
      )}
      <div className="g-menu-rows">
        {player.saves.length === 0 && <p className="g-soft">Nothing saved yet.</p>}
        {player.saves.map((save, i) => (
          <div key={save.slot} className="g-save" data-open={open === save.slot || undefined}>
            <Row data-first={!player.playing && i === 0 ? '' : undefined} data-deed="Load" disabled={player.busy} onClick={() => player.loadSafely(save.slot)}>
              <span className="words"><b>{save.name}</b>{save.name !== save.place && <small>{save.place}</small>}</span><small className="when">{when(save.at)}</small>
            </Row>
            <button type="button" className="btn" data-deed="More" aria-expanded={open === save.slot} aria-label={`More for ${save.name}`} title="More" onClick={() => setOpen(open === save.slot ? null : save.slot)}>…</button>
            {open === save.slot && (
              <div className="g-acts">
                <button type="button" className="btn" onClick={() => void asFile(save).catch((error: Error) => studio.say(error.message, true))}>Keep as a file</button>
                {save.older && <button type="button" className="btn" title="How it was before the update of the game" onClick={() => player.loadSafely(save.slot, true)}>Load the copy from version {save.older}</button>}
                <button type="button" className="btn" onClick={() => player.drop(save)}>Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="g-from-file">
        <button type="button" className="btn" data-first={!player.playing && player.saves.length === 0 ? '' : undefined} onClick={() => file.current!.click()}>From a file</button>
        <input ref={file} type="file" accept=".json,application/json" hidden data-ui-skip aria-label="A saved game" onChange={(event) => { const [it] = event.target.files ?? []; event.target.value = ''; if (it) void it.text().then((text) => player.bringIn(text)) }} />
        <p className="g-soft">{lasting === 'no' ? 'This browser keeps nothing here. Keep your saves as files, or they are gone when the page closes.' : lasting === 'maybe' ? 'The saves lie in this browser. It may throw them away when it needs room, so keep important ones as a file.' : 'The saves lie in this browser, on this device only. A file takes one along to another device.'}</p>
      </div>
    </Sheet>
  )
}
