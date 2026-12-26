// A look: a shader for the finished picture. It works in the last step that is drawn anyway, so it needs no pass of its own.
import type { Node } from 'three/webgpu'

/** The finished picture, for a look. Colors are those of the screen, from 0 to 1. */
export interface Picture {
  /** This pixel, with soft corners, glow and dark edges, unless the look is `plain`. */
  color: Node<'vec3'>
  /** The drawn picture at another place, without those additions. Every call is one more reading of a texture. */
  at(uv: Node<'vec2'>): Node<'vec3'>
  /** How far away what is there is from the camera, in squares. Cheap, but a reading too. */
  depth(uv: Node<'vec2'>): Node<'float'>
  /** Where this pixel is: 0 to 1. */
  uv: Node<'vec2'>
  /** The size of one pixel in `uv`. Lines keep their width with any number of pixels drawn. */
  pixel: Node<'vec2'>
  /** Seconds. */
  time: Node<'float'>
}
export interface PictureLook {
  name: string
  doc: string
  /** Leaves out soft corners, glow and dark edges. A look that draws its own shadows saves their passes. */
  plain?: boolean
  /** Called once, when the shader is built. Not for every picture. */
  paint(picture: Picture): Node<'vec3'>
}
