export { getData }

import type { PageContext } from 'vike/types'

// What the page shows in #data
function getData(pageContext: PageContext): string {
  if (pageContext.isErrorPage) return 'error page'
  return JSON.stringify(pageContext.data ?? null)
}
