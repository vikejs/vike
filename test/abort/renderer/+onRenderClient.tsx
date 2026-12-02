export default onRenderClient

import React from 'react'
import ReactDOM from 'react-dom/client'
import { handleErrorExternal } from 'vike/client/router'
import { Layout } from './Layout'
import { assert } from '../utils/assert'
import type { PageContextClient } from './types'

let root: ReactDOM.Root
let pageContextRendered: PageContextClient // The pageContext last given to React
async function onRenderClient(pageContext: PageContextClient) {
  assert(Array.isArray(pageContext.pageContextsAborted))

  const { Page } = pageContext
  const page = (
    <Layout pageContext={pageContext}>
      <Page />
    </Layout>
  )

  const container = document.getElementById('root')!
  if (pageContext.isHydration) {
    pageContextRendered = pageContext
    root = ReactDOM.hydrateRoot(container, page, { onUncaughtError })
  } else {
    if (!root) {
      root = ReactDOM.createRoot(container, { onUncaughtError })
    }
    await (window as any).renderingHeld // Set by a test, to hold the rendering of the next page
    pageContextRendered = pageContext
    root.render(page)
  }
}

function onUncaughtError(err: unknown) {
  handleErrorExternal(err, { pageContext: pageContextRendered }).then(() =>
    console.log('handleErrorExternal() settled'),
  )
}
