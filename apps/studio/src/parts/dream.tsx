/** @jsxImportSource @fukuro/game */
// What goes by behind closed eyes while the party sleeps. On the way into sleep people see tunnels, spirals and honeycombs: plane waves in the part of the brain that sees,
// which the eye takes for rings and rays. This does the same: plain waves over the logarithm of the distance and the angle.
import { definePart } from '@fukuro/game'
import { useEffect, useRef } from '@fukuro/game/react'

const CORNERS = 'attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }'
const PATTERN = `
precision highp float;
uniform vec2 size; uniform float time; uniform float share; uniform float seed; uniform vec3 one; uniform vec3 two; uniform vec3 three;
float ridge(float wave) { return smoothstep(0.15, 1.0, wave); }
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - size) / size.y;
  float wide = size.x / size.y;
  // It comes in from one side, goes across, and leaves on the other.
  vec2 middle = vec2(mix(-wide * 0.75, wide * 0.75, share), 0.32 * sin(share * 4.4 + seed));
  vec2 q = p - middle;
  // Nothing behind closed eyes has a straight edge.
  q += 0.13 * vec2(sin(q.y * 2.3 + time * 0.55 + seed), sin(q.x * 2.1 - time * 0.45 + seed * 1.7));
  q += 0.05 * vec2(sin(q.y * 5.1 - time * 0.7), sin(q.x * 4.7 + time * 0.6));
  float far = length(q);
  float ring = log(far + 0.02);
  // Whole numbers of arms, or there would be a seam where the circle closes.
  float around = atan(q.y, q.x);
  float inward = time * 0.9;
  float comb = (cos(12.0 * ring + inward * 1.6) + cos(6.0 * ring + 10.0 * around + inward * 0.8) + cos(6.0 * ring - 10.0 * around + inward * 0.8)) / 3.0;
  float spiral = cos(7.0 * ring + 5.0 * around + inward * 1.3 + 0.7 * sin(ring * 3.0 - time * 0.4));
  float turn = smoothstep(0.25, 0.75, share + 0.16 * sin(far * 2.0 + seed));
  float light = mix(ridge(comb * 1.25), ridge(spiral) * 0.8, turn);
  // Clouds of light, without a shape.
  float cloud = 0.5 + 0.5 * sin(p.x * 1.4 + time * 0.31 + seed + 1.3 * sin(p.y * 1.7 - time * 0.23));
  float hue = 0.5 + 0.5 * sin(ring * 1.7 - time * 0.5 + around + seed);
  vec3 color = mix(mix(one, two, hue), three, cloud * cloud * 0.75);
  // The middle stays dark, where the waves would be finer than a pixel, and it fades to the sides.
  float veil = smoothstep(0.03, 0.3, far) * smoothstep(2.1, 0.35, far);
  float comes = smoothstep(0.0, 0.22, share) * smoothstep(1.0, 0.76, share);
  vec3 seen = color * (light * veil * 0.85 + cloud * 0.07 + exp(-far * 2.2) * 0.12) * comes;
  // A grain too fine to see, so that the dark shows no steps.
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor = vec4(seen + grain / 200.0, 1.0);
}`
/** So many pixels across at most. It is soft anyway, and weak graphics chips have it easy. */
const WIDEST = 640
/** Pictures a second. */
const PACE = 30
const partsOf = (color: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number]

/** Draws the pattern into the element. Null: this browser cannot, and it stays dark. */
function paint(into: HTMLElement, colors: readonly string[], seed: number): { draw(time: number, share: number): void; stop(): void } | null {
  const canvas = into.ownerDocument.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' })
  if (!gl) return null
  const stop = () => { canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext() }
  const program = gl.createProgram()!
  for (const [kind, text] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, PATTERN]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return (stop(), null)
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  const place = (name: string) => gl.getUniformLocation(program, name)
  const [size, time, share] = [place('size'), place('time'), place('share')]
  gl.uniform1f(place('seed'), seed)
  for (const [i, name] of ['one', 'two', 'three'].entries()) gl.uniform3fv(place(name), partsOf(colors[i % colors.length]!))
  into.append(canvas)
  return {
    draw(now, gone) {
      const small = Math.min(1, WIDEST / Math.max(1, into.clientWidth))
      const [wide, high] = [Math.max(1, Math.round(into.clientWidth * small)), Math.max(1, Math.round(into.clientHeight * small))]
      if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high]
      gl.viewport(0, 0, wide, high)
      gl.uniform2f(size, wide, high)
      gl.uniform1f(time, now)
      gl.uniform1f(share, gone)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    stop,
  }
}

export default definePart({
  id: 'dream',
  doc: 'What goes by in the dark while the party sleeps.',
  show({ data: { dream }, every }) {
    const ref = useRef<HTMLDivElement>(null)
    const { id, phase, seconds, colors } = dream ?? { id: 0, phase: 'closing', seconds: 0, colors: [] }
    const begun = phase !== 'closing' && seconds > 0
    const names = colors.join()
    useEffect(() => {
      if (!begun || !ref.current) return
      const picture = paint(ref.current, names.split(','), (id * 2.4) % 6.28)
      if (!picture) return
      // Whoever wants less motion gets the same light, and it stays where it is.
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      let [gone, drawn] = [0, -1]
      const halt = every((dt) => {
        gone += dt
        if (gone - drawn < 1 / PACE - 0.004) return
        drawn = gone
        const share = Math.min(1, gone / seconds)
        picture.draw(still ? 0 : gone, still ? 0.5 : share)
      })
      return () => { halt(); picture.stop() }
    }, [begun, id, seconds, names, every])
    return <div ref={ref} className="g-dream-pattern" aria-hidden="true" />
  },
})
