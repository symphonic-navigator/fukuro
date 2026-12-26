// Keeps the files of one version. The builder writes the first three lines anew. Names of files carry their hash, so versions never mix.
const VERSION = '__VERSION__'
const PREFIX = '__PREFIX__'
const [CORE, REST] = [['__CORE__'], ['__REST__']]

const CACHE = PREFIX + VERSION
const store = async (cache, path) => {
  const response = await fetch(new Request(path, { cache: 'reload' }))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  await cache.put(path, response)
}
self.addEventListener('install', (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  // What the last version has stored already need not be fetched again.
  for (const path of CORE) if (path === './' || !(await take(cache, path))) await store(cache, path)
})()))
const take = async (cache, path) => {
  const known = await caches.match(path)
  if (known) await cache.put(path, known)
  return Boolean(known)
}
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  for (const path of REST) await take(cache, path)
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('message', (event) => {
  if (event.data === 'go') return void self.skipWaiting()
  if (event.data !== 'fill') return
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    // One after the other, so that the game itself comes first.
    // A file that is gone (a newer version has come) does not keep the others away.
    let missing = 0
    for (const path of REST) if (!(await cache.match(path))) await store(cache, path).catch(() => { missing++ })
    if (missing === 0) event.source?.postMessage('filled')
  })())
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    return (await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: request.mode === 'navigate' })) ?? fetch(request)
  })())
})
