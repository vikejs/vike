export { data }

import type { PageContextServer } from 'vike/types'

// The client-side fetches it with a .pageContext.json request
function data(pageContext: PageContextServer) {
  return { server: pageContext.routeParams.id }
}
