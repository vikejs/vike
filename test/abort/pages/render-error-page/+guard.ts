export default guard

import { RenderErrorPage } from 'vike/RenderErrorPage'

// TO-DO/next-major-release: remove this page once RenderErrorPage() is removed
async function guard() {
  throw RenderErrorPage({ pageContext: { pageProps: { errorInfo: 'Unknown name: bob.' } } })
}
