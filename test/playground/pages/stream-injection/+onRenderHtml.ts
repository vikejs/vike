export { onRenderHtml }

import { escapeInject } from 'vike/server'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// TEST: Vike injects into the HTML stream of a UI framework other than React (https://vike.dev/streaming#enablestreaminjection)
function onRenderHtml() {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encoder.encode('<h1>Stream injection</h1><p id="value">pending</p>'))
      await sleep(1000)
      controller.enqueue(encoder.encode('<p id="last">last</p>'))
      controller.close()
    },
  })
  return {
    documentHtml: escapeInject`<!DOCTYPE html>
      <html>
        <head><title>Stream injection</title></head>
        <body>${stream}</body>
      </html>`,
    pageContext: { enableStreamInjection: true },
  }
}
