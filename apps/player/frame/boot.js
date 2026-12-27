// Ways out that no policy closes.
for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCIceTransport', 'RTCDtlsTransport']) delete globalThis[name]
addEventListener('message', async (event) => {
  if (event.source !== parent) return
  const { js, css, start } = event.data
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }))
  globalThis.fukuroStart = { start, port: event.ports[0], dog: event.ports[1] }
  await import(URL.createObjectURL(new Blob([js], { type: 'text/javascript' }))).catch((error) => {
    // Otherwise the page around it would wait forever.
    parent.postMessage({ failed: String(error?.stack || error) }, '*')
    throw error
  })
}, { once: true })
parent.postMessage('ready', '*')
