export { execHookGuard }

import { getHookFromPageContext } from '../hooks/getHook.js'
import type { PageContextConfig } from '../getPageFiles.js'
import { execHookSingle, type PageContextExecHook } from '../hooks/execHook.js'

async function execHookGuard<PageContext extends PageContextExecHook & PageContextConfig>(
  pageContext: PageContext,
  getPageContextPublic: (pageConfig: PageContext) => PageContext,
): Promise<void> {
  const hook = getHookFromPageContext(pageContext, 'guard')

  if (!hook) return

  await execHookSingle(hook, pageContext, getPageContextPublic)
}
