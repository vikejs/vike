export { redirectHard }
export { isInfiniteReloadLoopSafe }

function redirectHard(url: string) {
  window.location.href = url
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
