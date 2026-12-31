// How somebody looks, as plain data: what a save keeps, and what sliders change. Reading it forgives everything.

/** One thing that can be pushed from one end to the other. The key is the name of a shape in the body file, except for those in `OWN`. */
export interface Slider { key: string; name: string; least: number; most: number; /** Where it stands when nobody has touched it. */ usual: number; step: number; /** How far down data may go, if that is further than the slider. */ lowest?: number }
const slider = (key: string, name: string, least = -1, most = 1, usual = 0, step = 0.1): Slider => ({ key, name, least, most, usual, step })

/** 0 is the shape of the woman, 1 that of the man. Body and face have one each. Height is in centimeters, age in years. Freckles and make-up change no shape at all. Legs: how long they are for this body, 1 is as usual. Human ears: 0 smooths them away. */
export const OWN = ['build', 'faceBuild', 'height', 'legs', 'humanEars', 'age', 'freckles', 'bare'] as const
export const BODY: readonly Slider[] = [
  { ...slider('height', 'Height', 150, 210, 168, 1), lowest: 95 }, slider('build', 'Feminine to masculine', 0, 1, 0), slider('weight', 'Weight', -0.8, 1.9), slider('muscle', 'Muscles', -0.4, 2), slider('shoulders', 'Shoulders', -1, 1.6), slider('bust', 'Bust', -1, 2.4), slider('waist', 'Waist', -1.4, 1.4), slider('hips', 'Hips', -1, 1.9), slider('seat', 'Seat', -0.7, 1.8),
]
export const FACE: readonly { name: string; sliders: readonly Slider[] }[] = [
  { name: 'Years and skin', sliders: [slider('age', 'Age', 20, 80, 25, 1), slider('freckles', 'Freckles', 0, 1, 0), slider('bare', 'Less make-up', 0, 1, 0)] },
  { name: 'Shape', sliders: [slider('faceBuild', 'Feminine to masculine', 0, 1, 0), slider('faceWidth', 'Width', -1.3, 1.3), slider('faceLength', 'Length'), slider('cheekbones', 'Cheekbones', -1, 1.3), slider('cheeks', 'Cheeks', -1.3, 1.3), slider('lopsided', 'Lopsided')] },
  { name: 'Forehead', sliders: [slider('foreheadHeight', 'Height'), slider('foreheadRound', 'Roundness'), slider('temples', 'Temples'), slider('browRidge', 'Brow bone', -1, 1.3)] },
  { name: 'Jaw and chin', sliders: [slider('jawWidth', 'Jaw', -1.2, 1.4), slider('jawAngle', 'Corners of the jaw'), slider('chinLength', 'Chin length'), slider('chinForward', 'Chin forward'), slider('chinWidth', 'Chin width'), slider('doubleChin', 'Double chin', 0, 1.5)] },
  { name: 'Eyes', sliders: [slider('eyeSize', 'Size'), slider('eyeSpacing', 'Distance'), slider('eyeTilt', 'Tilt'), slider('eyeDepth', 'Depth'), slider('lids', 'Heavy lids', 0, 1, 0), slider('browHeight', 'Height of brows'), slider('browAngle', 'Angle of brows'), slider('browThick', 'Thickness of brows', -1, 1)] },
  { name: 'Nose', sliders: [slider('noseSize', 'Size', -1, 1.5), slider('noseLength', 'Length'), slider('noseWidth', 'Width', -1, 1.8), slider('noseBridge', 'Bridge', -1.2, 1.2), slider('noseHump', 'Hump'), slider('noseTip', 'Tip'), slider('noseCrooked', 'Crooked')] },
  { name: 'Mouth', sliders: [slider('mouthWidth', 'Width', -1, 1.3), slider('mouthHeight', 'Height'), slider('mouthForward', 'Forward'), slider('lips', 'Lips', -1, 1.3), slider('lowerLip', 'Lower lip'), slider('smile', 'Corners')] },
  { name: 'Ears', sliders: [slider('earSize', 'Size'), slider('earsOut', 'Standing off', -0.4), slider('elfEars', 'Pointed', 0, 1.3, 0)] },
]
/** What makes a people and not a person. No editor shows it, only data says it: a dwarf has short legs, and whoever has the ears of an animal has none of a human. */
export const QUIET: readonly Slider[] = [slider('legs', 'Length of the legs', 0.6, 1.2, 1), slider('humanEars', 'Ears of a human', 0, 1, 1)]
export const SLIDERS: readonly Slider[] = [...BODY, ...QUIET, ...FACE.flatMap((it) => it.sliders)]
const BY_KEY = new Map(SLIDERS.map((it) => [it.key, it]))

