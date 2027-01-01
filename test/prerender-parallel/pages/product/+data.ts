export { data }

import type { PageContextServer } from 'vike/types'

async function data(pageContext: PageContextServer) {
  const data = { id: pageContext.routeParams.id }
  await (globalThis as any).onDataCreated(data)
  return data
}
