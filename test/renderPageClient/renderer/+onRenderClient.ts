export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import { getPageContextClient, handleErrorExternal } from 'vike/client/router'
import { redirect } from 'vike/abort'
import { testHook } from './testHook'
import { getData } from './getData'

// For test.ts
Object.assign(window, { getPageContextClient, handleErrorExternal, redirect })

async function onRenderClient(pageContext: PageContextClient) {
  // The pageContext last given to the UI: what a renderer passes to handleErrorExternal() from a root error callback, e.g. React's onUncaughtError
  ;(window as any).pageContextRendered = pageContext
  document.querySelector('h1')!.textContent = pageContext.urlPathname
  document.querySelector('#data')!.textContent = getData(pageContext)
  await testHook('onRenderClient', pageContext)
}
