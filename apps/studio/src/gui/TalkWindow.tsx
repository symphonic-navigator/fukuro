// The window around the page "talk". The page itself: parts/talk.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { Frame, uiHeight } from '@fukuro/ui'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import TALK from '../parts/talk.tsx'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'
import { PartPage } from './PartPage.tsx'
import { Foot } from './parts.tsx'
import { momentOf, speakerOf } from './talk.ts'

export function TalkWindow({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { talk } = tale
  const ref = useRef<HTMLDivElement>(null)
  const moment = momentOf(tale)
  const [look, setLook] = useState<{ moment: string; option: string } | null>(null)
  // The camera keeps those who talk in what is left of the picture.
  useEffect(() => {
    const cover = () => studio.cover(0, 0, studio.leave ? 0 : 60, Math.min(uiHeight() * 0.62, (ref.current?.offsetHeight ?? 0) + 60))
    const watch = new ResizeObserver(cover)
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [studio])
  // Whoever walks here with a controller marks an option without a mouse.
  const { words } = studio.pad
  useEffect(() => {
    const marked = studio.pad.active ? document.querySelector<HTMLElement>('[data-option][data-pad-on]')?.dataset['option'] : undefined
    if (marked) setLook({ moment, option: marked })
  }, [words?.text, studio, moment])
  const picked = { chosen: look?.moment === moment ? look.option : null, choose: (option: string | null) => setLook(option === null ? null : { moment, option }) }
  const own = studio.parts.find((it) => it.id === 'talk')
  const page = (part: Part, instead?: ReactNode) => <PartPage studio={studio} id={studio.desk!.selected ?? ''} part={part} picked={picked} instead={instead} />
  const usual = page(TALK as unknown as Part)
  const name = speakerOf(tale)?.name
  return (
    <>
      <Frame kind="big" ref={ref} className="g-talk no-keys" role="region" aria-label={name ? `Talking with ${name}` : 'Conversation'}>
        {own ? page(own, usual) : usual}
        {talk && studio.files && <button type="button" className="g-source btn" tabIndex={-1} data-ui-skip title="The file with this conversation, at this place" onClick={() => studio.showStory(talk.view.dialogue, talk.view.node)}>Text</button>}
      </Frame>
      <Foot studio={studio} silent />
    </>
  )
}
