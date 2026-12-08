export { getGlobalContextClientInternal }
export type { GlobalContextClientInternalWithServerRouting }

import { getGlobalContextClientInternalSharedSync } from '../shared/getGlobalContextClientInternalShared.js'
import '../assertEnvClient.js'

type GlobalContextClientInternalWithServerRouting = ReturnType<typeof getGlobalContextClientInternal>

// The sync part of globalContext: the client-side +onCreateGlobalContext() hooks may still be running, see awaitOnCreateGlobalContextHooks()
function getGlobalContextClientInternal() {
  const globalContext = getGlobalContextClientInternalSharedSync()
  return globalContext
}
