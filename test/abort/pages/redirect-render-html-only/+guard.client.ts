export default guard

import { redirect } from 'vike/abort'

async function guard() {
  throw redirect('/render-html-only-universal')
}
