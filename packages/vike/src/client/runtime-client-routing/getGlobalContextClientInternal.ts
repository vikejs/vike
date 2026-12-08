export { getGlobalContextClientInternal }
export type { GlobalContextClientInternal }

import {
  getGlobalContextClientInternalShared,
  getGlobalContextClientInternalSharedSync,
} from '../shared/getGlobalContextClientInternalShared.js'
import { loadPageRoutes } from '../../shared-server-client/route/loadPageRoutes.js'
import type { GlobalContextBase } from '../../shared-server-client/createGlobalContextShared.js'
import { objectAssign } from '../../utils/objectAssign.js'
import { wrapFalsyError } from '../../utils/wrapFalsyError.js'
import '../assertEnvClient.js'

type GlobalContextClientInternal = Awaited<ReturnType<typeof getGlobalContextClientInternal>>['globalContext']

async function getGlobalContextClientInternal() {
  let globalContext: Awaited<ReturnType<typeof getGlobalContextClientInternalShared>>
  let errGlobalContext: unknown
  try {
    globalContext = await getGlobalContextClientInternalShared()
  } catch (err) {
    // Creating globalContext failed (e.g. a +onCreateGlobalContext() hook threw an error) => we return globalContext as is, so that the error page can be rendered
    const globalContextAsIs = getGlobalContextClientInternalSharedSync()
    if (!globalContextAsIs) throw err
    globalContext = globalContextAsIs
    errGlobalContext = wrapFalsyError(err) // A user hook can `throw null`
  }
  objectAssign(globalContext, addGlobalContext(globalContext))
  return { globalContext, errGlobalContext }
}

function addGlobalContext(globalContext: GlobalContextBase) {
  const { pageRoutes, onBeforeRouteHook } = loadPageRoutes(globalContext._pageConfigs, globalContext._pageConfigGlobal)
  return {
    _pageRoutes: pageRoutes,
    _onBeforeRouteHook: onBeforeRouteHook,
  }
}
