export { handleErrorExternal }

import { renderPageClient, type ErrExternalInfo } from './renderPageClient.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import { assertUsage } from '../../utils/assert.js'
import type { PageContextClient } from '../../types/PageContext.js'
import '../assertEnvClient.js'

assertClientRouting()

/** Let Vike handle an error thrown outside of Vike's hooks, as if a hook threw it: Vike tries to render the error page, or follows `throw render()` and `throw redirect()`.
 *
 * https://vike.dev/handleErrorExternal
 *
 * @param errExternal - The thrown value, e.g. the error of a UI component that threw after its page rendered.
 * @param options.pageContext - The `pageContext` of the page that threw, or, from a root error callback such as React's `onUncaughtError`, the `pageContext` you last gave to your UI framework.
 * @param options.timestamp - Instead of `pageContext`: the `performance.now()` value of when the action that led to the thrown value started, e.g. a call to the server. Vike then acts on the thrown value only if no navigation started after that action.
 */
async function handleErrorExternal(
  errExternal: unknown,
  options: { pageContext: PageContextClient; timestamp?: undefined } | { timestamp: number; pageContext?: undefined },
): Promise<void> {
  const hasPageContext = !!options?.pageContext
  const hasTimestamp = options?.timestamp !== undefined
  assertUsage(hasPageContext !== hasTimestamp, 'Pass either `pageContext` or `timestamp` to handleErrorExternal()')
  initClientRouter()
  await renderPageClient({
    scrollTarget: { preserveScroll: false },
    errExternalInfo: {
      err: errExternal,
      pageContext: options.pageContext as ErrExternalInfo['pageContext'],
      timestamp: options.timestamp,
    },
    isClientSideNavigation: false,
    isTriggeredByUserAction: false, // The error may not originate from a user action (e.g. a component that throws upon hydration)
  })
}
