export default route

import type { PageContextServer, PageContextClient } from 'vike/types'
import { abort } from 'vike/abort'

function route(pageContext: PageContextServer | PageContextClient) {
  if (pageContext.urlPathname !== '/abort-hydration') return false
  // Wrong usage: `throw abort()` cannot be used during hydration (it's ignored in production)
  if (pageContext.isClientSide && pageContext.isHydration) throw abort()
  return true
}
