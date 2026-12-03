export { getGlobalContextClientInternal }
export type { GlobalContextClientInternal }

import { getGlobalContextClientInternalShared } from '../shared/getGlobalContextClientInternalShared.js'
import { loadPageRoutes } from '../../shared-server-client/route/loadPageRoutes.js'
import type { GlobalContextBase } from '../../shared-server-client/createGlobalContextShared.js'
import { objectAssign } from '../../utils/objectAssign.js'
import '../assertEnvClient.js'

type GlobalContextClientInternal = Awaited<ReturnType<typeof getGlobalContextClientInternal>>

async function getGlobalContextClientInternal() {
  const globalContext = await getGlobalContextClientInternalShared()
  objectAssign(globalContext, addGlobalContext(globalContext))
  return globalContext
}

function addGlobalContext(globalContext: GlobalContextBase) {
  const { pageRoutes, onBeforeRouteHook } = loadPageRoutes(globalContext._pageConfigs, globalContext._pageConfigGlobal)
  return {
    _pageRoutes: pageRoutes,
    _onBeforeRouteHook: onBeforeRouteHook,
  }
}
