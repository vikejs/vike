export { redirectHard }
export { isAlreadyRedirectingHard }
export { redirectHardOrRenderErrorPage }
export { isInfiniteReloadLoopSafe }
export type { PageContextRedirectHardOrRenderErrorPage }

import { assert } from './assert.js'
import { getGlobalObject } from './getGlobalObject.js'

const globalObject = getGlobalObject<{ isRedirectingHard?: true }>('utils/redirectHard.ts', {})

function redirectHard(url: string) {
  globalObject.isRedirectingHard = true
  window.location.href = url
}
// Whether a full page load is underway
function isAlreadyRedirectingHard(): boolean {
  return !!globalObject.isRedirectingHard
}

type PageContextRedirectHardOrRenderErrorPage = {
  urlOriginal: string
  _urlRewrite?: string
  isClientSideNavigation?: boolean
  pageContextsAborted?: { _pageContextAbort: { _urlRedirect?: unknown } }[]
}
async function redirectHardOrRenderErrorPage(
  pageContext: PageContextRedirectHardOrRenderErrorPage,
  onError: (err: unknown) => Promise<void>,
) {
  if (isInfiniteReloadLoopSafe(pageContext)) {
    redirectHard(pageContext.urlOriginal)
  } else {
    const url = pageContext._urlRewrite ?? pageContext.urlOriginal
    const err = new Error(`Can't render ${url}`)
    await onError(err)
  }
}

// Whether the URL can be fully reloaded without triggering an infinite reload loop
// - E.g. fully reloading a hydration will likely re-run the same rendering => infinite reload loop
function isInfiniteReloadLoopSafe(pageContext: {
  isClientSideNavigation?: boolean
  isPrefetch?: true
  pageContextsAborted?: { _pageContextAbort: { _urlRedirect?: unknown } }[]
}): boolean {
  // Prefetching should never load the page it prefetches
  assert(!pageContext.isPrefetch)
  return (
    // Client-side navigation => the full reload loads the target page, which doesn't re-run the navigation
    pageContext.isClientSideNavigation === true ||
    // Redirect => the full reload loads the redirect target, which likely doesn't re-run the redirect
    !!pageContext.pageContextsAborted?.some((p) => p._pageContextAbort._urlRedirect)
  )
}
