export function redirectHard(url: string) {
  window.location.href = url
}

// Whether a fallback can fully load the URL being rendered:
// - Upon a rendering that isn't a navigation (e.g. hydration), the full load runs the same rendering again => infinite reload loop
// - A prefetch leaves isClientSideNavigation undefined: its full load is of the link's URL
export function isFullLoadSafe(pageContext: { isClientSideNavigation?: boolean }): boolean {
  return pageContext.isClientSideNavigation !== false
}
