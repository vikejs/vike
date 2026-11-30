export { redirectHard }
export { isInfiniteReloadLoopSafe }

function redirectHard(url: string) {
  window.location.href = url
}

// Whether the URL can be fully reloaded without triggering an infinite reload loop:
// - Upon a navigation, or a prefetch (assuming the pageContext URL is the link URL): yes
// - Otherwise (e.g. hydration): a reload will likely run the same rendering again => infinite reload loop
function isInfiniteReloadLoopSafe(pageContext: { isClientSideNavigation?: boolean; isPrefetch?: true }): boolean {
  return pageContext.isClientSideNavigation === true || pageContext.isPrefetch === true
}
