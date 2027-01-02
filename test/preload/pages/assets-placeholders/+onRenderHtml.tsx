export default onRenderHtml

import React from 'react'
import { renderToString } from 'react-dom/server'
import { html } from '../../../../packages/vike/src/server/runtime'
// @ts-ignore
import { Layout } from '../../renderer/Layout'

function onRenderHtml(pageContext: any) {
  const { Page } = pageContext
  const pageHtml = renderToString(
    <Layout>
      <Page />
    </Layout>,
  )
  // TEST: the assets are injected at the placeholders (`<meta charset>` before them)
  return html`<!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8" />
        ${html.assetsBegin}
      </head>
      <body>
        <div id="root">${html.dangerouslySkipEscape(pageHtml)}</div>
        ${html.assetsEnd}
        <!-- after assets -->
      </body>
    </html>`
}
