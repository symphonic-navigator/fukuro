// The facts about an ability, on a card.
import type { Ability } from '@fukuro/crpg'
import type { GameState } from '@fukuro/rules'
import { Facts } from '@fukuro/game/ui'
import type { ReactNode } from 'react'
import { sheetOfAbility } from '../gui/facts.ts'
import { content } from '../studio.ts'

export const AbilityFacts = ({ ability, state, id, children }: { ability: Ability; state: GameState; id: string; children?: ReactNode }) => <Facts of={sheetOfAbility(ability, state, content, id)}>{children}</Facts>
