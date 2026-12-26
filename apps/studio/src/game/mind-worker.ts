// Where enemies think while the picture goes on: gets the rules once, then one glance after the other.
import { serve, type Line } from '@fukuro/mind'
import { contentOf, type GameRules } from './rules.ts'

serve<GameRules>(self as unknown as Line, contentOf)
