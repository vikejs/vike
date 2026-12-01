export default guard

import { render } from 'vike/abort'
import { prefetch } from 'vike/client/router'

async function guard() {
  await prefetch('/about')
  throw render('/redirect-back')
}
