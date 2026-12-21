export { onPageTransitionEnd }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

function onPageTransitionEnd(pageContext: PageContextClient) {
  testHook('onPageTransitionEnd', { urlPathname: pageContext.urlPathname })
}
