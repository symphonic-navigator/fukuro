// Still pictures of figures in the light of the booth, to compare many: every body in every pose.
import { Group, PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu'
import { RESTING, type Mouth } from '@fukuro/body'
import { lightRoom } from './booth.ts'
import type { Catalog, PoseName } from './catalog.ts'
import { disposeAll } from './effects.ts'
import type { Look } from './view.ts'

export interface SheetCell {
  look: Look
  label?: string
  /** Idle unless said otherwise, at this time or this share of the pose. */
  pose?: PoseName
  t?: number
  /** Sits on something this high. */
  sit?: number
  /** Degrees; 0 looks into the camera. */
  turn?: number
  /** What the picture shows: the height of its middle and how much it is high, as shares of the figure. */
  middle?: number
  high?: number
  /** Looks straight into the face, wherever the pose has put it. `middle` does not count then; `turn` turns the head away. */
  face?: boolean
  /** How far the eyes are shut, 0 to 1. Without it: open. */
  lids?: number
  /** What the mouth does, as while speaking. */
  mouth?: Partial<Mouth>
  /** As if the figure were so many pixels high on the screen. Without it: as many as it has here. */
  pixels?: number
}
/** Gives a function that draws one cell, `high` pixels high. */
export async function sheetOf(catalog: Catalog, { high, wide, forceWebGL = false }: { high: number; wide: number; forceWebGL?: boolean }): Promise<(cell: SheetCell) => Promise<HTMLCanvasElement>> {
  const renderer = new WebGPURenderer({ antialias: true, forceWebGL })
  await renderer.init()
  const [scene, stand, camera] = [new Scene(), new Group(), new PerspectiveCamera(16, wide / high, 0.1, 40)]
  lightRoom(renderer, scene)
  renderer.setClearColor(0x2b2731, 1)
  renderer.setPixelRatio(1)
  renderer.setSize(wide, high, false)
  scene.add(stand)
  return async (cell) => {
    const asset = catalog.get(cell.look.asset, 'figure')
    if (!asset) throw new Error(`there is no figure "${cell.look.asset}"`)
    await asset.loading?.(cell.look)
    const figure = asset.build(cell.look)
    const share = cell.high ?? 1.18
    figure.seen?.(cell.pixels ?? high / share)
    figure.pose(cell.pose ?? 'idle', cell.t ?? 0.3, cell.sit === undefined ? undefined : { height: cell.sit, share: 1 })
    if (cell.mouth) figure.speak?.({ ...RESTING, ...cell.mouth }, 1)
    figure.object.traverse((child) => { child.userData['solid'] = 1; if (child.userData['paint']) child.userData['paint'].blink = cell.lids ?? 0 })
    stand.add(figure.object)
    stand.rotation.y = ((cell.turn ?? 0) * Math.PI) / 180
    const [tall, at] = [figure.height * share, figure.height * (cell.middle ?? 0.5)]
    camera.position.set(0, at + tall * 0.12, tall / 2 / Math.tan((camera.fov * Math.PI) / 360))
    camera.lookAt(0, at, 0)
    const head = cell.face ? figure.object.getObjectByName('Head') : undefined
    if (head) {
      stand.updateMatrixWorld(true)
      const front = new Vector3(0, 0, 1).transformDirection(head.matrixWorld)
      // The bone sits as high as the chin.
      const nose = head.getWorldPosition(new Vector3()).add(new Vector3(0, 0.055 * figure.height, 0))
      camera.position.copy(front.applyAxisAngle(new Vector3(0, 1, 0), (-(cell.turn ?? 0) * Math.PI) / 180)).multiplyScalar(camera.position.z).add(nose)
      camera.lookAt(nose)
    }
    renderer.render(scene, camera)
    const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: high })
    canvas.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
    stand.clear()
    disposeAll(figure.object)
    return canvas
  }
}
