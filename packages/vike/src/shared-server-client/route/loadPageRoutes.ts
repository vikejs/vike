export { loadPageRoutes }
export { loadPageRoutesSync }
export type { PageRoutes }
export type { RouteType }

import { assert } from '../../utils/assert.js'
import { isArray } from '../../utils/isArray.js'
import { isCallable } from '../../utils/isCallable.js'
import type { PageConfigRuntime, PageConfigGlobalRuntime } from '../../types/PageConfig.js'
import { getConfigValueRuntime } from '../page-configs/getConfigValueRuntime.js'
import { getDefinedAtString } from '../page-configs/getConfigDefinedAt.js'
import { warnDeprecatedAllowKey } from './resolveRouteFunction.js'
import { getHookFromPageConfigGlobal, type HookInternal } from '../hooks/getHook.js'

type PageRoute = {
  pageId: string
  comesFromV1PageConfig: boolean
} & (
  | { routeString: string; routeDefinedAtString: null; routeType: 'FILESYSTEM'; routeFilesystemDefinedBy: string }
  | { routeString: string; routeDefinedAtString: string; routeType: 'STRING' }
  | {
      routeFunction: (arg: unknown) => unknown
      routeFunctionFilePath: string
      routeDefinedAtString: string
      routeType: 'FUNCTION'
    }
)
type PageRoutes = PageRoute[]
type RouteType = 'STRING' | 'FUNCTION' | 'FILESYSTEM'

async function loadPageRoutes(
  // Remove all arguments and use GlobalContextServerInternal instead?
  pageConfigs: PageConfigRuntime[],
  pageConfigGlobal: PageConfigGlobalRuntime,
): Promise<{ pageRoutes: PageRoutes; onBeforeRouteHook: null | HookInternal }> {
  // TO-DO/next-major-release: remove this function, rename loadPageRoutesSync() to loadPageRoutes()
  return loadPageRoutesSync(pageConfigs, pageConfigGlobal)
}
function loadPageRoutesSync(
  // Remove all arguments and use GlobalContextServerInternal instead?
  pageConfigs: PageConfigRuntime[],
  pageConfigGlobal: PageConfigGlobalRuntime,
): { pageRoutes: PageRoutes; onBeforeRouteHook: null | HookInternal } {
  const onBeforeRouteHook = getHookFromPageConfigGlobal(pageConfigGlobal, 'onBeforeRoute')
  const pageRoutes = getPageRoutes(pageConfigs)
  return { pageRoutes, onBeforeRouteHook }
}

function getPageRoutes(pageConfigs: PageConfigRuntime[]): PageRoutes {
  const pageRoutes: PageRoutes = []

  const comesFromV1PageConfig = true
  pageConfigs
    .filter((p) => !p.isErrorPage)
    .forEach((pageConfig) => {
      const pageId = pageConfig.pageId

      let pageRoute: null | PageRoute = null
      {
        const configName = 'route'
        const configValue = getConfigValueRuntime(pageConfig, configName)
        if (configValue) {
          const route = configValue.value
          assert(configValue.definedAtData)
          const definedAtString = getDefinedAtString(configValue.definedAtData, configName)
          if (typeof route === 'string') {
            pageRoute = {
              pageId,
              comesFromV1PageConfig,
              routeString: route,
              routeDefinedAtString: definedAtString,
              routeType: 'STRING',
            }
          } else {
            const { definedAtData } = configValue
            assert(!isArray(definedAtData) && !definedAtData.definedBy)
            const { filePathToShowToUser } = definedAtData
            assert(filePathToShowToUser)
            assert(isCallable(route))
            // TO-DO/next-major-release: remove
            if (getConfigValueRuntime(pageConfig, 'iKnowThePerformanceRisksOfAsyncRouteFunctions', 'boolean'))
              warnDeprecatedAllowKey()
            pageRoute = {
              pageId,
              comesFromV1PageConfig,
              routeFunction: route,
              routeFunctionFilePath: filePathToShowToUser,
              routeDefinedAtString: definedAtString,
              routeType: 'FUNCTION',
            }
          }
        }
      }

      if (!pageRoute) {
        const { routeFilesystem } = pageConfig
        assert(routeFilesystem)
        const { routeString, definedAtLocation } = routeFilesystem
        assert(routeFilesystem.routeString.startsWith('/'))
        pageRoute = {
          pageId,
          routeFilesystemDefinedBy: definedAtLocation,
          comesFromV1PageConfig,
          routeString,
          routeDefinedAtString: null,
          routeType: 'FILESYSTEM',
        }
      }

      assert(pageRoute)
      pageRoutes.push(pageRoute)
    })

  return pageRoutes
}
