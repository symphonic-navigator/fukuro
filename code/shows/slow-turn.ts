// The camera walks slowly around the middle of the scene. For titles and credits.
import { defineShow } from '@fukuro/game'

export const SLOW_TURN = defineShow({
  name: 'slow-turn',
  doc: 'The camera goes slowly around the middle of the scene.',
  params: {
    seconds: { kind: 'number', doc: 'Seconds for one time around', default: 90 },
    tilt: { kind: 'number', doc: 'How steep it looks down, in degrees', default: 22 },
    zoom: { kind: 'number', doc: 'How far away it is, in squares', default: 20 },
  },
  run(stage) {
    const [width, depth] = stage.scene.size
    const { tilt, zoom, seconds } = stage.with
    let { rotation } = stage.camera.now()
    stage.every((dt) => {
      rotation += (360 / Math.max(5, Number(seconds))) * dt
      void stage.camera.look({ at: [width / 2, depth / 2], rotation, tilt: Number(tilt), zoom: Number(zoom) })
    })
  },
})
