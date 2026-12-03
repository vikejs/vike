export { getErrorPageId }
export { isErrorPage }

// TO-DO/next-major-release: consider loading this file only for Client Routing

import { assertUsage } from '../utils/assert.js'
import { getPageConfig } from './page-configs/helpers.js'
import type { PageConfigRuntime } from '../types/PageConfig.js'

function getErrorPageId(pageConfigs: PageConfigRuntime[]): string | null {
  const errorPageConfigs = pageConfigs.filter((p) => p.isErrorPage)
  if (errorPageConfigs.length === 0) return null
  assertUsage(errorPageConfigs.length === 1, 'Only one error page can be defined')
  return errorPageConfigs[0]!.pageId
}

function isErrorPage(pageId: string, pageConfigs: PageConfigRuntime[]): boolean {
  return !!getPageConfig(pageId, pageConfigs).isErrorPage
}
