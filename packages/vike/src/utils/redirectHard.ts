export { redirectHard }
export { redirectHardOrRenderErrorPage }
export { isInfiniteReloadLoopSafe }
// TODO/ai: use it
export type { PageContextRedirectHardOrRenderErrorPage }

import { removeHash } from './removeHash.js'

function redirectHard(url: string) {
  const { href } = new URL(url, window.location.href)
  if (
    // Only the #hash differs => assigning location.href only triggers a hash navigation, which doesn't load a new document
    href.includes('#') &&
    removeHash(href) === removeHash(window.location.href)
  ) {
    if (href !== window.location.href) window.history.pushState(null, '', href)
    window.location.reload()
  } else {
    window.location.href = url
  }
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
  // TODO/ai: add comment for each condition explaining it
  return (
    pageContext.isClientSideNavigation === true ||
    !!pageContext.pageContextsAborted?.some((p) => p._pageContextAbort._urlRedirect) ||
    pageContext.isPrefetch === true
  )
}
