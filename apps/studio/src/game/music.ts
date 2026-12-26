// Which music sounds, and how loud. Only the arithmetic: `sound.ts` plays it.

/** What a scene brings along. Each name is a recording `music-<name>.mp3`; whatever is missing stays silent. */
export interface SceneMusic { calm?: string | undefined; fight?: string | undefined; around?: string | undefined }
export interface Situation { music: SceneMusic | undefined; fighting: boolean; talking: boolean; volume: number }

/** While somebody talks, music steps back to this share. */
export const DUCKED = 0.32
/** Sounds of the place, such as a fire, lie under the music and hardly step back. */
const AROUND = { alone: 0.9, talking: 0.7 }

/** The tracks that should sound now, each with its loudness from 0 to 1. Everything else fades out. */
export function mixOf({ music, fighting, talking, volume }: Situation): Record<string, number> {
  if (!music || volume <= 0) return {}
  const track = fighting ? music.fight ?? music.calm : music.calm
  return {
    ...(music.around ? { [music.around]: volume * (talking ? AROUND.talking : AROUND.alone) } : {}),
    ...(track ? { [track]: volume * (talking ? DUCKED : 1) } : {}),
  }
}
