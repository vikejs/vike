export { execHookOnRenderClient }
export type { PageContextBeforeRenderClient }

import { assert, assertUsage } from '../../utils/assert.js'
import { getHookFromPageContext } from '../../shared-server-client/hooks/getHook.js'
import type { PageContextConfig } from '../../shared-server-client/getPageFiles.js'
import { execHookSingle } from '../../shared-server-client/hooks/execHook.js'
import type { GlobalContextClientInternalShared } from './getGlobalContextClientInternalShared.js'
import type { PageContextCreatedClient } from '../runtime-client-routing/createPageContextClient.js'
import type { PageContextCreatedClient_ServerRouting } from '../runtime-server-routing/createPageContextClient.js'
import '../assertEnvClient.js'

type PageContextCreatedClientShared = PageContextCreatedClient | PageContextCreatedClient_ServerRouting

type PageContextBeforeRenderClient = {
  urlOriginal?: string
  urlPathname?: string
  pageId: string
  _globalContext: GlobalContextClientInternalShared
} & PageContextCreatedClientShared &
  PageContextConfig

async function execHookOnRenderClient<PageContext extends PageContextBeforeRenderClient>(
  pageContext: PageContext,
  getPageContextPublic: (pageContext: PageContext) => PageContext,
): Promise<void> {
  const hook = getHookFromPageContext(pageContext, 'onRenderClient')

  if (!hook) {
    const urlToShowToUser = getUrlToShowToUser(pageContext)
    assert(urlToShowToUser)
    assertUsage(
      false,
      `No onRenderClient() hook defined for URL '${urlToShowToUser}', but it's needed, see https://vike.dev/onRenderClient`,
    )
  }

  // We don't use a try-catch wrapper because rendering errors are usually handled by the UI framework. (E.g. React's Error Boundaries.)
  await execHookSingle(hook, pageContext, getPageContextPublic)
}

function getUrlToShowToUser(pageContext: { urlOriginal?: string; urlPathname?: string }): string {
  let url: string | undefined
  // try/catch to avoid passToClient assertUsage() (although: this may not be needed anymore, since we're now accessing pageContext and not pageContextPublic)
  try {
    url =
      // Client Routing
      pageContext.urlPathname ??
      // Server Routing
      pageContext.urlOriginal
  } catch {}
  url = url ?? window.location.href
  return url
}
