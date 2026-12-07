export { renderPageClient }
export { renderErrorExternal }
export { reloadFrontendUponUserAction }
export { getPageContextClient }
export { createPageContextFromServer_experimentalRSC }
export type { PageContextBegin }
export type { PageContextInternalClientAfterRender }
export type { ErrExternalInfo }

import { assert, assertInfo, assertUsage, assertWarning } from '../../utils/assert.js'
import { catchInfiniteLoop } from '../../utils/catchInfiniteLoop.js'
import { genPromise } from '../../utils/genPromise.js'
import { getGlobalObject } from '../../utils/getGlobalObject.js'
import { hasProp } from '../../utils/hasProp.js'
import { isCallable } from '../../utils/isCallable.js'
import { isReact } from '../../utils/isReact.js'
import { objectAssign } from '../../utils/objectAssign.js'
import {
  isInfiniteReloadLoopSafe,
  fullPageLoad,
  fullPageLoadOrRenderErrorPage,
  type PageContextFullPageLoadOrRenderErrorPage,
} from '../../utils/fullPageLoad.js'
import { updateType } from '../../utils/updateType.js'
import { wrapFalsyError } from '../../utils/wrapFalsyError.js'
import {
  getPageContextFromHooksClient,
  getPageContextFromHooksServer,
  getPageContextFromHooksClient_firstRender,
  getPageContextFromHooksServer_firstRender,
  getPageContextFromHooksServer_errorPage,
  type PageContextFromHooksServer,
  setPageContextInitIsPassedToClient,
  processPageContextFromServer,
} from './getPageContextFromHooks.js'
import { createPageContextClient, type PageContextCreatedClient } from './createPageContextClient.js'
import {
  addLinkPrefetchHandlers,
  addLinkPrefetchHandlers_unwatch,
  addLinkPrefetchHandlers_watch,
  getPageContextPrefetched,
  populatePageContextPrefetchCache,
} from './prefetch.js'
import { type PageContextBeforeRenderClient, execHookOnRenderClient } from '../shared/execHookOnRenderClient.js'
import {
  isErrorFetchingStaticAssets,
  loadPageConfigsLazyClientSide,
  PageContext_loadPageConfigsLazyClientSide,
} from '../shared/loadPageConfigsLazyClientSide.js'
import { changeUrl, saveScrollPosition, undoHistoryNavigation } from './history.js'
import {
  addNewPageContextAborted,
  type ErrorAbort,
  getPageContextAddendumAbort,
  isAbortError,
  logAbort,
  type PageContextAbort,
  type PageContextAborted,
} from '../../shared-server-client/route/abort.js'
import { route } from '../../shared-server-client/route/index.js'
import { forkPageContext } from '../../shared-server-client/forkPageContext.js'
import { isClientSideRoutable } from './isClientSideRoutable.js'
import { isScrollPosition, setScrollPosition, type ScrollTarget } from './setScrollPosition.js'
import { scrollRestoration_initialRenderIsDone } from './scrollRestoration.js'
import { getErrorPageId, isErrorPage } from '../../shared-server-client/error-page.js'
import type { PageContextConfig } from '../../shared-server-client/getPageFiles.js'
import { setPageContextCurrent } from './getPageContextCurrent.js'
import { getRouteStringParameterList } from '../../shared-server-client/route/resolveRouteString.js'
import { getCurrentUrl } from '../shared/getCurrentUrl.js'
import type { PageContextClient, PageContextInternalClient } from '../../types/PageContext.js'
import { execHookList, execHook } from '../../shared-server-client/hooks/execHook.js'
import { type PageContextPublicClient, getPageContextPublicClient } from './getPageContextPublicClient.js'
import { getHooksFromPageContextNew } from '../../shared-server-client/hooks/getHook.js'
import { getPageContextPublicClientMinimal } from '../shared/getPageContextPublicClientShared.js'
import type { VikeGlobalInternal } from '../../types/VikeGlobalInternal.js'
import { logErrorClient } from './logErrorClient.js'
import { isAbortSignalError } from '../../shared-server-client/isAbortSignalError.js'
import '../assertEnvClient.js'

type PageContextInternalClientAfterRender = NonNullable<Awaited<ReturnType<typeof renderPageClient>>>

const globalObject = getGlobalObject<{
  reloadFrontend?: true
  renderOrderCurrent?: RenderOrder // The current render, used for abortIfOutdated()
  renderOrderIncCounter: Map<number, number> // The last `renderOrder.inc` per `renderOrder.userActionTimestamp`
  onRenderClientPreviousPromise?: Promise<unknown>
  abortController?: AbortController
  isHydrationRenderCalled?: true
  isFirstRenderDone?: true // Isn't necessarily hydrating (when +hydrationCanBeAborted)
  isTransitioning?: true
  //https://vike.dev/pageContext#previousPageContext
  previousPageContext?: PreviousPageContext
  renderedPageContext?: PageContextInternalClient &
    PageContext_loadPageConfigsLazyClientSide & {
      previousPageContext: PreviousPageContext | null
      _previousPageContextInternal?: PreviousPageContext
    }
  currentPageContext?: Record<string, unknown>
  hydrationAwaitPromise: Promise<void>
  hydrationAwaitPromiseResolve: () => void
}>(
  'renderPageClient.ts',
  (() => {
    const { promise: hydrationAwaitPromise, resolve: hydrationAwaitPromiseResolve } = genPromise()
    return {
      hydrationAwaitPromise,
      hydrationAwaitPromiseResolve,
      renderOrderIncCounter: new Map(),
    }
  })(),
)
type PreviousPageContext = { pageId: string } & PageContextConfig &
  PageContextRouted &
  PageContextCreatedClient &
  PageContextPublicClient & { _renderOrder: RenderOrder; _previousPageContextInternal?: PreviousPageContext }
type PageContextRouted = { pageId: string; routeParams: Record<string, string> }

type PageContextBegin = Awaited<ReturnType<typeof getPageContextBegin>>
type PageContextFromRoute = ReturnType<typeof route>

/** For handling concurrent renders. (Which render is the newest one superseding the others.) */
type RenderOrder = {
  /** The time when the render was initiated. (Ideally the time of the user action that triggered the render.) */
  userActionTimestamp: number
  /** Tie-breaker for renders with same `userActionTimestamp` */
  inc: number
  /** Is the hydration render (or a render from `throw redirect()`/`throw render()` during hydration) */
  isHydration: boolean
}

// An error thrown outside of Vike's hooks, passed via handleErrorExternal()
type ErrExternalInfo = {
  errExternal: unknown
  pageContext: (PageContextClient & { _renderOrder: RenderOrder }) | undefined
  userActionTimestamp: number | undefined
}

