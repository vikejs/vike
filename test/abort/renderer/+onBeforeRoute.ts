export default onBeforeRoute

import type { PageContextServer, PageContextClient } from 'vike/types'
import { abort } from 'vike/abort'

function onBeforeRoute(pageContext: PageContextServer | PageContextClient) {
  if (pageContext.isPrefetch) return
  // Ignored upon SSR and hydration, see /pages/abort-ignored/+Page.tsx
  if (pageContext.urlPathname === '/abort-ignored') throw abort()
  // See /pages/abort-navigation/+Page.tsx
  if (pageContext.isClientSide && (window as any).hasUnsavedChanges && !window.confirm('Leave this page?'))
    throw abort()
}
