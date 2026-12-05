export { onRenderHtml }

import { escapeInject } from 'vike/server'
import type { PageContextServer } from 'vike/types'
import { getData } from './getData'

function onRenderHtml(pageContext: PageContextServer) {
  return escapeInject`<!DOCTYPE html>
    <html>
      <body>
        <nav>
          <a href="/">/</a>
          <a href="/page/1">/page/1</a>
          <a href="/page/2">/page/2</a>
          <a href="/page/3">/page/3</a>
          <a href="/server/1">/server/1</a>
          <a href="/server/2">/server/2</a>
          <a href="/does-not-exist">/does-not-exist</a>
          <a href="#offer%">Offer</a>
          <a href="#literal%20id">Literal fragment</a>
        </nav>
        <h1>${pageContext.urlPathname}</h1>
        <p id="data">${getData(pageContext)}</p>
        <h2 id="offer%" tabindex="-1">Offer section</h2>
        <h2 id="literal%20id" tabindex="-1">Literal section</h2>
        <h2 id="literal id" tabindex="-1">Decoded section</h2>
      </body>
    </html>`
}