type RenderArgs = {
  isHydration?: boolean // Is a misnomer for SPA pages (but the logic remains the same)
  isClientSideNavigation: boolean
  isTriggeredByUserAction: boolean // Whether the render originates from a user action (e.g. click on a button)
  scrollTarget: ScrollTarget
  isBackwardNavigation?: boolean | null // `null` when window.history.state.timestamp is missing
  isHistoryNavigation?: true
  urlOriginal?: string
  overwriteLastHistoryEntry?: boolean
  renderOrder?: RenderOrder // A redirect or rewrite continues the original navigation — handleErrorExternal() passes createRenderOrderErrExternal()
  pageContextsAborted?: PageContextAborted[]
  doNotReRenderIfSamePage?: boolean // Vike shouldn't re-render the page — let the user handle it, see initOnPopState.ts
  pageContextInitClient?: Record<string, unknown>
}

type RenderArgsResolved = ReturnType<typeof resolveRenderArgs>

// What a rendering shows: the page that routing found, or the error page of `err` (or what its `throw render()` or `throw redirect()` points to)
type RenderTarget = { pageContextFromRoute: PageContextFromRoute } | { err: unknown }
// The pageContext of a rendering after it took its place in the render order: the page's pageContext, or the error page's
type PageContextRendering = PageContextBegin &
  ReturnType<typeof handleConcurrency> & { _previousPageContextInternal: PreviousPageContext | undefined }

// Renders the page of a URL: upon hydration, client-side navigation, and `throw render('/some-url')` / `throw redirect('/some-url')`
async function renderPageClient(renderArgs: RenderArgs) {
  catchInfiniteLoop('renderPageClient()')

  const renderArgsResolved = resolveRenderArgs(renderArgs)
  const { isHydration, isBackwardNavigation, isHistoryNavigation } = renderArgsResolved

  // NOT-REALLY-ASYNC: it's only async in development (it retrieves globalContext which is async only in dev)
  const pageContext = await getPageContextBegin(
    renderArgsResolved,
    {
      urlOriginal: renderArgsResolved.urlOriginal,
      pageContextsAborted: renderArgsResolved.pageContextsAborted,
      _renderOrder: renderArgsResolved.renderOrder,
      _abortController: new AbortController(),
      _isUrlChange: renderArgsResolved.isUrlChange,
    },
    isHydration,
    false,
  )

  // Get pageContext serialized in <script id="vike_pageContext" type="application/json">
  // - ORDER: we do it before routing, to provide a maximum of information to Route Functions and +onBeforeRoute
  if (isHydration) {
    // NOT-REALLY-ASYNC: it's only async once for `await import('./streamedValues.js')` (and only if needed)
    const pageContextSerialized = await getPageContextFromHooksServer_firstRender(pageContext.abortSignal)
    assert(!('urlOriginal' in pageContextSerialized)) // TO-DO/eventually: create helper assertPageContextFromHook()
    objectAssign(pageContext, pageContextSerialized)
    // TO-DO/pageContext-prefetch: remove or change, because this only makes sense for a pre-rendered page
    populatePageContextPrefetchCache(pageContext, { pageContextFromHooksServer: pageContextSerialized })
  }

  // Route
  // - We must also run it upon hydration to call the onBeforeRoute() hook, which is needed for i18n URL locale extraction.
  // - ORDER: We *must* do the routing before we handle concurrency
  //   - Because the render can be cancelled during routing via `throw abort()` — https://vike.dev/onBeforeRoute#throw-abort
  //   - More precisely: we must do the routing before calling handleConcurrency() which updates globalObject.renderOrderCurrent
  //     - Otherwise, updating globalObject.renderOrderCurrent means aborting the previous render, but we shouldn't abort it as long as this render can be cancelled
  //   - doNotReRenderIfSamePage isn't like `throw abort()`: it *doesn't* cancel the render (it just says that the page shouldn't be rendered by Vike, but the page *is* shown and isn't cancelled)
  let target: RenderTarget
  try {
    target = { pageContextFromRoute: route(pageContext) }
  } catch (err) {
    // throw abort()
    // - https://vike.dev/onBeforeRoute#throw-abort
    if (isAbortError(err) && err._pageContextAbort._navAbort) {
      if (!isHydration) {
        // Undo the URL change upon back/forward navigation (the URL is changed by the browser)
        if (isHistoryNavigation) undoHistoryNavigation(isBackwardNavigation)
        return
      }
      if (
        // Save client-side KBs
        globalThis.__VIKE__IS_DEV
      ) {
        assertUsage(
          false,
          '`throw abort()` cannot be used during hydration — see https://vike.dev/onBeforeRoute#throw-abort',
        )
      }
    }
    const errRouting = wrapFalsyError(err)
    // ORDER: before renderTarget() to make sure to log the error (this rendering may be superseded before it renders the error page)
    logError(errRouting, pageContext._abortController.signal)
    target = { err: errRouting }
  }

  return await renderTarget(renderArgsResolved, pageContext, target)
}

function resolveRenderArgs(renderArgs: RenderArgs) {
  const {
    urlOriginal = getCurrentUrl(),
    overwriteLastHistoryEntry = false,
    isBackwardNavigation = false,
    isHistoryNavigation = false,
    doNotReRenderIfSamePage = false,
    isHydration = false,
    isClientSideNavigation,
    isTriggeredByUserAction,
    pageContextInitClient,
    pageContextsAborted = [],
    scrollTarget,
  } = renderArgs
  const renderOrder = renderArgs.renderOrder ?? createRenderOrder(isHydration)
  const isUrlChange = urlOriginal !== getCurrentUrl()
  if (
    // Save client-side KBs
    globalThis.__VIKE__IS_DEV
  ) {
    if (
      // The assert() aren't true upon `throw redirect()` and `throw render()` during hydration, nor upon handleErrorExternal() (they all pass `renderOrder`)
      !renderArgs.renderOrder
    ) {
      assert(isHydration === !isClientSideNavigation) // Might change in the future
      assert(isHydration === !isTriggeredByUserAction) // Might change in the future
    }
    // Ensure `isHydration: true` is set only once
    if (isHydration) {
      assert(!globalObject.isHydrationRenderCalled)
      globalObject.isHydrationRenderCalled = true
    }
  }
  return {
    urlOriginal,
    overwriteLastHistoryEntry,
    isBackwardNavigation,
    isHistoryNavigation,
    doNotReRenderIfSamePage,
    isHydration,
    isClientSideNavigation,
    isTriggeredByUserAction,
    pageContextInitClient,
    pageContextsAborted,
    scrollTarget,
    renderOrder,
    isUrlChange,
    // The rendering of `throw redirect()` and `throw render()` resolves them anew (e.g. `urlOriginal` defaults to the URL at that time)
    renderArgsUnresolved: renderArgs,
  }
}

