export { redirectHard }
export { isInfiniteReloadLoopSafe }

function redirectHard(url: string) {
  window.location.href = url
}

// Whether a fallback can fully load the URL being rendered:
// - Upon a navigation, or a prefetch (the URL is the link's): yes
// - Otherwise (e.g. hydration): the full load runs the same rendering again => infinite reload loop
function isInfiniteReloadLoopSafe(pageContext: { isClientSideNavigation?: boolean; isPrefetch?: true }): boolean {
  return pageContext.isClientSideNavigation === true || pageContext.isPrefetch === true
}
