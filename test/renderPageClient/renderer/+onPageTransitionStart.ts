export { onPageTransitionStart }

import type { PageContextClient } from 'vike/types'
import { testHook } from './testHook'

function onPageTransitionStart(pageContext: Partial<PageContextClient>) {
  testHook('onPageTransitionStart', { urlPathname: pageContext.urlPathname! })
}
