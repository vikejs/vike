export { handleErrorExternal }

import { getPreviousPageContextAbortSignal, renderPageClient } from './renderPageClient.js'
import { isAbortSignalError } from '../../shared-server-client/isAbortSignalError.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import type { PageContextClient } from '../../types/PageContext.js'
import '../assertEnvClient.js'

assertClientRouting()

/** Let Vike handle an error thrown outside of Vike's hooks, as if a hook threw it: Vike tries to render the error page, or follows `throw render()` and `throw redirect()`.
 *
 * https://vike.dev/handleErrorExternal
 *
 * @param errExternal - The thrown value, e.g. the error of a UI component that threw after its page rendered.
 * @param options.pageContext - The `pageContext` of the page that threw, or, from a root error callback such as React's `onUncaughtError`, the `pageContext` you last gave to your UI framework. Defaults to Vike's latest `pageContext`, which belongs to the next page as soon as Vike calls its `+onRenderClient` hook.
 */
async function handleErrorExternal(errExternal: unknown, options?: { pageContext?: PageContextClient }): Promise<void> {
  initClientRouter()
  const pageContext = options?.pageContext
  const abortSignal = pageContext ? pageContext.abortSignal : getPreviousPageContextAbortSignal()
  // Caused by firing pageContext.abortSignal (e.g. the page's fetch() rejecting once the user navigates away) => expected, neither handled nor logged
  if (isAbortSignalError(errExternal, abortSignal)) return
  await renderPageClient({
    scrollTarget: { preserveScroll: false },
    errExternalInfo: { err: errExternal, abortSignal },
    isClientSideNavigation: false,
    isTriggeredByUserAction: false, // The error may not originate from a user action (e.g. a component that throws upon hydration)
  })
}
