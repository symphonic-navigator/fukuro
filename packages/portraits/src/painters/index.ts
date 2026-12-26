import type { Painter } from '../painter.ts'
import { NANOGPT } from './nanogpt.ts'

/** The first one is used unless the player chooses another. */
export const PAINTERS: Painter[] = [NANOGPT]
