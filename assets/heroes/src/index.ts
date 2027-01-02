import { HERO_ASSETS as MODELS } from './figures.ts'
import { PERSON_ASSETS } from './person.ts'

export const HERO_ASSETS = [...MODELS, ...PERSON_ASSETS]
export { BRANA, HEDDA, IMP, MAN, RAT, WOLF, WOMAN } from './figures.ts'
export { CLOTHES, EYES, isPerson, PEOPLE, PERSON_HAIR, GLOW_KINDS, glowOf, IRIS_KINDS, PUPIL_KINDS, SCALE_KINDS, CRACK_KINDS, SHEENS, personOf, recordings, useMovements, type PersonId } from './person.ts'
export { EAR_KINDS, TAIL_KINDS, WING_KINDS } from './extras.ts'
export { bytesOf, fetched, heardOf, fetchFilesWith, fileBytes, hasFile } from './files.ts'
export { BEARDS, growHair, HAIR, scalpOf, type HairStyle, type Scalp } from './hair.ts'
export { hasRecording, hasVoice, heroVoices, lineFile, musicFile, musicNames, takesOf, type Moment } from './voices.ts'
