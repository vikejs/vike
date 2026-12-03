export { data }

import type { PageContextClient } from 'vike/types'

async function data(pageContext: PageContextClient) {
  // test.ts throws the error later, with window.throwHydrationError()
  if ('deferred' in pageContext.urlParsed.search)
    await new Promise((resolve) => ((window as any).throwHydrationError = resolve))
  throw new Error('Testing +data error upon hydration.')
}