// Renders the error page of a value handed to handleErrorExternal(), or follows its `throw render()` or `throw redirect()`
// - See the high-level flow in the JSDoc of handleErrorExternal()
async function renderErrorExternal(errExternalInfo: ErrExternalInfo) {
  catchInfiniteLoop('renderErrorExternal()')

  const renderArgs = resolveRenderArgs({
    isClientSideNavigation: false,
    isTriggeredByUserAction: false, // The error may not originate from a user action (e.g. a component that throws upon hydration)
    scrollTarget: { preserveScroll: false },
    renderOrder: createRenderOrderErrExternal(errExternalInfo),
  })
  // NOT-REALLY-ASYNC: it's only async in development (it retrieves globalContext which is async only in dev)
  const pageContext = await getPageContextBegin(
    renderArgs,
    {
      urlOriginal: renderArgs.urlOriginal,
      pageContextsAborted: renderArgs.pageContextsAborted,
      _renderOrder: renderArgs.renderOrder,
      _abortController: new AbortController(),
      _isUrlChange: renderArgs.isUrlChange,
    },
    false,
    false,
  )

  const { errExternal } = errExternalInfo
  if (isAbortSignalError(errExternal, errExternalInfo.pageContext?.abortSignal)) {
    return
  }
  // ORDER: before renderTarget() to make sure to log the error (a newer render may supersede this rendering, e.g. a navigation that started after the page or the action the value originates from)
  logError(errExternal, pageContext._abortController.signal)
  // The error page is shown => in principle we should update it with whatever the last error is, but we don't because otherwise we risk an infinite loop (when the error page itself throws an error)
  const { previousPageContext } = globalObject
  if (
    previousPageContext &&
    // The shown page is the error page
    isErrorPage(previousPageContext.pageId, previousPageContext._globalContext._pageConfigs) &&
    // The error originates from the shown error page
    (!errExternalInfo.pageContext ||
      // Check whether the pageContext are equal. (We cannot use `errExternalInfo.pageContext === previousPageContext` because `errExternalInfo.pageContext` is the user-land proxy, not the original pageContext object.)
      errExternalInfo.pageContext.errorWhileRendering === previousPageContext.errorWhileRendering)
  ) {
    return
  }

  await renderTarget(renderArgs, pageContext, { err: errExternal })
}

// What all renderings share: concurrency handling, then rendering the page or the error page
async function renderTarget(renderArgs: RenderArgsResolved, pageContext: PageContextBegin, target: RenderTarget) {
  const { isHydration, doNotReRenderIfSamePage } = renderArgs

  // Handle concurrent renders
  // - ORDER: We call it ASAP, so that older renders notice ASAP that they're outdated
  objectAssign(pageContext, handleConcurrency(pageContext._abortController, isHydration, pageContext._renderOrder))
  if (pageContext._abortIfOutdated()) return

  // Deploy skew
  // - Fall back to Server Routing — https://vike.dev/deploy-sync
  // - ORDER:
  //   - After routing, so that `throw abort()` can cancel the navigation
  if (globalObject.reloadFrontend && isInfiniteReloadLoopSafe(pageContext)) {
    fullPageLoad(pageContext.urlOriginal) // No risk of infinite reload, thanks to isInfiniteReloadLoopSafe()
    return
  }

  // Await hydration (unless +hydrationCanBeAborted)
  if (!isHydration) {
    await globalObject.hydrationAwaitPromise
    if (pageContext._abortIfOutdated()) return
  }

  const { previousPageContext } = globalObject
  objectAssign(pageContext, { _previousPageContextInternal: previousPageContext })

  if ('pageContextFromRoute' in target) {
    const { pageContextFromRoute } = target

    // pageContext.previousPageContext
    pageContext.previousPageContext = previousPageContext ? getPageContextPublicClient(previousPageContext) : null

    // doNotReRenderIfSamePage
    const isSamePage =
      pageContextFromRoute.pageId &&
      previousPageContext?.pageId &&
      pageContextFromRoute.pageId === previousPageContext.pageId
    if (doNotReRenderIfSamePage && isSamePage) {
      // The shown page stays shown: it becomes as new as this render
      Object.assign(previousPageContext!._renderOrder, pageContext._renderOrder)
      // Skip's Vike's rendering; let the user handle the navigation
      return
    }
  }

  // Fire `pageContext.abortSignal` of the previous page
  // - ORDER:
  //   - ASAP (good to save unused work like network calls => good for performance)
  //   - After the doNotReRenderIfSamePage check: the shown page stays, thus its `pageContext.abortSignal` mustn't fire
  abortPreviousNavigation(pageContext._abortController)

  // Await previous +onRenderClient (to ensure no concurrent +onRenderClient calls)
  await globalObject.onRenderClientPreviousPromise
  if (pageContext._abortIfOutdated()) return

  // Render the error page
  // - ORDER: cannot be done earlier, because rendering the error page must be done after awaiting the previous +onRenderClient (just like any other render)
  if ('err' in target) {
    await onErrorHandler(renderArgs, pageContext, { err: target.err, isLogged: true })
    return
  }

  return await renderPage(renderArgs, pageContext, target.pageContextFromRoute)
}

