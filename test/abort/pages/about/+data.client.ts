export { data }

import type { PageContextClient } from 'vike/types'

// test.ts can hold this hook, see holdAboutData()
async function data(pageContext: PageContextClient) {
  await (window as any).holdAboutData?.(pageContext.abortSignal)
}
