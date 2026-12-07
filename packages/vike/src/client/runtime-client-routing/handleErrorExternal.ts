// On a high-level, upon a handleErrorExternal() call:
// 1. If the error is caused by firing the `pageContext.abortSignal` of the page it originates from => ignore it
// 2. Log the error (unless it's a `throw render()`/`throw redirect()`)
// 3. If a newer render replaced the page (or the user action) it originates from (as per `renderOrder`) => nothing to do
// 4. Otherwise, if the error page is shown and the error may originate from it => nothing to do (to avoid an infinite loop)
// 5. Otherwise, if the error is a `throw render()`/`throw redirect()` => apply it
// 6. Otherwise, render the error page

export { handleErrorExternal }

import { renderPageClient, type ErrExternalInfo } from './renderPageClient.js'
import { assertClientRouting } from '../../utils/assertRoutingType.js'
import { initClientRouter } from './initClientRouter.js'
import { assertUsage } from '../../utils/assert.js'
import { hasProp } from '../../utils/hasProp.js'
import { wrapFalsyError } from '../../utils/wrapFalsyError.js'
import type { PageContextClient } from '../../types/PageContext.js'
import '../assertEnvClient.js'

assertClientRouting()

/**
 * @experimental It can be removed at any time (even in a patch update).
 *
 * Let Vike handle an error thrown outside of Vike's hooks, as if a hook threw it: Vike tries to render the error page, or follows `throw render()` and `throw redirect()`.
 *
 * @param errExternal - The thrown value, e.g. the error of a UI component that threw after its page rendered.
 * @param options.pageContext - The `pageContext` of the page that threw, or, from a root error callback such as React's `onUncaughtError`, the `pageContext` you last gave to your UI framework.
 * @param options.userActionTimestamp - The `performance.now()` value of when the user action that led to the thrown value started, e.g. a click that calls the server. Vike then acts on the thrown value only if no navigation started after that action. Pass it instead of `pageContext`, or with it: it then takes precedence.
 */
async function handleErrorExternal(
  errExternal: unknown,
  options:
    | { pageContext: PageContextClient; userActionTimestamp?: number }
    | { pageContext?: PageContextClient; userActionTimestamp: number },
): Promise<void> {
  if (
    // Save client-side KBs
    globalThis.__VIKE__IS_DEV
  ) {
    const hasPageContext = !!options?.pageContext
    const hasUserActionTimestamp = options?.userActionTimestamp !== undefined
    assertUsage(
      hasPageContext || hasUserActionTimestamp,
      'Pass `pageContext`, `userActionTimestamp`, or both to handleErrorExternal()',
    )
    assertUsage(
      !hasPageContext || hasProp(options.pageContext, '_renderOrder'),
      'The `pageContext` passed to handleErrorExternal() should be a `pageContext` object provided by Vike',
    )
    assertUsage(
      !hasUserActionTimestamp || options.userActionTimestamp! <= performance.now(),
      '`userActionTimestamp` should be a `performance.now()` value (not `Date.now()`)',
    )
  }

  initClientRouter()

  await renderPageClient({
    scrollTarget: { preserveScroll: false },
    errExternalInfo: {
      errExternal: wrapFalsyError(errExternal), // A UI component can `throw null`
      pageContext: options.pageContext as ErrExternalInfo['pageContext'],
      userActionTimestamp: options.userActionTimestamp,
    },
    isClientSideNavigation: false,
    isTriggeredByUserAction: false, // The error may not originate from a user action (e.g. a component that throws upon hydration)
  })
}
