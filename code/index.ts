// What the example game of the engine brings along in code. A game of your own has the same file in its folder.
import { defineCode } from '@fukuro/game'
import { firePillar } from './assets/fire-pillar.ts'
import { DUEL } from './fights/duel.ts'
import { FRIENDSHIP } from './lines/friendship.ts'
import { OLD_FILM } from './looks/old-film.ts'
import { BOSS_BAR, STYLE as BAR_STYLE } from './panels/boss-bar.tsx'
import { CREDITS, STYLE as CREDITS_STYLE } from './screens/credits.tsx'
import { STYLE as TITLE_STYLE, TITLE } from './screens/title.tsx'
import { DRAFTY_HOUSE } from './shows/drafty-house.ts'
import { fireShow } from './shows/fire-show.ts'
import { SONG } from './shows/score.ts'
import { SLOW_TURN } from './shows/slow-turn.ts'

export default defineCode((engine) => ({
  assets: [firePillar],
  shows: [fireShow(engine), SLOW_TURN, DRAFTY_HOUSE],
  looks: [OLD_FILM],
  fights: [DUEL],
  panels: [BOSS_BAR],
  screens: [TITLE, CREDITS],
  lines: [FRIENDSHIP],
  tempos: { bossdark: { bpm: SONG.bpm, first: SONG.drop } },
  css: BAR_STYLE + TITLE_STYLE + CREDITS_STYLE,
}))
