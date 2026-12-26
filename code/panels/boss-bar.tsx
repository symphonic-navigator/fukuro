/** @jsxImportSource @fukuro/game */
// How much life the boss still has, large, for scenes in which somebody has the key "boss".
import { definePanel, personIn } from '@fukuro/game'

export const BOSS_BAR = definePanel({
  name: 'boss-bar',
  doc: 'The name and the life of whoever has the key "boss" in a scene.',
  place: 'top',
  during: 'fight',
  show({ game }) {
    const boss = personIn(game, 'boss')
    if (!boss?.up) return null
    return (
      <div className="boss-bar" role="meter" aria-label={boss.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(boss.health * 100)}>
        <b>{boss.name}</b>
        <i><span style={{ width: `${boss.health * 100}%` }} /></i>
      </div>
    )
  },
})
export const STYLE = `
.boss-bar { width: min(340px, 44vw); display: grid; justify-items: center; gap: 2px; color: var(--ui-ink); text-shadow: 0 1px 4px #000; pointer-events: none; }
.boss-bar b { font: 700 26px/1 var(--ui-title); }
.boss-bar i { width: 100%; height: 9px; background: #0009; border: 1px solid #000; clip-path: polygon(6px 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 6px 100%, 0 50%); }
.boss-bar span { display: block; height: 100%; background: linear-gradient(90deg, #7a0d10, #ff5a2a); transition: width .4s; }
`
