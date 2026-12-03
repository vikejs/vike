export { injectAssets__public }

import { assertUsage, assertWarning } from '../../../../../utils/assert.js'
import { castProp } from '../../../../../utils/cast.js'
import { hasProp } from '../../../../../utils/hasProp.js'
import { injectHtmlTagsToString } from '../injectAssets.js'
import type { PageAsset } from '../../getPageAssets.js'
import '../../../../assertEnvServer.js'

// TO-DO/next-major-release: remove
async function injectAssets__public(htmlString: string, pageContext: Record<string, unknown>): Promise<string> {
  assertWarning(false, '`_injectAssets()` is deprecated and will be removed.', { onlyOnce: true, showStackTrace: true })
  assertUsage(
    typeof htmlString === 'string',
    '[injectAssets(htmlString, pageContext)]: Argument `htmlString` should be a string.',
    { showStackTrace: true },
  )
  assertUsage(pageContext, '[injectAssets(htmlString, pageContext)]: Argument `pageContext` is missing.', {
    showStackTrace: true,
  })
  const errMsg = (body: string) =>
    '[injectAssets(htmlString, pageContext)]: ' +
    body +
    '. Make sure that `pageContext` is the object that Vike provided to your `onRenderHtml(pageContext)` hook.'
  assertUsage(hasProp(pageContext, 'urlPathname', 'string'), errMsg('`pageContext.urlPathname` should be a string'), {
    showStackTrace: true,
  })
  assertUsage(hasProp(pageContext, 'pageId', 'string'), errMsg('`pageContext.pageId` should be a string'), {
    showStackTrace: true,
  })
  assertUsage(hasProp(pageContext, '__getPageAssets'), errMsg('`pageContext.__getPageAssets` is missing'), {
    showStackTrace: true,
  })
  assertUsage(hasProp(pageContext, '_passToClient', 'string[]'), errMsg('`pageContext._passToClient` is missing'), {
    showStackTrace: true,
  })
  castProp<() => Promise<PageAsset[]>>(pageContext, '__getPageAssets')
  htmlString = await injectHtmlTagsToString([htmlString], pageContext as any, null)
  return htmlString
}
