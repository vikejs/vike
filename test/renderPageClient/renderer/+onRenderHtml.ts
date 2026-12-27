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
          <a href="/server/c%23">/server/c%23</a>
          <a href="/does-not-exist">/does-not-exist</a>
        </nav>
        <h1>${pageContext.urlPathname}</h1>
        <p id="data">${getData(pageContext)}</p>
      </body>
    </html>`
}
