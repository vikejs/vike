export { data }

import type { PageContextClient } from 'vike/types'

// test.ts can hold this hook, see holdData()
async function data(pageContext: PageContextClient) {
  await (window as any).holdData?.(pageContext.abortSignal)
}
