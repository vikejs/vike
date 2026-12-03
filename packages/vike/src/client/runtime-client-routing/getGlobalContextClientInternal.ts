export { getGlobalContextClientInternal }
export { getGlobalContextClientInternalSync }
export type { GlobalContextClientInternal }

import {
  getGlobalContextClientInternalShared,
  getGlobalContextClientInternalSharedSync,
} from '../shared/getGlobalContextClientInternalShared.js'
import { loadPageRoutes } from '../../shared-server-client/route/loadPageRoutes.js'
import type { GlobalContextBase } from '../../shared-server-client/createGlobalContextShared.js'
import { objectAssign } from '../../utils/objectAssign.js'
import '../assertEnvClient.js'

type GlobalContextClientInternal = Awaited<ReturnType<typeof getGlobalContextClientInternal>>

async function getGlobalContextClientInternal() {
  const globalContext = await getGlobalContextClientInternalShared()
  return addGlobalContext(globalContext)
}

/** Returns `null` while the globalContext is being created: upon page load, and upon HMR. */
function getGlobalContextClientInternalSync(): GlobalContextClientInternal | null {
  const globalContext = getGlobalContextClientInternalSharedSync()
  if (!globalContext) return null
  return addGlobalContext(globalContext)
}

function addGlobalContext<GlobalContext extends GlobalContextBase>(globalContext: GlobalContext) {
  const { pageRoutes, onBeforeRouteHook } = loadPageRoutes(globalContext._pageConfigs, globalContext._pageConfigGlobal)
  objectAssign(globalContext, {
    _pageRoutes: pageRoutes,
    _onBeforeRouteHook: onBeforeRouteHook,
  })
  return globalContext
}
