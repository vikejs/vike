export { isClientSideRoutable }

import { getPageConfig } from '../../shared-server-client/page-configs/helpers.js'
import { analyzeClientSide } from '../../shared-server-client/getPageFiles/analyzeClientSide.js'
import type { GlobalContextClientInternal } from './getGlobalContextClientInternal.js'
import '../assertEnvClient.js'

function isClientSideRoutable(
  pageId: string,
  pageContext: {
    _globalContext: GlobalContextClientInternal
  },
): boolean {
  const pageConfig = getPageConfig(pageId, pageContext._globalContext._pageConfigs)
  const { isClientRuntimeLoaded, isClientRouting } = analyzeClientSide(pageConfig)
  return isClientRuntimeLoaded && isClientRouting
}
