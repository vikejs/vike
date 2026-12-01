export { redirectHard }
export { redirectHardOrRenderErrorPage }
export { isInfiniteReloadLoopSafe }

function redirectHard(url: string) {
  window.location.href = url
}

async function redirectHardOrRenderErrorPage(
  pageContext: {
    urlOriginal: string
    _urlRewrite?: string
    isClientSideNavigation?: boolean
    pageContextsAborted?: { _pageContextAbort: { _urlRedirect?: unknown } }[]
  },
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
  return (
    pageContext.isClientSideNavigation === true ||
    !!pageContext.pageContextsAborted?.some((p) => p._pageContextAbort._urlRedirect) ||
    pageContext.isPrefetch === true
  )
}