export type Start = 'woman' | 'man'
/** Every slider, always. */
export type Shape = Readonly<Record<string, number>>

/** Where everybody begins. */
export const startShape = (start: Start): Shape => ({ ...Object.fromEntries(SLIDERS.map((it) => [it.key, it.usual])), ...(start === 'man' ? { build: 1, faceBuild: 1, height: 182 } : {}) })

/** How much of old age somebody shows, from 0 to 1. Until about 30 nothing changes. */
export const agedBy = (years: number): number => Math.min(1, Math.max(0, (years - 28) / 50)) ** 1.15

const inside = ({ least, lowest = least, most, step }: Slider, value: number) => Math.min(most, Math.max(lowest, step === 1 ? Math.round(value) : Math.round(value * 100) / 100)) + 0
/** Takes over what it knows, keeps it within its limits, and leaves the rest as it was. */
export function withShape(shape: Shape, changes: Readonly<Record<string, unknown>>): Shape {
  const next: Record<string, number> = { ...shape }
  for (const [key, value] of Object.entries(changes)) {
    const known = BY_KEY.get(key)
    if (known && typeof value === 'number' && Number.isFinite(value)) next[key] = inside(known, value)
  }
  return next
}
/** A shape as one line that people can read and write: "height 172, weight 0.35". Only what differs from the start is in it. */
export function writeShape(shape: Shape, start: Start): string {
  const usual = startShape(start)
  return SLIDERS.filter(({ key }) => shape[key] !== undefined && shape[key] !== usual[key]).map(({ key }) => `${key} ${shape[key]}`).join(', ')
}
/** Reads such a line. What it does not know, it leaves out. */
export function readShape(text: unknown, start: Start): Shape {
  const parts = typeof text === 'string' ? [...text.matchAll(/([a-z]\w*)\s*[:=]?\s*(-?\d*\.?\d+)/gi)] : []
  return withShape(startShape(start), Object.fromEntries(parts.map(([, key, value]) => [key!, Number(value)])))
}

