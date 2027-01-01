export { onBeforeRoute }

import type { PageContextServer } from 'vike/types'

function onBeforeRoute(pageContext: PageContextServer) {
  const { pathname } = pageContext.urlParsed
  const isFr = pathname === '/fr' || pathname.startsWith('/fr/')
  return {
    pageContext: {
      locale: isFr ? 'fr' : 'en',
      urlLogical: isFr ? pathname.slice('/fr'.length) || '/' : pathname,
    },
  }
}
