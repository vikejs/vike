export { isClientSideRoutable }

import { findPageConfig } from '../../shared-server-client/page-configs/findPageConfig.js'
import { analyzeClientSide } from '../../shared-server-client/getPageFiles/analyzeClientSide.js'
import type { GlobalContextClientInternal } from './getGlobalContextClientInternal.js'
import { assert } from '../../utils/assert.js'
import '../assertEnvClient.js'

function isClientSideRoutable(
  pageId: string,
  pageContext: {
    _globalContext: GlobalContextClientInternal
  },
): boolean {
  const pageConfig = findPageConfig(pageContext._globalContext._pageConfigs, pageId)
  assert(pageConfig)
  const { isClientRuntimeLoaded, isClientRouting } = analyzeClientSide(pageConfig)
  return isClientRuntimeLoaded && isClientRouting
}
