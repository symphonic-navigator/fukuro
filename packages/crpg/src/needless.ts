// Keys that turn up too late: what they are made for is open already.
import type { Content } from '@fukuro/rules'
import type { OtherScenes } from './check.ts'
import { waitsFor } from './run.ts'
import type { Scene } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** Whether nothing in the whole game has any use left for something that is made for one thing. A lock that was never shut proves nothing: the story may still lock it. Nor does a key whose lock nobody knows. */
export function isNeedless(world: Pick<StoryWorld, 'objects' | 'left' | 'scene'>, { scene, content }: { scene: Scene; content: Content }, item: string, others?: OtherScenes): boolean {
  if (!content.has(item) || content.item(item).fits !== 'one') return false
  let known = false
  /** False: something in there still waits for it, or may do so later. */
  const isThrough = ({ objects }: Scene, now: StoryWorld['objects']): boolean => {
    const begun: StoryWorld['objects'] = Object.fromEntries(objects.map((o) => [o.key, o.state]))
    return objects.every((object) => {
      if (object['key-item'] !== item && object['with-item']?.item !== item) return true
      known = true
      return waitsFor({ objects: begun }, object, item) && !waitsFor({ objects: { ...begun, ...now } }, object, item)
    })
  }
  if (!isThrough(scene, world.objects)) return false
  for (const file of others?.names ?? []) {
    if (file === world.scene || others!.within?.(file)) continue
    const there = others!.find(file)
    if (there && !isThrough(there, world.left[file]?.run.objects ?? {})) return false
  }
  return known
}
