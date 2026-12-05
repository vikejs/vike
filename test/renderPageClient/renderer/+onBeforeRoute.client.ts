export { onBeforeRoute }

import type { PageContextClient } from 'vike/types'
import { abort, redirect } from 'vike/abort'
import { testHook } from './testHook'

// test.ts can make it start another navigation, throw an error, cancel the navigation, or redirect it
function onBeforeRoute(pageContext: PageContextClient) {
  if (pageContext.isPrefetch) return
  const action = testHook('onBeforeRoute', pageContext)
  if (action === 'abort') throw abort()
  if (typeof action === 'string' && action.startsWith('redirect ')) throw redirect(action.slice('redirect '.length))
}