// Renders the page that routing found
async function renderPage(
  renderArgs: RenderArgsResolved,
  pageContext: PageContextRendering,
  pageContextFromRoute: PageContextFromRoute,
) {
  const { isHydration } = renderArgs
  const { _previousPageContextInternal: previousPageContext } = pageContext
  const onError = (err: unknown) => onRenderError(renderArgs, pageContext, err, false)

  assert(!('urlOriginal' in pageContextFromRoute)) // TO-DO/eventually: create helper assertPageContextFromHook()
  if (isHydration) {
    // Set pageContext properties set by onBeforeRoute()
    // - But we skip pageId and routeParams because routing may have been aborted by a server-side `throw render()`
    const { pageId: _, routeParams: __, ...rest } = pageContextFromRoute
    objectAssign(pageContext, rest)
    assert(hasProp(pageContext, 'routeParams', 'string{}')) // Help TS
  } else {
    objectAssign(pageContext, pageContextFromRoute)
    // 404 page
    if (!pageContextFromRoute.pageId) {
      /*
      // We avoid rendering the 404 page on the client-side, because we prefer rendering it on the server-side:
      // - So that the +redirects setting (https://vike.dev/redirects) can be applied
      await renderErrorPage({ is404: true })
      */
      await fullPageLoadOrRenderErrorPage(pageContext, onError)
      return
    }
    // Navigate to HTML-only and Server Routing pages
    const isClientRoutable = isClientSideRoutable(pageContextFromRoute.pageId, pageContext)
    if (!isClientRoutable) {
      await fullPageLoadOrRenderErrorPage(pageContext, onError)
      return
    }
  }
  assert(hasProp(pageContext, 'pageId', 'string')) // Help TS

  globalObject.currentPageContext = pageContext
  addLinkPrefetchHandlers_unwatch()

  // onPageTransitionStart()
  if (globalObject.isFirstRenderDone) {
    assert(previousPageContext)
    // We use the hook of the previous page in order to be able to call onPageTransitionStart() before fetching the files of the next page.
    // https://github.com/vikejs/vike/issues/1560
    // We call it after routing so that it isn't called when Vike doesn't render the next page (e.g. `doNotReRenderIfSamePage`).
    // https://github.com/vikejs/vike/issues/2927
    if (!globalObject.isTransitioning) {
      globalObject.isTransitioning = true
      const hooks = getHooksFromPageContextNew('onPageTransitionStart', previousPageContext)
      try {
        await execHookList(hooks, pageContext, getPageContextPublicClientMinimal)
      } catch (err) {
        await onError(err)
        return
      }
      if (pageContext._abortIfOutdated()) return
    }
  }

  return await loadAndRenderPage(renderArgs, pageContext)
}

// When the normal page threw an error:
// - Can be a URL rewrite upon `throw render('/some-url')`
// - Can be rendering the error page
// - Can be rendering Vike's generic error page (if no error page is defined, or if the error page throws an error)
async function onErrorHandler(
  renderArgs: RenderArgsResolved,
  pageContextPage: PageContextRendering,
  args: { err: unknown; isLogged?: true },
) {
  const { isHydration } = renderArgs
  const err = wrapFalsyError(args.err) // A user hook can `throw null`
  assert(err)

  // The first render failed, thus it doesn't hydrate the page anymore: a navigation can now supersede it
  if (isHydration) pageContextPage._setHydrationCanBeAborted()

  // Logging
  if (!args.isLogged) logError(err, pageContextPage._abortController.signal)

  // pageContext
  const pageContext = await getPageContextBegin(renderArgs, pageContextPage, false, true)
  // Same rendering as the page's pageContext
  objectAssign(pageContext, {
    _abortIfOutdated: pageContextPage._abortIfOutdated,
    _setHydrationCanBeAborted: pageContextPage._setHydrationCanBeAborted,
    _setOnRenderClientCalled: pageContextPage._setOnRenderClientCalled,
    _previousPageContextInternal: pageContextPage._previousPageContextInternal,
  })
  if (pageContext._abortIfOutdated()) return
  objectAssign(pageContext, {
    errorWhileRendering: err,
  })

  // throw redirect()/render()
  let pageContextAbort: undefined | PageContextAbort
  if (isAbortError(err)) {
    const res = await handleAbort(renderArgs, err, pageContext)
    if (res.skip) {
      // throw redirect('/some-url') / throw render('/some-url')
      return
    } else {
      // throw render(statusCode)
      pageContextAbort = res.pageContextAbort
      assert(pageContextAbort.abortStatusCode)
    }
  }

  // Render error page
  await renderErrorPage(renderArgs, pageContext, { err }, pageContextAbort)
}

async function renderErrorPage(
  renderArgs: RenderArgsResolved,
  pageContext: PageContextRendering,
  args: { err: unknown },
  pageContextAbort: PageContextAbort | undefined,
) {
  const errorPageId = getErrorPageId(pageContext._globalContext._pageConfigs)
  if (!errorPageId) throw new Error('No error page defined.')
  objectAssign(pageContext, {
    pageId: errorPageId,
    routeParams: {},
  })
  globalObject.currentPageContext = pageContext

  // throw render(statusCode)
  if (pageContextAbort) {
    assert(pageContextAbort.abortStatusCode)
    assert(!('urlOriginal' in pageContextAbort))
    objectAssign(pageContext, pageContextAbort)
    objectAssign(pageContext, { is404: pageContextAbort.abortStatusCode === 404 })
  } else {
    objectAssign(pageContext, { is404: false })
  }

  if (import.meta.env.DEV || globalThis.__VIKE__IS_DEBUG) {
    assertInfo(false, `Rendering error page ${errorPageId}`, { onlyOnce: false })
  }

  await loadAndRenderPage(renderArgs, pageContext, args)
}

// Loads the page (or the error page) and its pageContext from hooks, then renders it
async function loadAndRenderPage(
  renderArgs: RenderArgsResolved,
  pageContext: PageContextRendering & PageContextRouted,
  errorPage?: { err: unknown },
) {
  const { isHydration } = renderArgs
  const { _abortIfOutdated: abortIfOutdated } = pageContext
  const onError = (err: unknown) => onRenderError(renderArgs, pageContext, err, !!errorPage)

  const res = await loadPageConfigsLazyClientSideAndExecHook(pageContext, abortIfOutdated)
  /* Already called inside loadPageConfigsLazyClientSideAndExecHook()
  if (abortIfOutdated()) return
  */
  if (res.skip) return
  if ('err' in res) {
    await onError(res.err)
    return
  }
  updateType(pageContext, res.pageContext)
  setPageContextCurrent(pageContext)

  if (!errorPage) {
    // Set global hydrationCanBeAborted
    // - ORDER: ASAP but can only be done after loadPageConfigsLazyClientSideAndExecHook()
    if (pageContext.exports.hydrationCanBeAborted) {
      pageContext._setHydrationCanBeAborted()
    } else {
      if (globalThis.__VIKE__IS_DEV) {
        assertWarning(
          !isReact(),
          'You seem to be using React; we recommend setting hydrationCanBeAborted to true, see https://vike.dev/hydrationCanBeAborted',
          { onlyOnce: true },
        )
      }
    }
    // There wasn't any `await` but the abortIfOutdated() return value may have changed because we called setHydrationCanBeAborted()
    if (abortIfOutdated()) return
  }

  // Get pageContext from hooks (fetched from server, and/or directly called on the client-side)
  if (isHydration && !errorPage) {
    assert(hasProp(pageContext, '_hasPageContextFromServer', 'true'))
    let pageContextAugmented: Awaited<ReturnType<typeof getPageContextFromHooksClient_firstRender>>
    try {
      pageContextAugmented = await getPageContextFromHooksClient_firstRender(pageContext)
    } catch (err) {
      await onError(err)
      return
    }
    if (abortIfOutdated()) return
    updateType(pageContext, pageContextAugmented)

    // Render page view
    return await renderPageView(renderArgs, pageContext)
  } else {
    // Fetch pageContext from server-side hooks
    let pageContextFromHooksServer: PageContextFromHooksServer
    const pageContextPrefetched = !errorPage && getPageContextPrefetched(pageContext)
    if (pageContextPrefetched) {
      pageContextFromHooksServer = pageContextPrefetched
    } else {
      try {
        if (errorPage) {
          const result = await getPageContextFromHooksServer_errorPage(pageContext, errorPage.err)
          if (result.isPageContextJson404) return
          pageContextFromHooksServer = result
        } else {
          const result = await getPageContextFromHooksServer(pageContext)
          if (result.isPageContextJson404) return
          pageContextFromHooksServer = result.pageContextFromHooksServer
          // TO-DO/pageContext-prefetch: remove or change, because this only makes sense for a pre-rendered page
          populatePageContextPrefetchCache(pageContext, result)
        }
      } catch (err) {
        await onError(err)
        return
      }
    }
    if (abortIfOutdated()) return
    assert(!('urlOriginal' in pageContextFromHooksServer)) // TO-DO/eventually: create helper assertPageContextFromHook()
    objectAssign(pageContext, pageContextFromHooksServer)

    // Get pageContext from client-side hooks
    let pageContextFromHooksClient: Awaited<ReturnType<typeof getPageContextFromHooksClient>>
    try {
      pageContextFromHooksClient = await getPageContextFromHooksClient(pageContext, !!errorPage)
    } catch (err) {
      await onError(err)
      return
    }
    if (abortIfOutdated()) return
    updateType(pageContext, pageContextFromHooksClient)

    return await renderPageView(renderArgs, pageContext, errorPage)
  }
}

