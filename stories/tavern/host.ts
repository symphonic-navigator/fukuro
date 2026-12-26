import { sceneHost } from '../scene-host.ts'

export const { host, casts, definitions } = sceneHost(import.meta.url, 'dry-cellar-tavern', { parties: { alone: ['fighter 1'] } })
