export { onPrerenderStart }

import type { PageContextServer, PrerenderContext } from 'vike/types'

// Same as https://vike.dev/i18n#pre-rendering
function onPrerenderStart(prerenderContext: PrerenderContext) {
  const pageContexts: PageContextServer[] = []
  prerenderContext.pageContexts.forEach((pageContext) => {
    ;['en', 'fr'].forEach((locale) => {
      pageContexts.push({
        ...pageContext,
        urlOriginal: `${locale === 'en' ? '' : `/${locale}`}${pageContext.urlOriginal}`,
        locale,
      } as any)
    })
  })
  return { prerenderContext: { pageContexts } }
}