async function handleAbort(
  renderArgs: RenderArgsResolved,
  err: ErrorAbort,
  pageContext: PageContextBegin,
): Promise<{ skip: true; pageContextAbort?: undefined } | { pageContextAbort: PageContextAbort; skip?: undefined }> {
  const { _renderOrder: renderOrder, pageContextsAborted } = pageContext
  const errAbort = err
  logAbort(err, !import.meta.env.DEV, pageContext)
  const pageContextAbort = errAbort._pageContextAbort

  addNewPageContextAborted(pageContextsAborted, pageContext, pageContextAbort, getPageContextPublicClientMinimal)

  if (
    // Save client-side KBs
    globalThis.__VIKE__IS_DEV
  ) {
    assertUsage(
      !pageContextAbort._navAbort,
      '`throw abort()` can only be used in +onBeforeRoute hooks and Route Functions — see https://vike.dev/onBeforeRoute#throw-abort',
    )
  }

  // throw render('/some-url')
  if (pageContextAbort._urlRewrite) {
    await renderPageClient({
      ...renderArgs.renderArgsUnresolved,
      renderOrder,
      isHydration: false,
      scrollTarget: undefined,
      pageContextsAborted,
    })
    return { skip: true }
  }

  // throw redirect('/some-url')
  if (pageContextAbort._urlRedirect) {
    const urlRedirect = pageContextAbort._urlRedirect.url
    if (!urlRedirect.startsWith('/')) {
      // External redirection
      fullPageLoad(urlRedirect) // No risk of infinite reload, because it loads the redirect target (usually another website)
      return { skip: true }
    } else {
      await renderPageClient({
        ...renderArgs.renderArgsUnresolved,
        renderOrder,
        isHydration: false,
        scrollTarget: undefined,
        urlOriginal: urlRedirect,
        overwriteLastHistoryEntry: false,
        pageContextsAborted,
      })
    }
    return { skip: true }
  }

  // throw render(statusCode)
  return { pageContextAbort }
}

async function renderPageView(
  renderArgs: RenderArgsResolved,
  pageContext: PageContextBeforeRenderClient &
    PageContextRendering & {
      urlPathname: string
      _hasPageContextFromServer: boolean
    } & PageContextRouted,
  isErrorPage?: { err?: unknown },
) {
  const { overwriteLastHistoryEntry, isHydration } = renderArgs
  let { scrollTarget } = renderArgs
  const {
    urlOriginal,
    _isUrlChange: isUrlChange,
    _setOnRenderClientCalled: setOnRenderClientCalled,
    _abortIfOutdated: abortIfOutdated,
    _previousPageContextInternal: previousPageContext,
  } = pageContext
  const onError = (err: unknown) => onRenderError(renderArgs, pageContext, err, !!isErrorPage)

  if (
    // We shouldn't undo a URL change made while the page loads (e.g. a hash link)
    isUrlChange
  ) {
    changeUrl(urlOriginal, overwriteLastHistoryEntry)
  }
  {
    const previousPageContextBefore = globalObject.renderedPageContext?.previousPageContext
    // Remove previousPageContext of past pages (otherwise all the past pageContext are kept in memory)
    if (previousPageContextBefore) previousPageContextBefore.previousPageContext = null
    // Same for _previousPageContextInternal
    const previousPageContextInternalBefore = globalObject.renderedPageContext?._previousPageContextInternal
    if (previousPageContextInternalBefore) previousPageContextInternalBefore._previousPageContextInternal = undefined
  }
  globalObject.previousPageContext = pageContext
  // There should never be concurrent onRenderClient() calls
  assert(globalObject.onRenderClientPreviousPromise === undefined)
  setOnRenderClientCalled()
  const onRenderClientPromise = (async () => {
    let onRenderClientError: unknown
    try {
      await execHookOnRenderClient(pageContext, getPageContextPublicClient)
    } catch (err) {
      err = wrapFalsyError(err) // +onRenderClient can `throw null`
      assert(err)
      onRenderClientError = err
    }
    globalObject.onRenderClientPreviousPromise = undefined
    globalObject.isFirstRenderDone = true
    return onRenderClientError
  })()
  globalObject.onRenderClientPreviousPromise = onRenderClientPromise
  const onRenderClientError = await onRenderClientPromise
  if (onRenderClientError) {
    await onError(onRenderClientError)
    if (!isErrorPage) return
  }
  /* We don't abort in order to ensure that onHydrationEnd() is called: we abort only after onHydrationEnd() is called.
  if (abortIfOutdated()) return
  */

  // onHydrationEnd()
  if (isHydration && !onRenderClientError) {
    try {
      await execHook('onHydrationEnd', pageContext, getPageContextPublicClient)
    } catch (err) {
      await onError(err)
      if (!isErrorPage) return
    }
    if (abortIfOutdated()) return
  }

  // We purposely abort *after* onHydrationEnd() is called (see comment above).
  if (abortIfOutdated()) return

  // onPageTransitionEnd()
  if (globalObject.isTransitioning) {
    globalObject.isTransitioning = undefined
    assert(previousPageContext)
    const hooks = getHooksFromPageContextNew('onPageTransitionEnd', previousPageContext)
    try {
      await execHookList(hooks, pageContext, getPageContextPublicClient)
    } catch (err) {
      await onError(err)
      if (!isErrorPage) return
    }
    if (abortIfOutdated()) return
  }

  if (!scrollTarget && previousPageContext) {
    const keepScrollPositionPrev = getKeepScrollPositionSetting(previousPageContext)
    const keepScrollPositionNext = getKeepScrollPositionSetting(pageContext)
    if (
      keepScrollPositionNext !== false &&
      keepScrollPositionPrev !== false &&
      areKeysEqual(keepScrollPositionNext, keepScrollPositionPrev)
    ) {
      scrollTarget = { preserveScroll: true }
    }
  }

  // Page scrolling
  setScrollPosition(scrollTarget, urlOriginal)
  if (isScrollPosition(scrollTarget)) {
    // Restore window.history.state.vike.scrollPosition (in case scrolling occurred during rendering)
    saveScrollPosition(scrollTarget)
  }
  scrollRestoration_initialRenderIsDone()

  if (pageContext._hasPageContextFromServer) setPageContextInitIsPassedToClient(pageContext)

  // Add link prefetch handlers
  addLinkPrefetchHandlers_watch()
  addLinkPrefetchHandlers()

  globalObject.renderedPageContext = pageContext

  stampFinished(urlOriginal)

  globalObject.hydrationAwaitPromiseResolve()

  return pageContext
}

