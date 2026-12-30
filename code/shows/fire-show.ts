// Fire to music. The bowls on the pillars burn while the fight goes on. Once the boss is worn down, the lights go out, the song
// holds its breath, and on the drop everything burns at once. From there on the jets play along, beat by beat.
import { defineShow, personIn, type Engine, type Take } from '@fukuro/game'
import { BOWL, FIRE_PILLAR } from '../assets/fire-pillar.ts'
import { Flames, flame, Sparks } from './flames.ts'
import { boom, whoosh } from './noises.ts'
import { JETS, LOOP, salvoOn, SONG, type Salvo } from './score.ts'

/** How high the jets burn behind the fight, and between it and the camera. */
const HIGH = 7.5
const LOW = 2
const soft = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x) }
/** Places along the walls, evenly spread, beginning at the upper left corner. */
export function rim([width, depth]: readonly [number, number], count: number, inset = 1.5): [number, number][] {
  const [w, d] = [width - 2 * inset, depth - 2 * inset]
  return Array.from({ length: count }, (_, i) => {
    let way = ((i + 0.5) / count) * 2 * (w + d)
    if (way < w) return [inset + way, inset]
    if ((way -= w) < d) return [width - inset, inset + way]
    if ((way -= d) < w) return [width - inset - way, depth - inset]
    return [inset, depth - inset - (way - w)]
  })
}

