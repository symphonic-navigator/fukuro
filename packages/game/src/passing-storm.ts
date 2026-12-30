// A storm that comes closer, stands over the party, and moves on. The ambient script that the engine brings: docs/cookbook/write-an-ambient-script.md
import { defineShow } from './contract.ts'

/** How close it is after so many seconds, 0 to 1: it comes, it goes, and then it leaves everybody in peace. */
export function closeness(seconds: number, crossing: number, pause: number): number {
  const at = seconds % (crossing + pause)
  return at < crossing ? Math.sin((Math.PI * at) / crossing) : 0
}
const mix = (far: number, near: number, close: number) => far + (near - far) * close

export const PASSING_STORM = defineShow({
  name: 'passing-storm',
  doc: 'A storm comes closer, stands over the party and moves on. The rain grows and fades with it.',
  live: true,
  params: {
    minutes: { kind: 'number', doc: 'How long it takes to pass', from: 0.5, to: 60, step: 0.5, unit: 'min', default: 6 },
    pause: { kind: 'number', doc: 'Until the next one comes', from: 0, to: 60, step: 0.5, unit: 'min', default: 3 },
    strength: { kind: 'share', doc: 'How strong it is', default: 1 },
    rain: { kind: 'sound', doc: 'The sound of the rain. Empty: none', default: 'rain' },
    indoors: { kind: 'sound', doc: 'What the rain sounds like under a roof. Empty: the same, but dull', default: '' },
    loud: { kind: 'share', doc: 'How loud the rain is when the storm is here', default: 0.8 },
  },
  async run(stage) {
    // Asked anew each time, so that whoever turns something hears it at once.
    const number = (name: string) => Number(stage.with[name])
    const crossing = () => Math.max(0.1, number('minutes')) * 60
    // Nobody waits minutes for the first thunder, and whoever tries it out wants to have it overhead.
    let seconds = crossing() * (stage.preview ? 0.4 : 0.2)
    const close = () => closeness(seconds, crossing(), Math.max(0, number('pause')) * 60)
    let raining = ''
    stage.every((dt) => {
      seconds += dt
      const [rain, indoors] = [String(stage.with['rain']), String(stage.with['indoors'])]
      if (raining && raining !== rain) stage.bed(raining, null)
      raining = rain
      if (rain) stage.bed(rain, { loud: number('loud') * mix(0.2, 1, close()), outside: indoors || true })
    })
    if (stage.preview) { await stage.wait(1, 3); stage.strike({ distance: 0.1, strength: number('strength') }) }
    for (;;) {
      await stage.wait(mix(30, 5, close()), mix(70, 18, close()))
      if (close() > 0.1) stage.strike({ distance: 1 - close() * mix(0.7, 1, Math.random()), strength: number('strength') * mix(0.5, 1, Math.random()) })
    }
  },
})