// An error while rendering the page => render the error page
// An error while rendering the error page => log it
async function onRenderError(
  renderArgs: RenderArgsResolved,
  pageContext: PageContextRendering,
  err: unknown,
  isErrorPage: boolean,
) {
  if (!isErrorPage) {
    await onErrorHandler(renderArgs, pageContext, { err })
  } else {
    /* When we can't render the error page, we prefer showing a blank page over letting the server-side try, because otherwise we risk running into an infinite reload loop
    fullPageLoad(urlOriginal)
    */
    logErrorClient(err, pageContext._abortController.signal)
  }
}

function logError(err: unknown, abortSignal: AbortSignal) {
  if (!isAbortError(err)) {
    // We don't swallow 404 errors:
    //  - On the server-side, Vike swallows / doesn't show any 404 error log because it's expected that a user may go to some random non-existent URL. (We don't want to flood the app's error tracking with 404 logs.)
    //  - On the client-side, if the user navigates to a 404 then it means that the UI has a broken link. (It isn't expected that users can go to some random URL using the client-side router, as it would require, for example, the user to manually change the URL of a link by manually manipulating the DOM which highly unlikely.)
    logErrorClient(err, abortSignal)
  } else {
    // We swallow throw redirect()/render() called by client-side hooks onBeforeRender()/data()/guard()
  }
}

async function getPageContextBegin(
  renderArgs: RenderArgsResolved,
  // Same for all pageContext objects of a rendering: the page's and the error page's
  {
    urlOriginal,
    pageContextsAborted,
    _renderOrder,
    _abortController,
    _isUrlChange,
  }: {
    urlOriginal: string
    pageContextsAborted: PageContextAborted[]
    _renderOrder: RenderOrder
    _abortController: AbortController
    _isUrlChange: boolean
  },
  isHydration: boolean,
  isErrorPage: boolean,
) {
  const {
    isBackwardNavigation,
    isHistoryNavigation,
    isClientSideNavigation,
    isTriggeredByUserAction,
    pageContextInitClient,
  } = renderArgs
  const previousPageContext = globalObject.previousPageContext
    ? getPageContextPublicClient(globalObject.previousPageContext)
    : null
  const pageContext = await createPageContextClient(urlOriginal)
  objectAssign(pageContext, {
    isBackwardNavigation,
    isHistoryNavigation,
    isClientSideNavigation,
    _isTriggeredByUserAction: isTriggeredByUserAction,
    isHydration,
    isErrorPage,
    previousPageContext,
    pageContextsAborted,
    // https://vike.dev/pageContext#abortSignal
    abortSignal: _abortController.signal,
    ...pageContextInitClient,
    _renderOrder,
    _abortController,
    _isUrlChange,
  })

  // TO-DO/next-major-release: remove
  Object.defineProperty(pageContext, '_previousPageContext', {
    get() {
      assertWarning(false, 'pageContext._previousPageContext has been renamed pageContext.previousPageContext', {
        showStackTrace: true,
        onlyOnce: true,
      })
      return this.previousPageContext
    },
    enumerable: false,
  })

  {
    const pageContextAddendumAbort = getPageContextAddendumAbort(pageContextsAborted)
    assert(!pageContextAddendumAbort || !('urlOriginal' in pageContextAddendumAbort))
    objectAssign(pageContext, pageContextAddendumAbort)
  }
  return pageContext
}

// For Vike tests (but also potentially for Vike users)
// https://github.com/vikejs/vike/blob/ffbc5cf16407bcc075f414447e50d997c87c0c94/test/playground/pages/nested-layout/e2e-test.ts#L59
function stampFinished(urlOriginal: string) {
  window._vike ??= {}
  window._vike.fullyRenderedUrl = urlOriginal
}
declare global {
  var _vike: VikeGlobalInternal
}

function reloadFrontendUponUserAction(err: unknown, logError: boolean) {
  globalObject.reloadFrontend = true

  assert(isErrorFetchingStaticAssets(err))
  if (logError) console.log(err) // We purposely don't use console.error() to avoid flooding error trackers such as Sentry

  assertInfo(
    false,
    'Failed to fetch static asset (due to a connection issue, or a new deployment) — falling back to Server Routing',
    { onlyOnce: true },
  )
}