/** Faces to begin with, as wishes for the sliders of the face. */
export const FACES: Readonly<Record<Start, readonly { name: string; shape: Shape }[]>> = {
  woman: [
    { name: 'Classic', shape: {} },
    { name: 'Soft', shape: { cheeks: 0.8, jawWidth: -0.2, eyeSize: 0.55, noseLength: -0.6, noseTip: 0.5, noseBridge: -0.4, lips: 0.25, chinLength: -0.5, browHeight: 0.3 } },
    { name: 'Sharp', shape: { faceWidth: -0.4, cheekbones: 1, cheeks: -0.7, jawWidth: -0.5, chinLength: 0.4, eyeTilt: 0.9, browAngle: 0.8, noseBridge: 0.5, noseWidth: -0.4 } },
    { name: 'Noble', shape: { faceWidth: -0.5, noseLength: 0.6, noseBridge: 1, noseTip: -0.4, browHeight: 0.7, eyeSize: -0.25, mouthWidth: -0.35, chinForward: 0.4, cheekbones: 0.4 } },
    { name: 'Bold', shape: { eyeTilt: 0.9, eyeSize: 0.35, mouthWidth: 0.6, lips: 0.9, cheekbones: 0.9, jawWidth: 0.45, noseLength: 0.35, noseWidth: 0.2, browAngle: 0.4 } },
    { name: 'Round', shape: { faceWidth: 0.7, cheeks: 0.8, jawWidth: 0.15, chinLength: -0.5, eyeSpacing: 0.35, eyeSize: 0.3, noseWidth: 0.3, noseLength: -0.35, mouthWidth: -0.55, lips: 0.5, smile: 0.2 } },
    { name: 'Hawk', shape: { browThick: -0.4, faceWidth: -0.5, faceLength: 0.5, noseSize: 1, noseHump: 1, noseBridge: 0.7, noseTip: -0.8, noseWidth: -0.3, browRidge: 0.4, eyeDepth: 0.5, eyeSize: -0.3, cheeks: -0.8, cheekbones: 0.7, lips: -0.4, smile: -0.6, browAngle: 0.5 } },
    { name: 'Full', shape: { browThick: -0.2, noseWidth: 1.4, noseBridge: -0.8, noseSize: 0.3, lips: 1.2, lowerLip: 0.9, mouthForward: 0.8, mouthWidth: 0.5, foreheadRound: 0.9, foreheadHeight: 0.4, cheekbones: 0.7, eyeSize: 0.2, smile: -0.5, faceWidth: 0.1 } },
    { name: 'Moon', shape: { browThick: -0.6, faceWidth: 1, faceLength: -0.4, cheekbones: 1, cheeks: 0.5, noseBridge: -1.2, noseSize: -0.6, eyeDepth: -0.8, lids: 0.75, eyeTilt: 0.7, eyeSize: -0.6, eyeSpacing: 0.4, browHeight: 0.5, browRidge: -0.8, mouthWidth: -0.4, chinWidth: -0.4, smile: -0.4 } },
    { name: 'Heart', shape: { temples: 0.9, foreheadHeight: 0.6, jawWidth: -1, chinWidth: -0.9, chinLength: 0.1, cheekbones: 0.8, eyeSize: 0.6, noseSize: -0.5, noseTip: 0.4, mouthWidth: -0.5, lips: 0.4 } },
    { name: 'Square', shape: { browThick: 0.7, jawWidth: 0.9, jawAngle: 0.6, chinWidth: 0.9, faceWidth: 0.3, temples: 0.3, browHeight: -0.5, browAngle: -0.3, noseLength: 0.3, noseWidth: 0.4, eyeSize: -0.3, mouthWidth: 0.5, lips: -0.2, smile: -0.7 } },
    { name: 'Long', shape: { faceLength: 1, foreheadHeight: 0.8, faceWidth: -0.7, temples: -0.5, noseLength: 0.9, noseSize: 0.3, mouthHeight: -0.4, eyeTilt: -0.6, lids: 0.5, cheeks: -0.3, smile: -0.7, lips: -0.1, chinWidth: -0.2 } },
    { name: 'Motherly', shape: { browThick: -0.5, faceWidth: 0.8, cheeks: 1.2, doubleChin: 1.2, faceLength: -0.2, noseSize: 0.5, noseWidth: 0.7, noseTip: 0.4, eyeSize: -0.2, eyeTilt: -0.5, browHeight: 0.4, jawWidth: 0.6, jawAngle: 0.4, lips: 0.1, chinWidth: 0.8 } },
    { name: 'Pixie', shape: { browThick: -0.7, faceLength: -0.7, foreheadHeight: 0.3, eyeSize: 0.8, eyeSpacing: 0.6, eyeTilt: 0.4, noseSize: -0.5, noseTip: 0.6, noseLength: -0.7, chinWidth: -0.8, chinLength: -0.4, mouthWidth: 0.7, lips: -0.4, jawWidth: -0.4, cheekbones: 0.4 } },
    { name: 'Weathered', shape: { browThick: 0.4, browRidge: 0.7, eyeDepth: 0.9, eyeSize: -0.5, cheeks: -1.1, cheekbones: 1.1, noseCrooked: 0.7, noseWidth: 0.5, lopsided: 0.6, jawWidth: 0.3, chinForward: 0.6, lips: -0.7, mouthHeight: -0.3, smile: -0.6 } },
  ],
  man: [
    { name: 'Classic', shape: {} },
    { name: 'Boyish', shape: { faceBuild: 0.72, cheeks: 0.5, eyeSize: 0.6, jawWidth: -0.5, noseLength: -0.6, smile: 0.4, browHeight: 0.5, chinLength: -0.3 } },
    { name: 'Rugged', shape: { jawWidth: 0.9, chinLength: 0.5, chinForward: 0.7, browHeight: -0.7, browAngle: 0.3, faceWidth: 0.3, noseWidth: 0.5, eyeSize: -0.3 } },
    { name: 'Gaunt', shape: { cheeks: -1, cheekbones: 1, faceWidth: -0.6, jawWidth: -0.3, noseLength: 0.6, noseBridge: 0.8, chinLength: 0.5, eyeSize: -0.2, lips: -0.5 } },
    { name: 'Noble', shape: { faceWidth: -0.4, noseBridge: 0.9, noseWidth: -0.5, noseLength: 0.3, browHeight: 0.5, browAngle: 0.4, chinForward: 0.4, cheekbones: 0.6, eyeTilt: 0.3 } },
    { name: 'Broad', shape: { faceWidth: 0.8, jawWidth: 0.6, cheeks: 0.5, noseWidth: 0.7, noseBridge: -0.4, lips: 0.6, mouthWidth: -0.2, eyeSpacing: 0.3 } },
    { name: 'Hawk', shape: { browThick: 0.3, faceWidth: -0.5, faceLength: 0.4, noseSize: 1.2, noseHump: 1, noseBridge: 0.7, noseTip: -0.9, noseWidth: -0.2, browRidge: 0.6, eyeDepth: 0.6, eyeSize: -0.3, cheeks: -0.7, lips: -0.5, smile: -0.8, browAngle: 0.4, chinWidth: -0.5 } },
    { name: 'Full', shape: { browThick: -0.5, noseWidth: 1.6, noseBridge: -0.8, noseSize: 0.3, lips: 1.3, lowerLip: 1, mouthForward: 0.9, mouthWidth: 0.5, foreheadRound: 0.8, foreheadHeight: 0.4, cheekbones: 0.6, jawWidth: -0.2, chinWidth: -0.3, eyeSize: 0.3, browHeight: 0.3, smile: -0.6 } },
    { name: 'Moon', shape: { browThick: -0.8, faceWidth: 1.1, faceLength: -0.4, cheekbones: 1.1, cheeks: 0.4, noseBridge: -1.2, noseSize: -0.5, eyeDepth: -0.8, lids: 0.8, eyeTilt: 0.8, eyeSize: -0.5, eyeSpacing: 0.4, browHeight: 0.6, browRidge: -1, chinWidth: -0.4, smile: -0.6 } },
    { name: 'Heart', shape: { browThick: -0.7, faceBuild: 0.8, temples: 0.8, foreheadHeight: 0.8, jawWidth: -1.2, jawAngle: -0.7, chinWidth: -1, chinLength: 0.1, cheekbones: 0.8, eyeSize: 0.4, noseSize: -0.4, mouthWidth: -0.4, smile: -0.3 } },
    { name: 'Boxer', shape: { browThick: 0.3, noseCrooked: 1, noseBridge: -0.9, noseWidth: 1.2, browRidge: 1.2, eyeDepth: 0.8, eyeSize: -0.6, jawWidth: 1.2, jawAngle: 0.9, chinWidth: 1, lopsided: 0.7, foreheadHeight: -0.6, browHeight: -0.5, smile: -0.9, lowerLip: 0.4 } },
    { name: 'Long', shape: { browThick: -0.7, faceLength: 1, foreheadHeight: 0.9, faceWidth: -0.7, temples: -0.4, noseLength: 1, noseSize: 0.4, eyeTilt: -0.7, lids: 0.6, cheeks: -0.4, smile: -0.9, jawWidth: -0.4, chinWidth: -0.2, browAngle: -0.6, browHeight: 0.3 } },
    { name: 'Jolly', shape: { browThick: 0.8, faceWidth: 0.8, cheeks: 1.3, doubleChin: 1.4, faceLength: -0.3, noseSize: 1.1, noseWidth: 0.9, noseTip: 0.5, noseBridge: -0.4, eyeSize: -0.4, browHeight: 0.5, jawWidth: 0.5, chinWidth: 0.8, chinForward: -0.2, smile: 0.4 } },
    { name: 'Weathered', shape: { browThick: 0.9, browRidge: 0.9, eyeDepth: 1, eyeSize: -0.6, cheeks: -1.3, cheekbones: 1.2, noseSize: 0.5, noseHump: 0.5, lopsided: 0.7, chinForward: 0.7, mouthHeight: -0.4, mouthForward: -0.6, lips: -0.9, smile: -0.7, foreheadRound: -0.7 } },
    { name: 'Weasel', shape: { browThick: -0.9, faceWidth: -0.8, chinLength: -0.7, chinForward: -1, chinWidth: -0.7, jawWidth: -0.7, jawAngle: -0.6, noseSize: 0.9, noseLength: 0.3, mouthForward: 0.6, eyeSpacing: -0.7, eyeSize: -0.3, browAngle: 0.6, foreheadRound: -0.8, lips: -0.6 } },
    { name: 'Giant', shape: { browThick: 1, faceLength: 0.7, foreheadHeight: -0.8, foreheadRound: -0.8, browRidge: 1.3, browHeight: -0.8, eyeSize: -0.8, eyeSpacing: -0.2, jawWidth: 1.4, jawAngle: 1, chinWidth: 1, chinForward: 0.9, noseSize: 0.8, noseWidth: 0.8, mouthWidth: 0.7, smile: -0.9 } },
  ],
}
/** Shapes of the eyes to begin with. They set size and tilt; everything else about a face stays. */
export const EYE_SHAPES: readonly { name: string; shape: Shape }[] = [
  { name: 'Even', shape: { eyeSize: 0, eyeTilt: 0 } }, { name: 'Almond', shape: { eyeSize: 0.2, eyeTilt: 0.8 } }, { name: 'Large', shape: { eyeSize: 0.8, eyeTilt: 0.1 } },
  { name: 'Narrow', shape: { eyeSize: -0.8, eyeTilt: 0.2 } }, { name: 'Slanted', shape: { eyeSize: -0.4, eyeTilt: 1 } }, { name: 'Drooping', shape: { eyeSize: 0.1, eyeTilt: -0.8 } },
]
/** Which of them the eyes have right now, or null for one's own. */
export const eyesOfShape = (shape: Shape): string | null => EYE_SHAPES.find((it) => Object.entries(it.shape).every(([key, value]) => shape[key] === value))?.name ?? null

