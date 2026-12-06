export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'
import { getData } from './getData'

async function onRenderClient(pageContext: PageContextClient) {
  Object.assign(window, { renderInitiatedAt: pageContext.dangerouslyUseInternals._renderInitiatedAt })
  document.querySelector('h1')!.textContent = pageContext.urlPathname
  document.querySelector('#data')!.textContent = getData(pageContext)
  await testHook('onRenderClient', pageContext)
}
