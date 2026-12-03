export { onBeforeRoute }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

// test.ts can make it start another navigation
function onBeforeRoute(pageContext: PageContextClient) {
  if (pageContext.isPrefetch) return
  testHook('onBeforeRoute', pageContext)
}
