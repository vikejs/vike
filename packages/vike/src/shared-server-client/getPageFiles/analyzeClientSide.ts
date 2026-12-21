export { analyzeClientSide }

import { getConfigValueRuntime } from '../page-configs/getConfigValueRuntime.js'
import type { PageConfigRuntime } from '../../types/PageConfig.js'

function analyzeClientSide(pageConfig: PageConfigRuntime): {
  isClientRuntimeLoaded: boolean
  isClientRouting: boolean
} {
  const isClientRouting = getConfigValueRuntime(pageConfig, 'clientRouting', 'boolean')?.value ?? false
  const isClientRuntimeLoaded = getConfigValueRuntime(pageConfig, 'isClientRuntimeLoaded', 'boolean')?.value ?? false
  return { isClientRuntimeLoaded, isClientRouting }
}
