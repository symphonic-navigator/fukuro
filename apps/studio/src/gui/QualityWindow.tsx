// The quality of the picture. It lies at the left, so that one sees what a change does. The page itself: parts/quality.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { useEffect } from 'react'
import QUALITY from '../parts/quality.tsx'
import type { Studio } from '../studio.ts'
import { PageWindow } from './PageWindow.tsx'
import { watchPace } from './quality.ts'

export function QualityWindow({ studio }: { studio: Studio }) {
  useEffect(() => watchPace(studio), [studio])
  return <PageWindow studio={studio} part={QUALITY as unknown as Part} name="quality" title="Quality" sub="Whatever you change counts at once." leave={() => studio.tuning?.leave()} />
}
