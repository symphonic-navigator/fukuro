// Asks the graphics chip whether it is done with everything it was given so far.
import type { WebGPURenderer } from 'three/webgpu'

/** How long to wait between two questions, in milliseconds. */
const ASK = 1

export async function chipDone(renderer: WebGPURenderer): Promise<void> {
  const { device, gl } = renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<unknown> } }; gl?: WebGL2RenderingContext }
  if (device) return void (await device.queue.onSubmittedWorkDone())
  const sync = gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!gl || !sync) return
  gl.flush()
  // A lost chip answers with an error, and that ends the waiting too.
  do await new Promise((resolve) => setTimeout(resolve, ASK))
  while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED)
  gl.deleteSync(sync)
}