export const fireShow = (engine: Engine) => defineShow({
  name: 'fire-show',
  doc: 'Fire to music in the fight against a boss: bowls on pillars, a breath of darkness, then jets of flame on every beat.',
  params: {
    boss: { kind: 'who', doc: 'The boss', default: '' },
    share: { kind: 'share', name: 'Begins at', doc: 'Begins when so much life is left', default: 0.5 },
    track: { kind: 'music', doc: 'The song', default: 'bossdark' },
    camera: { kind: 'yes-no', doc: 'The camera looks at the boss while the song holds its breath', default: true },
    quiet: { kind: 'yes-no', doc: 'Only the bowls burn, without the song', default: false },
  },
  run(stage) {
    const { group, scene } = stage
    const [width, depth] = scene.size
    const bowls = scene.props.filter((it) => it.asset === FIRE_PILLAR).map(({ at: [x, z], scale }, i) => flame({ x, z, y: BOWL * scale, radius: 0.36 * scale, height: 1.25 * scale, hue: 'gold' }, i * 1.7))
    const jets = rim(scene.size, JETS).map(([x, z], i) => flame({ x, z, y: -0.3 }, i * 2.3))
    const column = flame({ x: width / 2, z: depth / 2, radius: 1.6, height: 9, hue: 'blood' }, 5)
    const fire = new Flames([...bowls, ...jets, column])
    const sparks = new Sparks(180)
    group.add(fire.object, sparks.object)
    // How many of them shine depends on the quality. The first one has to do alone.
    const lights = [stage.light('#ff7a1e', 34), stage.light('#ff3a20', 26), stage.light('#ff9a3a', 26)]
    lights[0]!.position.set(width / 2, 5, depth / 2)
    lights[1]!.position.set(width * 0.2, 3.5, depth * 0.25)
    lights[2]!.position.set(width * 0.8, 3.5, depth * 0.75)

    let song: Take | null = null
    let state: 'waiting' | 'burning' | 'singing' | 'over' = 'waiting'
    let dropped = false
    /** How much fire is in the air. The hall is lit by it. */
    let heat = 0
    const boss = () => personIn(stage.game, String(stage.with['boss']))
    const middle = () => stage.place(String(stage.with['boss'])) ?? { x: width / 2, y: depth / 2, height: 0 }

    const bang = (salvo: Salvo) => {
      // Low between the camera and the fight, high behind it, from wherever somebody looks.
      const angle = (stage.camera.now().rotation * Math.PI) / 180
      for (const i of salvo.jets) {
        const it = jets[i]!
        const near = ((it.x - width / 2) * Math.sin(angle) + (it.z - depth / 2) * Math.cos(angle)) / (Math.hypot(width, depth) / 2)
        it.height = HIGH + (LOW - HIGH) * soft((near + 0.35) / 0.8)
        it.radius = 0.5 + it.height * 0.08
        Object.assign(it, { age: 0, hold: salvo.hold, strength: salvo.strength })
        sparks.throw(it.x, 0.4, it.z, salvo.hold > 0.5 ? 6 : 2, 4 + it.height * 0.7)
      }
      heat = Math.max(heat, Math.min(1, salvo.jets.length / JETS) * salvo.strength)
    }
    const sound = (file: string, seconds: number, loud: number) => {
      if (engine.has(file)) stage.sound(file, { volume: loud })
      else if (stage.audio) whoosh(stage.audio, seconds, loud)
    }
    const sing = async () => {
      if (state === 'singing' || state === 'over') return
      state = 'singing'
      const take = await stage.music.take(String(stage.with['track']), { from: SONG.breath, loop: LOOP, tempo: { bpm: SONG.bpm, first: SONG.drop } })
      if (state !== 'singing') return take.stop()
      song = take
      stage.dim(0.06, 0.7)
      if (stage.with['camera'] !== true) return
      const { x, y } = middle()
      const { rotation } = stage.camera.now()
      void stage.camera.look({ at: [x, y], tilt: 24, zoom: 11, rotation: rotation + 14 }, 3)
    }
    const drop = () => {
      dropped = true
      stage.dim(0.3, 0.2)
      stage.flash('#ffffff', 0.96, 0.55)
      stage.shake(0.9, 0.7)
      const { x, y } = middle()
      Object.assign(column, { x, z: y, age: 0, hold: 1.4, strength: 1.3 })
      sound('pyro-big.mp3', 2.2, 1)
      if (stage.with['camera'] === true) void stage.camera.look({ at: [width / 2, depth / 2], tilt: 42, zoom: Math.max(width, depth) * 1.35 }, 1.2).then(() => stage.wait(1)).then(() => stage.camera.release())
    }
    const over = () => {
      if (state === 'over') return
      state = 'over'
      song?.stop()
      song = null
      stage.dim(1, 2.5)
      stage.camera.release()
    }

    stage.on('beat', ({ beat }) => {
      if (state !== 'singing' || !song) return
      if (!dropped) drop()
      const salvo = salvoOn(beat, boss()?.health ?? 1)
      if (!song.heard && stage.audio) boom(stage.audio, beat % 4 === 0 ? 0.9 : 0.55)
      if (!salvo) return
      bang(salvo)
      if (beat > 0) sound('pyro-jet.mp3', 0.5, 0.4)
      if (salvo.all && beat > 0) stage.shake(0.3, 0.25)
    })
    const look = () => {
      if (stage.with['quiet'] === true) return void (state = 'burning')
      const who = boss()
      if (who && !who.up) return over()
      if (state === 'waiting') state = 'burning'
      if (stage.preview || !who || who.health <= Number(stage.with['share'])) void sing()
    }
    stage.on('fight', look)
    stage.on('health', ({ who }) => { if (state !== 'waiting' && who.id === boss()?.id) look() })
    stage.on('peace', over)
    if (stage.preview) look()

    stage.every((dt) => {
      const pulse = song?.beat != null && song.beat >= 0 ? Math.exp(-4 * (song.beat % 1)) : 0
      const goal = state === 'singing' ? (dropped ? 0.75 + 0.55 * pulse : 0) : state === 'waiting' ? 0 : 0.95
      for (const it of bowls) {
        it.hue = state === 'singing' ? 'blood' : 'gold'
        it.steady += (goal - it.steady) * Math.min(1, dt * (goal > it.steady ? 12 : 4))
      }
      heat *= Math.exp(-dt * 3.2)
      const glow = bowls.length > 0 ? bowls[0]!.steady : 0
      lights[0]!.intensity = heat * 420 + glow * 26
      lights[1]!.intensity = heat * 160 + (state === 'singing' ? glow * 40 : glow * 12)
      lights[2]!.intensity = heat * 160 + glow * 14
      fire.draw(dt)
      sparks.draw(dt)
    })
  },
})
