addEventListener('message', async (event) => {
  if (event.source !== parent) return
  const { js, css, start } = event.data
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }))
  globalThis.fukuroStart = { start, port: event.ports[0] }
  await import(URL.createObjectURL(new Blob([js], { type: 'text/javascript' })))
}, { once: true })
parent.postMessage('ready', '*')
