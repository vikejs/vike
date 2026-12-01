export { navigate }
export { reload }
export { handleExternalError }

// import { modifyUrlSameOrigin, ModifyUrlSameOriginOptions } from '../../shared/modifyUrlSameOrigin.js'
import { getCurrentUrl } from '../shared/getCurrentUrl.js'
import { normalizeUrlArgument } from './normalizeUrlArgument.js'
import { getPreviousPageContextAbortSignal, renderPageClient } from './renderPageClient.js'
import { logErrorClient } from './logErrorClient.js'
import type { ScrollTarget } from './setScrollPosition.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import '../assertEnvClient.js'

assertClientRouting()

type Options = /*ModifyUrlSameOriginOptions &*/ {
  // url?: string // or name it `href?: string` instead?
  keepScrollPosition?: boolean
  overwriteLastHistoryEntry?: boolean
  pageContext?: Record<string, unknown>
}

/** Programmatically navigate to a new page.
 *
 * https://vike.dev/navigate
 *
 * @param url - The URL of the new page.
 * @param keepScrollPosition - Don't scroll to the top of the page, instead keep the current scroll position.
 * @param overwriteLastHistoryEntry - Don't create a new entry in the browser's history, instead let the new URL replace the current URL. (This effectively removes the current URL from the browser history).
 */
async function navigate(url: string, options?: Options): Promise<void> {
  // let url = normalizeUrlArgument(options.url ?? getCurrentUrl(), 'navigate')
  // url = modifyUrlSameOrigin(url, options)
  normalizeUrlArgument(url, 'navigate')

  // Ensure initClientRouter() is called before navigate() — otherwise race condition when +client.js calls navigate() before initClientRouter() is called in runtime-client-routing/entry.ts
  initClientRouter()

  const { keepScrollPosition, overwriteLastHistoryEntry, pageContext } = options ?? {}
  const scrollTarget: ScrollTarget = { preserveScroll: keepScrollPosition ?? false }
  await renderPageClient({
    scrollTarget,
    urlOriginal: url,
    overwriteLastHistoryEntry,
    pageContextInitClient: pageContext,
  })
}

async function reload(): Promise<void> {
  await navigate(getCurrentUrl())
}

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
    isErrExternalRecovery: true,
    isClientSideNavigation: false, // Nothing navigated
  })
  // Not handled by onErrorHandler() (which logs it) => logged here, whichever early return of renderPageClient() dropped it
  if (!errExternalInfo.isHandled) logErrorClient(errExternal, abortSignal)
}