function handleConcurrency(abortController: AbortController, isHydration: boolean, renderOrder: RenderOrder) {
  const { renderOrderCurrent } = globalObject
  if (!renderOrderCurrent || isNewerRender(renderOrder, renderOrderCurrent)) {
    globalObject.renderOrderCurrent = renderOrder
  }

  let hydrationCanBeAborted = false
  const setHydrationCanBeAborted = () => {
    hydrationCanBeAborted = true
    globalObject.hydrationAwaitPromiseResolve()
  }

  let onRenderClientCalled = false
  const setOnRenderClientCalled = () => {
    onRenderClientCalled = true
  }

  /** Whether the current render should be aborted because of a newer render. It should be called after each `await`. */
  const abortIfOutdated = () => {
    // Never abort first render if `hydrationCanBeAborted` isn't `true`
    if (isHydration && !hydrationCanBeAborted) return false

    // If there is a newer render, we should abort all previous renders
    const isOutdated = isNewerRender(globalObject.renderOrderCurrent!, renderOrder)
    // Nothing renders this navigation anymore => we fire `pageContext.abortSignal`
    // - Only until +onRenderClient was called:
    //   - Before +onRenderClient, this navigation is aborted (via `if (abortIfOutdated()) return`) and didn't render the new page (the old page is still fully rendered) => always fire `pageContext.abortSignal`
    //   - After +onRenderClient, the new page may already be shown (the old page is fully replaced) and should stay shown in case the newer navigation (that supersedes this navigation) is cancelled (e.g. `throw abort()`) => we let the abortPreviousNavigation() call of the newer navigation fire `pageContext.abortSignal` instead of firing it here
    if (isOutdated && !onRenderClientCalled) abortController.abort() // i.e. fire pageContext.abortSignal
    return isOutdated
  }

  return {
    _abortIfOutdated: abortIfOutdated,
    _setHydrationCanBeAborted: setHydrationCanBeAborted,
    _setOnRenderClientCalled: setOnRenderClientCalled,
  }
}
function isNewerRender(renderOrder: RenderOrder, renderOrderOther: RenderOrder): boolean {
  // The hydration render is always considered the very first one: any other render (e.g. a navigation) is newer, even at a previous `userActionTimestamp`
  if (renderOrder.isHydration !== renderOrderOther.isHydration) return renderOrderOther.isHydration
  // The render initiated last is the newest
  if (renderOrder.userActionTimestamp !== renderOrderOther.userActionTimestamp)
    return renderOrder.userActionTimestamp > renderOrderOther.userActionTimestamp
  // Same userActionTimestamp => the render created last is the newest
  return renderOrder.inc > renderOrderOther.inc
}
function createRenderOrder(isHydration: boolean): RenderOrder {
  const userActionTimestamp = performance.now()
  return { userActionTimestamp, inc: getRenderOrderInc(userActionTimestamp), isHydration }
}
// The next `inc` for `userActionTimestamp`
function getRenderOrderInc(userActionTimestamp: number): number {
  const { renderOrderIncCounter } = globalObject
  const incLast = renderOrderIncCounter.get(userActionTimestamp)
  const inc = incLast === undefined ? 0 : incLast + 1
  renderOrderIncCounter.set(userActionTimestamp, inc)
  return inc
}
function createRenderOrderErrExternal(errExternalInfo: ErrExternalInfo): RenderOrder {
  const renderOrderOrigin =
    errExternalInfo.userActionTimestamp !== undefined
      ? // errExternalInfo.userActionTimestamp takes precedence over errExternalInfo.pageContext._renderOrder.userActionTimestamp
        { userActionTimestamp: errExternalInfo.userActionTimestamp, inc: 0, isHydration: false }
      : // Preserve the userActionTimestamp of the render it originates from (like `throw redirect()` does)
        errExternalInfo.pageContext!._renderOrder
  return { ...renderOrderOrigin, inc: getRenderOrderInc(renderOrderOrigin.userActionTimestamp) }
}

// Fire `pageContext.abortSignal` of the previous page
// - User hooks, e.g. +data, can use pageContext.abortSignal to stop — https://vike.dev/pageContext#abortSignal
//   - Also extensions, e.g. vike-react's +onRenderClient — https://vike.dev/onRenderClient#abort
// - Also aborts streamed pageContext values — https://vike.dev/passToClient#streaming
// - Also aborts the fetch() call that retrieves pageContext from the server
function abortPreviousNavigation(abortControllerNew: AbortController) {
  assert(globalObject.abortController !== abortControllerNew)
  // Old abortController
  globalObject.abortController?.abort()
  // New abortController
  globalObject.abortController = abortControllerNew
}

function getKeepScrollPositionSetting(
  pageContext: PageContextPublicClient & PageContextRouted,
): false | string | string[] {
  const c = pageContext.from.configsStandard.keepScrollPosition
  if (!c) return false
  let val = c.value
  const configDefinedAt = c.definedAt
  assert(configDefinedAt)
  const routeParameterList = getRouteStringParameterList(configDefinedAt)
  if (isCallable(val))
    val = val(getPageContextPublicClient(pageContext), {
      configDefinedAt: c.definedAt,
      /* We don't pass routeParameterList because it's useless: the user knows the parameter list.
      routeParameterList
      */
    })
  if (val === true) {
    return [
      configDefinedAt,
      ...routeParameterList.map((param) => {
        const val = pageContext.routeParams[param]
        assert(val)
        return val
      }),
    ]
  }
  // We skip validation and type-cast instead of assertUsage() in order to save client-side KBs
  return val as any
}

function areKeysEqual(key1: string | string[], key2: string | string[]): boolean {
  if (key1 === key2) return true
  if (!Array.isArray(key1) || !Array.isArray(key2)) return false
  return key1.length === key2.length && key1.every((_, i) => key1[i] === key2[i])
}

/**
 * Get the `pageContext` object on the client-side.
 *
 * https://vike.dev/getPageContextClient
 */
function getPageContextClient(): PageContextClient | null {
  const pageContext = globalObject.currentPageContext
  if (!pageContext) return null
  return getPageContextPublicClient(pageContext as any) as any
}

// TO-DO/soon/rsc check whether createPageContextFromServer_experimentalRSC() this is the right API
// https://github.com/vikejs/vike/pull/3640
/**
 * Creates a new `pageContext` for the page that `pageContext` renders, with the values of `pageContextFromServer` on top.
 * - `pageContext` is the `pageContext` of the page rendered last
 * - `pageContext` and `pageContextFromServer` aren't modified
 * - The new `pageContext` is the `pageContext.previousPageContext` of the next navigation, including a navigation that has already started
 * - Unless a navigation has started, `getPageContextClient()` returns the new `pageContext`
 */
function createPageContextFromServer_experimentalRSC(
  pageContext: PageContextClient,
  pageContextFromServer: Record<string, unknown>,
): PageContextClient {
  const pageContextFromServerCopy = { ...pageContextFromServer }
  processPageContextFromServer(pageContextFromServerCopy)
  const pageContextNew = forkPageContext(
    (pageContext as PageContextClient & { _originalObject: Record<string, unknown> })._originalObject,
  )
  // Remove the values the previous server answer sent, as a navigation's new pageContext doesn't have them (e.g. `data` after a `throw render()` to a page without `+data`)
  ;(pageContextNew._pageContextFromServerKeys as string[] | undefined)?.forEach((key) => delete pageContextNew[key])
  // As a navigation's, unless the answer is the error page's
  objectAssign(pageContextNew, { isErrorPage: false })
  objectAssign(pageContextNew, pageContextFromServerCopy)
  // A navigation reads previousPageContext when it starts, sets currentPageContext after routing, and sets previousPageContext when it renders
  if (globalObject.currentPageContext === globalObject.previousPageContext) {
    globalObject.currentPageContext = pageContextNew
  } else {
    globalObject.currentPageContext!.previousPageContext = getPageContextPublicClient(pageContextNew as any)
  }
  globalObject.previousPageContext = pageContextNew as PreviousPageContext
  return getPageContextPublicClient(pageContextNew as any) as any
}

