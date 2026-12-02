export { handleExternalError }

import { getPreviousPageContextAbortSignal, renderPageClient } from './renderPageClient.js'
import { logErrorClient } from './logErrorClient.js'
import { isAbortSignalError } from '../../shared-server-client/isAbortSignalError.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import type { PageContextClient } from '../../types/PageContext.js'
import '../assertEnvClient.js'

assertClientRouting()

/** Let Vike handle an error thrown outside of Vike's hooks, as if a hook threw it: Vike tries to render the error page, or follows `throw render()` and `throw redirect()`.
 *
 * https://vike.dev/handleExternalError
 *
 * @param errExternal - The thrown value, e.g. the error of a UI component that threw after its page rendered.
 * @param options.pageContext - The `pageContext` of the page that threw. Defaults to Vike's latest `pageContext`, which belongs to the next page as soon as Vike calls its `+onRenderClient` hook.
 */
async function handleExternalError(errExternal: unknown, options?: { pageContext?: PageContextClient }): Promise<void> {
  initClientRouter()
  const pageContext = options?.pageContext
  const abortSignal = pageContext ? pageContext.abortSignal : getPreviousPageContextAbortSignal()
  // Caused by firing the throwing page's pageContext.abortSignal (e.g. its fetch() rejecting once the user navigates away) => expected, neither handled nor logged
  if (isAbortSignalError(errExternal, abortSignal)) return
  const errExternalInfo = { err: errExternal, isHandledByVike: false, abortSignal }
  await renderPageClient({
    scrollTarget: { preserveScroll: false },
    errExternalInfo,
    isClientSideNavigation: false, // A fullPageLoad() to the URL of the page that threw can lead to an infinite reload loop
    triggeredByUserAction: false, // The error may not originate from a user action (e.g. a component that throws upon hydration)
  })
  // renderPageClient() returned without handing the error to onErrorHandler() (e.g. the page that threw is being replaced) => log it here
  if (!errExternalInfo.isHandledByVike) logErrorClient(errExternal, abortSignal)
}
