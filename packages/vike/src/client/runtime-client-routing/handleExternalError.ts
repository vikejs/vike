export { handleExternalError }

import { getPreviousPageContextAbortSignal, renderPageClient } from './renderPageClient.js'
import { logErrorClient } from './logErrorClient.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import '../assertEnvClient.js'

assertClientRouting()

/** Let Vike handle an error thrown outside of Vike's hooks, as if a hook threw it: Vike tries to render the error page, or follows `throw render()` and `throw redirect()`.
 *
 * https://vike.dev/handleExternalError
 *
 * @param errExternal - The thrown value, e.g. the error of a UI component that threw after its page rendered.
 */
async function handleExternalError(errExternal: unknown): Promise<void> {
  initClientRouter()
  // To skip logging an error caused by firing the throwing page's pageContext.abortSignal (e.g. its fetch() rejecting once the user navigates away)
  const abortSignal = getPreviousPageContextAbortSignal()
  const errExternalInfo = { err: errExternal, isHandled: false }
  await renderPageClient({
    scrollTarget: { preserveScroll: false },
    errExternalInfo,
    isClientSideNavigation: false, // Nothing navigated
  })
  // Not handled by onErrorHandler() (which logs it) => logged here, whichever early return of renderPageClient() dropped it
  if (!errExternalInfo.isHandled) logErrorClient(errExternal, abortSignal)
}
