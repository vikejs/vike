export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

async function onRenderClient(pageContext: PageContextClient) {
  document.querySelector('h1')!.textContent = pageContext.urlPathname
  document.querySelector('#data')!.textContent = JSON.stringify(pageContext.data ?? null)
  await testHook('onRenderClient', pageContext)
}
