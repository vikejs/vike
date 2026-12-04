export { execHookOnBeforeRoute }

import { assertPageContextProvidedByUser } from '../assertPageContextProvidedByUser.js'
import { assertUsage, assertWarning, assertInfo, assert } from '../../utils/assert.js'
import { assertUsageUrlAbsolute } from '../../utils/parseUrl.js'
import { hasProp } from '../../utils/hasProp.js'
import { isObjectWithKeys } from '../../utils/isObjectWithKeys.js'
import { joinEnglish } from '../../utils/joinEnglish.js'
import { objectAssign } from '../../utils/objectAssign.js'
import { assertRouteParams, assertSyncRouting } from './resolveRouteFunction.js'
import pc from '@brillout/picocolors'
import type { PageContextBeforeRoute, PageContextAfterRoute } from './index.js'
import type { HookInternal } from '../hooks/getHook.js'
import { execHookSingleSync, type PageContextExecHook } from '../hooks/execHook.js'
import { getPageContextPublicShared } from '../getPageContextPublicShared.js'
import { isAbortError } from './abort.js'
import type { GlobalContextInternal } from '../createGlobalContextShared.js'

function execHookOnBeforeRoute(
  pageContext: PageContextBeforeRoute,
):
  | null
  | ({ _routingProvidedByOnBeforeRouteHook: true } & PageContextAfterRoute)
  | { _routingProvidedByOnBeforeRouteHook: false } {
  const pageContextFromOnBeforeRouteHook = {}
  if (!pageContext._globalContext._onBeforeRouteHook) return null
  let pageContextFromHook: ReturnType<typeof getPageContextFromHook>
  try {
    pageContextFromHook = getPageContextFromHook(pageContext._globalContext._onBeforeRouteHook, pageContext)
  } catch (err) {
    // `throw abort()` has no effect upon SSR and hydration: we ignore it and route as if onBeforeRoute() didn't throw
    if (isAbortError(err) && err._pageContextAbort._navAbort) {
      if (!globalThis.__VIKE__IS_CLIENT) {
        // abort() already shows a warning on the server-side
        return null
      }
      if ('isHydration' in pageContext && pageContext.isHydration) {
        assertInfo(false, '`throw abort()` has no effect during hydration', { onlyOnce: false })
        return null
      }
    }
    throw err
  }
  if (pageContextFromHook) {
    objectAssign(pageContextFromOnBeforeRouteHook, pageContextFromHook)
    if (
      hasProp(pageContextFromOnBeforeRouteHook, 'pageId', 'string') ||
      hasProp(pageContextFromOnBeforeRouteHook, 'pageId', 'null')
    ) {
      // We bypass Vike's routing
      if (!hasProp(pageContextFromOnBeforeRouteHook, 'routeParams')) {
        objectAssign(pageContextFromOnBeforeRouteHook, { routeParams: {} })
      } else {
        assert(hasProp(pageContextFromOnBeforeRouteHook, 'routeParams', 'object'))
      }
      objectAssign(pageContextFromOnBeforeRouteHook, {
        _routingProvidedByOnBeforeRouteHook: true as const,
      })
      return pageContextFromOnBeforeRouteHook
    }
  }
  objectAssign(pageContextFromOnBeforeRouteHook, {
    _routingProvidedByOnBeforeRouteHook: false as const,
  })
  return pageContextFromOnBeforeRouteHook
}

function getPageContextFromHook(
  onBeforeRouteHook: HookInternal,
  pageContext: PageContextExecHook & {
    urlOriginal: string
    _globalContext: GlobalContextInternal
  },
): null | {
  urlOriginal?: string
  urlLogical?: string
  pageId?: string | null
  routeParams?: Record<string, string>
} {
  const { hookReturn } = execHookSingleSync(
    onBeforeRouteHook,
    pageContext._globalContext,
    pageContext,
    getPageContextPublicShared,
  )
  assertSyncRouting(
    hookReturn,
    `The onBeforeRoute() hook ${onBeforeRouteHook.hookFilePath}`,
    'https://vike.dev/onBeforeRoute#async',
  )

  const errPrefix = `The onBeforeRoute() hook defined by ${onBeforeRouteHook.hookFilePath}`

  assertUsage(
    hookReturn === null ||
      hookReturn === undefined ||
      (isObjectWithKeys(hookReturn, ['pageContext'] as const) && hasProp(hookReturn, 'pageContext')),
    `${errPrefix} should return ${pc.cyan('null')}, ${pc.cyan('undefined')}, or a plain JavaScript object ${pc.cyan(
      '{ pageContext: { /* ... */ } }',
    )}`,
  )

  if (hookReturn === null || hookReturn === undefined) {
    return null
  }

  assertUsage(
    hasProp(hookReturn, 'pageContext', 'object'),
    `${errPrefix} returned ${pc.cyan('{ pageContext }')} but pageContext should be a plain JavaScript object.`,
  )

  if (hasProp(hookReturn.pageContext, 'pageId') && !hasProp(hookReturn.pageContext, 'pageId', 'null')) {
    const errPrefix2 = `${errPrefix} returned ${pc.cyan('{ pageContext: { pageId } }')} but ${pc.cyan(
      'pageId',
    )} should be` as const
    assertUsage(hasProp(hookReturn.pageContext, 'pageId', 'string'), `${errPrefix2} a string or null`)
    assertUsage(
      pageContext._globalContext._allPageIds.includes(hookReturn.pageContext.pageId),
      `${errPrefix2} ${joinEnglish(
        pageContext._globalContext._allPageIds.map((s) => pc.cyan(s)),
        'or',
      )}`,
    )
  }
  if (hasProp(hookReturn.pageContext, 'routeParams')) {
    assertRouteParams(
      hookReturn.pageContext,
      `${errPrefix} returned ${pc.cyan('{ pageContext: { routeParams } }')} but routeParams should`,
    )
  }

  const deprecatedReturn = (prop: 'url' | 'urlOriginal') =>
    `${errPrefix} returned ${pc.cyan(`{ pageContext: { ${prop} } }`)} which is deprecated. Return ${pc.cyan(
      '{ pageContext: { urlLogical } }',
    )} instead.`

  if (hasProp(hookReturn.pageContext, 'url')) {
    assertWarning(false, deprecatedReturn('url'), { onlyOnce: true })
    hookReturn.pageContext.urlLogical = hookReturn.pageContext.url
    delete hookReturn.pageContext.url
  }
  if (hasProp(hookReturn.pageContext, 'urlOriginal')) {
    assertWarning(false, deprecatedReturn('urlOriginal'), { onlyOnce: true })
    hookReturn.pageContext.urlLogical = hookReturn.pageContext.urlOriginal
    delete hookReturn.pageContext.urlOriginal
  }

  if (hasProp(hookReturn.pageContext, 'urlLogical')) {
    assertUsageUrlAbsolute(
      // We type-cast instead of assertUsage() validation in order to save client-side KBs
      hookReturn.pageContext.urlLogical as string,
      `${errPrefix} returned ${pc.cyan('{ pageContext: { urlLogical } }')} and ${pc.cyan('urlLogical')}`,
    )
  }

  assertPageContextProvidedByUser(hookReturn.pageContext, {
    hookFilePath: onBeforeRouteHook.hookFilePath,
    hookName: 'onBeforeRoute',
  })

  const pageContextAddendumHook = {}
  objectAssign(pageContextAddendumHook, hookReturn.pageContext)
  return pageContextAddendumHook
}
