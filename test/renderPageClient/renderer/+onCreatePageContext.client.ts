export { onCreatePageContext }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

// Called before Vike reads the page's +hydrationCanBeAborted setting
async function onCreatePageContext(pageContext: PageContextClient) {
  await testHook('onCreatePageContext', pageContext)
}
