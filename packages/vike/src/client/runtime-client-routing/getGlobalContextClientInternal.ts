export { getGlobalContextClientInternal }
export { awaitOnCreateGlobalContextHooks }
export type { GlobalContextClientInternal }

import {
  getGlobalContextClientInternalShared,
  getGlobalContextClientInternalSharedSync,
} from '../shared/getGlobalContextClientInternalShared.js'
import { loadPageRoutes } from '../../shared-server-client/route/loadPageRoutes.js'
import type { GlobalContextBase } from '../../shared-server-client/createGlobalContextShared.js'
import { objectAssign } from '../../utils/objectAssign.js'
import '../assertEnvClient.js'

type GlobalContextClientInternal = ReturnType<typeof getGlobalContextClientInternal>

// The sync part of globalContext: the client-side +onCreateGlobalContext() hooks may still be running, see awaitOnCreateGlobalContextHooks()
function getGlobalContextClientInternal() {
  const globalContext = getGlobalContextClientInternalSharedSync()
  objectAssign(globalContext, addGlobalContext(globalContext))
  return globalContext
}

// The async part of globalContext: waits until the client-side +onCreateGlobalContext() hooks are done
async function awaitOnCreateGlobalContextHooks() {
  await getGlobalContextClientInternalShared()
}

function addGlobalContext(globalContext: GlobalContextBase) {
  const { pageRoutes, onBeforeRouteHook } = loadPageRoutes(globalContext._pageConfigs, globalContext._pageConfigGlobal)
  return {
    _pageRoutes: pageRoutes,
    _onBeforeRouteHook: onBeforeRouteHook,
  }
}
