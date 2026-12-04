export default route

import type { PageContextServer, PageContextClient } from 'vike/types'
import { abort } from 'vike/abort'

function route(pageContext: PageContextServer | PageContextClient) {
  if (pageContext.urlPathname !== '/abort-hydration') return false
  // Has no effect: `throw abort()` is ignored during hydration
  if (pageContext.isClientSide && pageContext.isHydration) throw abort()
  return true
}
