/// <reference types="vite/client" />
/** The commit of the engine this was built from. */
declare const __ENGINE__: string
/** Whether whoever builds this wants to read afterwards what was played. */
declare const __PLAY_LOG__: boolean
declare module 'virtual:game' {
  const game: Pick<import('../game-folder.ts').GameInfo, 'id' | 'name' | 'start' | 'version' | 'experience' | 'settings' | 'interface'> & { difficulty: import('@fukuro/crpg').LevelRules; mods: import('./game/save-steps.ts').PlayedMod[] }
  export default game
}
declare module 'virtual:saves' {
  /** From saves.ts in the folder of the game. */
  const steps: import('./game/save-steps.ts').SaveStep[]
  export default steps
}
declare module 'virtual:rules-data' {
  /** As they were written, each with its layer. */
  const definitions: import('@fukuro/rules-data').RawDefinition[]
  export default definitions
}
declare module 'virtual:rules-license' {
  const text: string
  export default text
}
declare module 'virtual:music' {
  const music: {
    /** Lists of tracks as YAML, by file name. */
    lists: Record<string, string>
    scripts: import('@fukuro/crpg').MusicScript[]
    /** Recordings as data addresses, by track. */
    files: Record<string, () => Promise<string>>
  }
  export default music
}
declare module 'virtual:sounds' {
  const sounds: {
    /** What sounds.yaml says, by the name of the sound. */
    notes: Record<string, import('./game/sounds.ts').SoundNotes>
    /** What mix.yaml says, from below to above. */
    mixes: import('@fukuro/crpg').Mix[]
    /** What voices.yaml says in all layers. */
    voices: import('@fukuro/crpg').Voices
    /** What spoken.yaml says in all layers. */
    spoken: import('@fukuro/crpg').SpokenNotes
    /** Recordings as data addresses, by take: "step-stone-1". */
    files: Record<string, () => Promise<string>>
  }
  export default sounds
}
declare module 'virtual:movements' {
  /** The files of the folders "movements" as YAML, by name: those of the engine, and those of the game if it is another one. */
  const files: { every: Record<string, string>; game: Record<string, string> | null }
  export default files
}
declare module 'virtual:maps' {
  /** Pictures of scenes from above as data addresses, by the file of the scene. */
  const pictures: Record<string, () => Promise<string>>
  export default pictures
}
declare module 'virtual:interface' {
  /** Looks, symbols and pictures of items from the folder "interface". */
  const own: import('./own-looks.ts').OwnInterface
  export default own
}
declare module 'virtual:game-scripts' {
  /** What "scripts/index.ts" exports, from below to above. */
  const layers: { layer: string; scripts: unknown }[]
  export default layers
}
declare module 'virtual:game-code' {
  /** From below to above. */
  const layers: {
    layer: string
    /** The default export of "code/index.ts", if there is one. */
    code: unknown
    /** Files as data addresses, by name. */
    files: Record<string, () => Promise<string>>
  }[]
  export default layers
}
declare module 'virtual:files' {
  /** The files of the game in a built Studio. */
  const files: { path: string; text: string }[]
  export default files
}
declare module 'virtual:scenes' {
  /** Scenes of the repository as YAML, by file name. */
  const scenes: Record<string, string>
  export default scenes
}
declare module 'virtual:stories' {
  /** The folders in "stories", by name. */
  const stories: Record<string, import('./story/library.ts').StoryFolder>
  export default stories
}