type PageContextExecuteHook = Omit<
  PageContextPublicClient,
  keyof Awaited<ReturnType<typeof loadPageConfigsLazyClientSide>>
>
async function loadPageConfigsLazyClientSideAndExecHook<
  PageContext extends PageContext_loadPageConfigsLazyClientSide & PageContextExecuteHook & PageContextCreatedClient,
>(pageContext: PageContext, abortIfOutdated: () => boolean) {
  let hasErr = false
  let err: unknown

  let pageContextAddendum: Awaited<ReturnType<typeof loadPageConfigsLazyClientSide>>
  try {
    pageContextAddendum = await loadPageConfigsLazyClientSide(
      pageContext.pageId,
      pageContext._globalContext._pageConfigs,
      pageContext._globalContext._pageConfigGlobal,
    )
  } catch (err_) {
    err = err_
    hasErr = true
  }
  if (abortIfOutdated()) return { skip: true }
  if (hasErr) {
    if (await onErrorFetchingStaticAssets(err, pageContext)) return { skip: true }
    return { err }
  }
  objectAssign(pageContext, pageContextAddendum!)

  try {
    await execHook('onCreatePageContext', pageContext, getPageContextPublicClient)
  } catch (err_) {
    err = err_
    hasErr = true
  }
  if (abortIfOutdated()) return { skip: true }
  if (hasErr) return { err }

  return { pageContext }
}
async function onErrorFetchingStaticAssets(
  err: unknown,
  pageContext: PageContextFullPageLoadOrRenderErrorPage & { urlOriginal: string },
): Promise<boolean> {
  if (import.meta.env.DEV) return false
  if (!isErrorFetchingStaticAssets(err)) return false // Syntax error in user file

  // *******************************************
  // ******* The three possible actions ********
  // *******************************************

  /** Show Vike's error page */
  const showErrorPage = () => {
    reloadFrontendUponUserAction(err, false)
    // Vike handles the error like any other error: Vike logs it with `console.error()` and renders Vike's error page
    return false
  }
  /** Show the rendered HTML (with broken hydration) */
  const showCurrentBrokenPage = () => {
    reloadFrontendUponUserAction(err, false)
    // Abort rendering (and don't show error page), not gracefully: the error throws (i.e. the error is handled by the browser and shown in the browser's developer console)
    throw err
  }
  /** Do a full (re-)load of the page */
  const reloadPage = (url?: string) => {
    reloadFrontendUponUserAction(err, true)
    if (url) {
      fullPageLoad(url) // No risk of infinite reload, thanks to isInfiniteReloadLoopSafe() and isPageReload() usage below
    } else {
      // We use `location.reload()` instead of fullPageLoad(): navigating with `location.href = url` creates a `type: 'navigate'` entry, which would lead to an infinite reload loop — see isPageReload()
      window.location.reload()
    }
    // Abort rendering (and don't show error page), gracefully (without throwing, nor logging any error)
    return true
  }

  // **************************
  // ******* The logic ********
  // **************************

  // Possible causes that lead to this point:
  // - New deployment
  // - Connection problem

  // We do a full page load of the next page whenever possible:
  // - New deployment => fully reloading the website is exactly what we want
  // - Connection problem => next page isn't shown => only useful action is to try again with a full page load
  //   - It's usually better to show the browser's offline page (e.g. Chrome's Dinosaur) than to leave the user stuck on the old page. (This way, the user knows there's a connection problem instead of wondering whether the website is broken.)

  if (isInfiniteReloadLoopSafe(pageContext)) {
    return reloadPage(pageContext.urlOriginal)
  }

  // Avoid infinite reload loop: we don't reload a page that was itself loaded by a reload
  if (isPageReload()) {
    if (isBlankPage()) {
      return showErrorPage()
    } else {
      return showCurrentBrokenPage()
    }
  }

  if (isBlankPage()) {
    return reloadPage()
  } else {
    globalObject.reloadFrontend = true // Eagerly set before connection check
    if (!(await isConnectionDown())) {
      // Most likely a new deployment (or the connection is back): either way, reloading fixes the page
      return reloadPage()
    } else {
      // - Reloading is counterproductive since it would likely get another connection error, resulting in either: the browser's offline page, or repeating this asset loading failure.
      // - Handling flaky connections is the browser's job (e.g. the user reloads the page)
      // - Showing the rendered HTML is usually more useful to the user (even when unhydrated thus broken) than showing Vike's error page
      return showCurrentBrokenPage()
    }
  }
}
// Whether fetching static assets fails because of the connection. (The error thrown by `import()` doesn't tell: it's the same whether a new frontend was deployed, i.e. the static assets don't exist anymore, or the connection is down.)
async function isConnectionDown(): Promise<boolean> {
  try {
    await fetch(window.location.href, {
      method: 'HEAD',
      cache: 'no-store',
      // On a flaky connection, the request may hang and succeed much later: we don't want to reload the page long after it was shown (e.g. while the user is filling a form)
      signal: AbortSignal.timeout(4000),
    })
    // The server responds
    return false
  } catch {
    return true
  }
}
// The page shows nothing (e.g. SPA)
function isBlankPage(): boolean {
  return !document.body.innerText.trim()
}
// Whether the current page was loaded by a page reload
function isPageReload(): boolean {
  // The browser records how the current document was loaded (Navigation Timing API)
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  return (
    // Cannot be determined (e.g. older browsers)
    !navigation ||
    // A document loaded by `location.reload()` has `type: 'reload'`
    navigation.type === 'reload'
  )
}

// [HMR] If error page is shown => re-render whole page
if (import.meta.env.DEV && import.meta.hot)
  import.meta.hot.on('vite:afterUpdate', () => {
    const pageContext = globalObject.renderedPageContext
    if (pageContext?.pageId && isErrorPage(pageContext.pageId, pageContext._globalContext._pageConfigs)) {
      renderPageClient({
        isClientSideNavigation: true,
        isTriggeredByUserAction: true, // The user modified a file
        scrollTarget: { preserveScroll: false },
        urlOriginal: getCurrentUrl(),
        overwriteLastHistoryEntry: true,
      })
    }
  })
