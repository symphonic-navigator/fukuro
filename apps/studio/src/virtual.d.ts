/// <reference types="vite/client" />
declare module 'virtual:game' {
  const game: import('../game-folder.ts').GameInfo
  export default game
}
declare module 'virtual:rules-data' {
  const definitions: import('@fukuro/rules-data').RawDefinition[]
  export default definitions
}
declare module 'virtual:rules-license' {
  const text: string
  export default text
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
