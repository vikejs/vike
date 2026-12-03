export { resolveRouteFunction }
export { assertRouteParams }
export { assertSyncRouting }

import type { PageContextUrlInternal } from '../getPageContextUrlComputed.js'
import { execHookSingleSync } from '../hooks/execHook.js'
import { getPageContextPublicShared } from '../getPageContextPublicShared.js'
import { assert, assertUsage } from '../../utils/assert.js'
import { hasProp } from '../../utils/hasProp.js'
import { isPlainObject } from '../../utils/isPlainObject.js'
import { isPromise } from '../../utils/isPromise.js'
import pc from '@brillout/picocolors'

function resolveRouteFunction(
  routeFunction: (arg: unknown) => unknown,
  pageContext: PageContextUrlInternal,
  routeFunctionFilePath: string,
): null | {
  precedence: number | null
  routeParams: Record<string, string>
} {
  let { hookReturn: result } = execHookSingleSync(
    {
      hookFn: routeFunction,
      hookFilePath: routeFunctionFilePath,
      hookName: 'route',
    },
    pageContext._globalContext,
    pageContext,
    getPageContextPublicShared,
  )
  assertSyncRouting(result, `The Route Function ${routeFunctionFilePath}`, 'https://vike.dev/route-function#async')
  if (result === false) {
    return null
  }
  if (result === true) {
    result = {}
  }
  assertUsage(
    isPlainObject(result),
    `The Route Function ${routeFunctionFilePath} should return a boolean or a plain JavaScript object (but it's ${pc.cyan(
      `typeof result === ${JSON.stringify(typeof result)}`,
    )} instead)`,
  )

  // AFAICT this return interface is superfluous. Should we soft-deprecate it and remove it?
  if ('match' in result) {
    const { match } = result
    assertUsage(
      typeof match === 'boolean',
      `The ${pc.cyan('match')} value returned by the Route Function ${routeFunctionFilePath} should be a boolean.`,
    )
    if (!match) {
      return null
    }
  }

  let precedence = null
  if ('precedence' in result) {
    precedence = result.precedence
    assertUsage(
      typeof precedence === 'number',
      `The ${pc.cyan('precedence')} value returned by the Route Function ${routeFunctionFilePath} should be a number.`,
    )
  }

  assertRouteParams(
    result,
    `The ${pc.cyan('routeParams')} object returned by the Route Function ${routeFunctionFilePath} should`,
  )
  const routeParams: Record<string, string> = result.routeParams || {}

  assertUsage(
    !('pageContext' in result),
    `Providing ${pc.cyan(
      'pageContext',
    )} in Route Functions is prohibited, see https://vike.dev/route-function#cannot-provide-pagecontext`,
  )

  assert(isPlainObject(routeParams))
  Object.keys(result).forEach((key) => {
    assertUsage(
      key === 'match' || key === 'routeParams' || key === 'precedence',
      `The Route Function ${routeFunctionFilePath} returned an object with an unknown property ${pc.cyan(
        key,
      )} (the known properties are ${pc.cyan('match')}, ${pc.cyan('routeParams')}, and ${pc.cyan('precedence')})`,
    )
  })

  return {
    precedence,
    routeParams,
  }
}

// Routing is synchronous: it enables Vike to synchronously route and commit a client-side navigation (e.g. upon a link click)
function assertSyncRouting(res: unknown, errPrefix: string, docsUrl: string) {
  assertUsage(!isPromise(res), `${errPrefix} returned a promise, but it should be synchronous, see ${docsUrl}`)
}

function assertRouteParams<T>(
  result: T,
  errPrefix: `${string} should`,
): asserts result is T & { routeParams?: Record<string, string> } {
  assert(errPrefix.endsWith(' should'))
  if (!hasProp(result, 'routeParams')) {
    return
  }
  assertUsage(hasProp(result, 'routeParams', 'string{}'), `${errPrefix} be ${pc.bold('Record<string, string>')}`)
}
