export { redirectHard }
export { redirectHardOrRenderErrorPage }
export { isInfiniteReloadLoopSafe }
export type { PageContextRedirectHardOrRenderErrorPage }

function redirectHard(url: string) {
  window.location.href = url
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
  return (
    // Client-side navigation => the full load opens the target URL instead of re-running the navigation
    pageContext.isClientSideNavigation === true ||
    // Redirect => the full load opens the redirect's target URL, which usually doesn't re-run the rendering that redirected (it can loop if loading that URL repeats what triggered the full load)
    !!pageContext.pageContextsAborted?.some((p) => p._pageContextAbort._urlRedirect) ||
    // Prefetch => the full load opens the prefetched URL as a document, instead of re-running the prefetch
    pageContext.isPrefetch === true
  )
}
