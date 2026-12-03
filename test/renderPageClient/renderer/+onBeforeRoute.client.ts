export { onBeforeRoute }

import type { PageContextClient } from 'vike/types'
import { abort } from 'vike/abort'
import { testHook } from './testHook'

// test.ts can make it start another navigation, throw an error, or cancel the navigation
function onBeforeRoute(pageContext: PageContextClient) {
  if (pageContext.isPrefetch) return
  if (testHook('onBeforeRoute', pageContext) === 'abort') throw abort()
}
