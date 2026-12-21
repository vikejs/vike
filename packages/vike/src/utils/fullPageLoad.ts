export { fullPageLoad }
export { fullPageLoadOrRenderErrorPage }
export { isInfiniteReloadLoopSafe }
export type { PageContextFullPageLoadOrRenderErrorPage }

import { assert } from './assert.js'

function fullPageLoad(url: string) {
  window.location.href = url
}

type PageContextFullPageLoadOrRenderErrorPage = {
  urlOriginal: string
  _urlRewrite?: string
  isClientSideNavigation?: boolean
  _isTriggeredByUserAction?: boolean
  pageContextsAborted?: { _pageContextAbort: { _urlRedirect?: unknown } }[]
}
async function fullPageLoadOrRenderErrorPage(
  pageContext: PageContextFullPageLoadOrRenderErrorPage,
  onError: (err: unknown) => Promise<void>,
) {
  if (isInfiniteReloadLoopSafe(pageContext)) {
    fullPageLoad(pageContext.urlOriginal) // No risk of infinite reload, thanks to isInfiniteReloadLoopSafe()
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
  _isTriggeredByUserAction?: boolean
  isPrefetch?: true
  pageContextsAborted?: { _pageContextAbort: { _urlRedirect?: unknown } }[]
}): boolean {
  // Prefetching should never load the page it prefetches
  assert(!pageContext.isPrefetch)
  // A client-side navigation is always triggered by a user action (but this might change in the future)
  if (pageContext.isClientSideNavigation) assert(pageContext._isTriggeredByUserAction)
  return (
    // Triggered by a user action => the full reload doesn't re-run the user action
    pageContext._isTriggeredByUserAction === true ||
    /* Not needed, see assert() above
    pageContext.isClientSideNavigation === true ||
    */
    // Redirect => the full reload loads the redirect target, which likely doesn't re-run the redirect
    !!pageContext.pageContextsAborted?.some((p) => p._pageContextAbort._urlRedirect)
  )
}
