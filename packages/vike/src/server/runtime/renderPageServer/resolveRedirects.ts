export { resolveRedirects }
export { getStaticRedirectsForPrerender }

// For ./resolveRedirects.spec.ts
export { resolveRouteStringRedirect }

import { assert, assertUsage, assertWarning } from '../../../utils/assert.js'
import {
  isUrlExternal,
  isUrlRedirectTarget,
  assertUsageUrlRedirectTarget,
  encodeReservedCharacters,
} from '../../../utils/parseUrl.js'
import { resolveUrlPathname } from '../../../shared-server-client/route/resolveUrlPathname.js'
import {
  assertRouteString,
  isStaticRouteString,
  resolveRouteString,
} from '../../../shared-server-client/route/resolveRouteString.js'
import pc from '@brillout/picocolors'
import '../../assertEnvServer.js'

const redirectsErrPrefix = '[+redirects]'

function resolveRedirects(redirectsAll: Record<string, string>[], urlPathname: string): null | string {
  const redirects = merge(redirectsAll)
  for (const [urlSource, urlTarget] of Object.entries(redirects)) {
    const urlResolved = resolveRouteStringRedirect(urlSource, urlTarget, urlPathname)
    if (urlResolved) return urlResolved
  }
  return null
}

function getStaticRedirectsForPrerender(
  redirectsAll: Record<string, string>[],
  showWarningUponDynamicRedirects: boolean,
): Record<string, string> {
  const redirects = merge(redirectsAll)
  const redirectsStatic: Record<string, string> = {}
  for (const [urlSource, urlTarget] of Object.entries(redirects)) {
    assertRedirect(urlSource, urlTarget)
    if (isStaticRouteString(urlSource)) {
      redirectsStatic[urlSource] = urlTarget
    } else if (showWarningUponDynamicRedirects) {
      assertWarning(
        false,
        `Dynamic redirect ${pc.cyan(urlSource)} -> ${pc.cyan(urlTarget)} cannot be pre-rendered. You can remove this warning by setting +prerender.partial to true (https://vike.dev/prerender#partial).`,
        { onlyOnce: true },
      )
    }
  }
  return redirectsStatic
}

function resolveRouteStringRedirect(urlSource: string, urlTarget: string, urlPathname: string): null | string {
  assertRedirect(urlSource, urlTarget)
  const match = resolveRouteString(urlSource, urlPathname)
  if (!match) return null
  if (resolveUrlPathname(urlTarget, match.routeParams) === urlPathname) return null
  const routeParamsEncoded = Object.fromEntries(
    Object.entries(match.routeParams).map(([key, val]) => {
      const valEncoded = encodeReservedCharacters(val) // Otherwise `/tag/c%23` is redirected to `/tags/c#` instead of `/tags/c%23`
      return [key, valEncoded]
    }),
  )
  const urlResolved = resolveUrlPathname(urlTarget, routeParamsEncoded)
  assert(isUrlRedirectTarget(urlResolved))
  return urlResolved
}

function assertRedirect(urlSource: string, urlTarget: string) {
  assertRouteString(urlSource, `${redirectsErrPrefix} Invalid`)
  // Is allowing any protocol a safety issue? https://github.com/vikejs/vike/pull/1292#issuecomment-1828043917
  assertUsageUrlRedirectTarget(urlTarget, `${redirectsErrPrefix} The URL redirection target`, true)
  assertParams(urlSource, urlTarget)
}

function assertParams(urlSource: string, urlTarget: string) {
  const routeSegments = urlTarget.split('/')
  routeSegments.forEach((routeSegment) => {
    // An external URL can have a segment that starts with `@` but isn't a parameter, e.g. https://www.youtube.com/@vike
    const isParam = routeSegment.startsWith('@') && !isUrlExternal(urlTarget)
    if (isParam || routeSegment.startsWith('*')) {
      const segments = urlSource.split('/')
      assertUsage(
        segments.includes(routeSegment),
        `${redirectsErrPrefix} The redirection source URL ${pc.string(urlSource)} is missing the URL parameter ${pc.string(
          routeSegment,
        )} used by the redirection target URL ${pc.string(urlTarget)}`,
      )
    }
  })
}

type Obj = Record<string, string>
function merge(objs: (Obj | undefined)[]): Obj {
  const obj: Record<string, string> = {}
  objs.forEach((e) => {
    Object.assign(obj, e)
  })
  return obj
}
