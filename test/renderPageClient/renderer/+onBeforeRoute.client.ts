export { onBeforeRoute }

import type { PageContextClient } from 'vike/types'
import { abort, redirect, render } from 'vike/abort'
import { testHook } from './testHook'

// test.ts can make it start another navigation, throw an error, cancel the navigation, redirect it, or rewrite its URL
function onBeforeRoute(pageContext: PageContextClient) {
  if (pageContext.isPrefetch) return
  const action = testHook('onBeforeRoute', pageContext)
  if (action === 'abort') throw abort()
  if (typeof action === 'string' && action.startsWith('redirect ')) throw redirect(action.slice('redirect '.length))
  if (typeof action === 'string' && action.startsWith('render '))
    throw render(action.slice('render '.length) as `/${string}`)
}
