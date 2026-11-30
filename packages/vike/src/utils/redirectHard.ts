export { redirectHard }
export { isInfiniteReloadLoopSafe }

function redirectHard(url: string) {
  window.location.href = url
}

// Whether the URL can be fully reloaded without triggering an infinite reload loop:
// - Upon a navigation, a prefetch, or after a `throw redirect('/some-url')` (the reload loads /some-url): yes
// - Otherwise (e.g. hydration): a reload will likely run the same rendering again => infinite reload loop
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
