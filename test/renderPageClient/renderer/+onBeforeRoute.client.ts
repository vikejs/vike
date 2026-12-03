export { onBeforeRoute }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

// test.ts can make it start another navigation, or make it asynchronous
function onBeforeRoute(pageContext: PageContextClient) {
  if (pageContext.isPrefetch) return
  return testHook('onBeforeRoute', pageContext) as undefined | Promise<undefined>
}
