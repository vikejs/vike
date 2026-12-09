export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import { getPageContextClient } from 'vike/client/router'
import { testHook } from './testHook'
import { getData } from './getData'

// For test.ts
;(window as any).getPageContextClient = getPageContextClient

async function onRenderClient(pageContext: PageContextClient) {
  document.querySelector('h1')!.textContent = pageContext.urlPathname
  document.querySelector('#data')!.textContent = getData(pageContext)
  await testHook('onRenderClient', pageContext)
}
