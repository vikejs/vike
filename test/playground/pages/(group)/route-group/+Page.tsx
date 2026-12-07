export default Page

import React from 'react'
// No other client-side file imports `vike-react/useHydrated`: if Vite's dependency scan misses this page, then Vite discovers `vike-react/useHydrated` late and fully reloads the page
import { useHydrated } from 'vike-react/useHydrated'

function Page() {
  const hydrated = useHydrated()
  return <p>Page inside a route group folder (hydrated: {String(hydrated)})</p>
}
