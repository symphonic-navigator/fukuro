// The questions of @fukuro/game/ui for windows that still know the Studio.
import { Choose as AnyChoose, Dial as AnyDial, PageHosts } from '@fukuro/game/ui'
import type { ComponentProps } from 'react'
import type { Studio } from '../studio.ts'
import { hostOf } from './PartPage.tsx'

export const Choose = ({ studio, ...rest }: { studio: Studio } & ComponentProps<typeof AnyChoose>) => <PageHosts value={hostOf(studio)}><AnyChoose {...rest} /></PageHosts>
export const Dial = ({ studio, ...rest }: { studio: Studio } & ComponentProps<typeof AnyDial>) => <PageHosts value={hostOf(studio)}><AnyDial {...rest} /></PageHosts>