/** The sliders that a kind of face sets. Ears, age and freckles stay as they are. */
export const FACIAL: readonly string[] = FACE.flatMap((it) => it.sliders.map((s) => s.key)).filter((key) => !['elfEars', 'earSize', 'earsOut', 'age', 'freckles', 'bare'].includes(key))
/** The face of a type on this body. Ears, age and skin stay. */
export function withFace(shape: Shape, start: Start, name: string): Shape {
  const face = FACES[start].find((it) => it.name === name)
  if (!face) return shape
  const usual = startShape(start)
  return withShape(shape, { ...Object.fromEntries(FACIAL.map((key) => [key, usual[key]])), ...face.shape })
}
/** Which type the face is right now, or null if somebody has changed it. */
export const faceOfShape = (shape: Shape, start: Start): string | null => FACES[start].find((it) => { const like = withFace(shape, start, it.name); return FACIAL.every((key) => like[key] === shape[key]) })?.name ?? null

/** Somebody by chance: a face type, changed a little, on a body that is not extreme. `random` gives numbers from 0 to 1. `ages`: the youngest and the oldest, all alike; without it most are young and a few are old. */
export function anyShape(start: Start, random: () => number, ages?: readonly [least: number, most: number]): Shape {
  const usual = startShape(start)
  // Three throws together are mostly near the middle.
  const near = () => (random() + random() + random()) / 1.5 - 1
  const face = FACES[start][Math.floor(random() * FACES[start].length)]!.shape
  const wishes: Record<string, number> = { height: usual['height']! + near() * 14 }
  for (const key of FACIAL) if (key !== 'faceBuild') wishes[key] = (face[key] ?? 0) * 0.8 + near() * 0.5
  for (const key of ['weight', 'muscle', 'shoulders', 'bust', 'waist', 'hips']) wishes[key] = near() * 0.8
  for (const [key, share] of [['build', 0.2], ['faceBuild', 0.3]] as const) wishes[key] = Math.abs(usual[key]! - random() * share)
  // A third of them have freckles.
  wishes['age'] = ages ? ages[0] + (ages[1] - ages[0]) * random() : 20 + 55 * random() ** 2.4
  wishes['freckles'] = Math.max(0, random() * 1.5 - 0.8)
  // The last throw: what somebody's name has thrown before stays what it was.
  wishes['seat'] = near() * 0.8
  wishes['earsOut'] = near() * 0.7
  return withShape(usual, wishes)
}
