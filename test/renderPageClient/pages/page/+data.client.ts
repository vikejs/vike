export { data }

import type { PageContextClient } from 'vike/types'
import { testHook } from '../../renderer/testHook'

async function data(pageContext: PageContextClient) {
  await testHook('data', pageContext)
  return { client: pageContext.routeParams.id }
}
