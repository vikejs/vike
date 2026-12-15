export { onRenderClient }

import type { PageContextClient } from 'vike/types'
import type { Data } from './+data'

async function onRenderClient(pageContext: PageContextClient) {
  const { value } = pageContext.data as Data
  document.getElementById('value')!.textContent = await value
}
