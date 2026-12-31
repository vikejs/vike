export { testRun as test }

import { autoRetry, run, page, test, expect, getServerUrl, expectLog } from '@brillout/test-e2e'

// Stress tests renderPageClient(): renders that supersede each other while they are routing, loading, or rendering.
// - Each hook of the app calls window.testHook(), see /renderer/testHook.ts
// - A test holds a hook to keep a render pending, and then starts another render

function testRun(cmd: 'pnpm run dev' | 'pnpm run preview') {
  run(cmd)

  let isTestHookInstalled = false
  const load = async (url: string) => {
    if (!isTestHookInstalled) {
      await page.addInitScript(installTestHook)
      isTestHookInstalled = true
    }
    await page.goto(getServerUrl() + url)
    await rendered(url)
  }

  test('navigation superseded while its +data hook is pending', async () => {
    await load('/')
    await hold('data /page/1')
    await click('/page/1')
    await reached('data /page/1')
    await click('/page/2')
    await rendered('/page/2')
    await expectEvent('data /page/1 aborted')
  })

  test('navigation superseded while its pageContext.json request is pending', async () => {
    await load('/')
    const request = await holdPageContextJson('/server/1')
    await click('/server/1')
    await request.sent
    await click('/server/2')
    await rendered('/server/2')
    expect(await page.textContent('#data')).toBe('{"server":"2"}')
    await request.release()
  })

  test('navigation superseded while +onRenderClient is running', async () => {
    await load('/')
    await hold('onRenderClient /page/1')
    await click('/page/1')
    await reached('onRenderClient /page/1')
    await click('/server/1')
    await rendered('/server/1')
  })

  test('navigation while the first page is hydrating', async () => {
    await load('/')
    // The +data hook of the first render stays pending
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    await click('/page/2')
    await rendered('/page/2')
    await expectEvent('data /page/1 aborted')
  })

  test('navigation before Vike knows that the hydration can be aborted', async () => {
    await load('/')
    // The first render stays pending before Vike reads its +hydrationCanBeAborted setting
    await page.evaluate(() => sessionStorage.setItem('hold', 'onCreatePageContext /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('onCreatePageContext /page/1')
    await click('/page/2')
    await release('onCreatePageContext /page/1')
    await rendered('/page/2')
    // The first page is neither loaded nor hydrated
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.filter((event) => event === 'data /page/1' || event === 'onRenderClient /page/1').length).toBe(0)
  })

  test('navigation waiting for the hydration gets the first page as previousPageContext', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /hydration/1'))
    await page.goto(getServerUrl() + '/hydration/1')
    await reached('data /hydration/1')
    // The navigation waits, because /hydration/1 sets +hydrationCanBeAborted to false
    await click('/page/2')
    await release('data /hydration/1')
    await rendered('/page/2')
    const previousUrls = await page.evaluate(() => (window as any).test.previousUrls)
    // The first page isn't rendered yet when the navigation routes
    await expectEvent('onBeforeRoute /page/2')
    expect(previousUrls['onBeforeRoute /page/2']).toBe(undefined)
    expect(previousUrls['data /page/2']).toBe('/hydration/1')
  })

  test('back from a history.pushState() entry of the same page while the first page is hydrating', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    // The app handles back/forward navigation between the history entries it created with history.pushState() — https://vike.dev/navigate#history-pushstate
    await page.evaluate(() => {
      window.history.pushState(null, '', '/page/1?tab=2')
      window.history.back()
    })
    await page.waitForFunction(
      () => (window as any).test.events.filter((event: string) => event === 'onBeforeRoute /page/1').length === 2,
    )
    // Vike skips the navigation: it doesn't supersede the first render, even though /page/1 sets +hydrationCanBeAborted to true
    await release('data /page/1')
    await rendered('/page/1')
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(JSON.stringify(events.filter((event) => event.startsWith('data /page/1')))).toBe(
      JSON.stringify(['data /page/1', 'data /page/1 end']),
    )
  })

  test('back from a history.pushState() entry of the first page after its hydration was aborted', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    await page.evaluate(() => window.history.pushState(null, '', '/page/1?tab=2'))
    await hold('data /page/2')
    await click('/page/2')
    // The navigation to /page/2 aborts the first render (/page/1 sets +hydrationCanBeAborted to true)
    await reached('data /page/1 aborted')
    // Nothing renders /page/1 anymore: Vike renders it instead of skipping the navigation
    await page.evaluate(() => window.history.back())
    await rendered('/page/1')
  })

  test('navigation started while the first render awaits +onCreateGlobalContext', async () => {
    await load('/')
    // The first render of /page/1 stays before its +onCreatePageContext, see /renderer/+onCreateGlobalContext.client.ts
    await page.evaluate(() => sessionStorage.setItem('holdGlobalContext', '1'))
    await page.goto(getServerUrl() + '/page/1')
    await page.waitForFunction(() => typeof (window as any).releaseGlobalContext === 'function')
    await click('/page/2')
    await page.evaluate(() => (window as any).releaseGlobalContext())
    // The user's click supersedes the first render
    await rendered('/page/2')
    // +onCreatePageContext awaits +onCreateGlobalContext()
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.indexOf('onCreateGlobalContext end') < events.indexOf('onCreatePageContext /page/1')).toBe(true)
  })

  test('back navigation while a navigation is pending', async () => {
    await load('/')
    await click('/page/1')
    await rendered('/page/1')
    await hold('data /page/2')
    await click('/page/2')
    await reached('data /page/2')
    await page.evaluate(() => window.history.back())
    await rendered('/')
    await expectEvent('data /page/2 aborted')
  })

  test('URL with an encoded #', async () => {
    // Otherwise the page of /server/c is shown
    const expectPage = async () => {
      await autoRetry(async () => {
        expect(await page.evaluate(() => (window as any)._vike?.fullyRenderedUrl)).toBe('/server/c%23')
      })
      expect(await page.textContent('h1')).toBe('/server/c#')
      expect(await page.textContent('#data')).toBe('{"server":"c#"}')
    }
    // Hydration
    await page.goto(getServerUrl() + '/server/c%23')
    await expectPage()
    // Link click
    await load('/')
    await click('/server/c%23')
    await expectPage()
    // Back navigation
    await click('/')
    await rendered('/')
    await page.evaluate(() => window.history.back())
    await expectPage()
  })

  test('back from a history.pushState() entry of the shown page while a navigation is pending', async () => {
    await load('/page/1')
    await page.evaluate(() => window.history.pushState(null, '', '/page/1?tab=2'))
    await hold('data /page/2')
    await click('/page/2')
    await reached('data /page/2')
    expect(await page.evaluate(() => (window as any).getPageContextClient().urlPathname)).toBe('/page/2')
    // Vike skips the navigation (the app handles it — https://vike.dev/navigate#history-pushstate), and it supersedes the navigation to /page/2
    await page.evaluate(() => window.history.back())
    // getPageContextClient() returns the page that stays shown
    await page.waitForFunction(() => (window as any).getPageContextClient().urlPathname === '/page/1')
  })

  test('back from a history.pushState() entry of the shown page while its error page is pending', async () => {
    await load('/')
    await hold('onRenderClient /page/1')
    await click('/page/1')
    await reached('onRenderClient /page/1')
    await page.evaluate(() => window.history.pushState(null, '', '/page/1?tab=2'))
    // +onRenderClient of /page/1 fails: the same render then renders the error page, which we hold at its +onCreatePageContext
    await hold('onCreatePageContext /page/1')
    await fail('onRenderClient /page/1')
    await page.waitForFunction(
      () => (window as any).test.events.filter((event: string) => event === 'onCreatePageContext /page/1').length === 2,
    )
    // Vike skips the navigation (the app handles it), and the error page keeps rendering
    await page.evaluate(() => window.history.back())
    await page.waitForFunction(
      () => (window as any).test.events.filter((event: string) => event === 'onBeforeRoute /page/1').length === 2,
    )
    await release('onCreatePageContext /page/1')
    await page.waitForFunction(() => (window as any)._vike?.fullyRenderedUrl === '/page/1')
    // getPageContextClient() returns the error page, not the page whose +onRenderClient failed
    expect(await page.evaluate(() => (window as any).getPageContextClient().isErrorPage)).toBe(true)
    expectLog('Error thrown by onRenderClient /page/1', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('error thrown by a superseded navigation', async () => {
    await load('/')
    await hold('data /page/1')
    // Upon abort, the +data hook throws an error of its own
    await page.evaluate(() => ((window as any).test.throwOwnErrorUponAbort = true))
    await click('/page/1')
    await reached('data /page/1')
    await click('/page/2')
    await rendered('/page/2')
    // The error is logged, and the error page isn't rendered
    expectLog('Error thrown by data /page/1', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('first render fails while a navigation waits for the hydration', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /hydration/1'))
    await page.goto(getServerUrl() + '/hydration/1')
    await reached('data /hydration/1')
    // The navigation waits, because /hydration/1 sets +hydrationCanBeAborted to false
    await click('/page/2')
    await fail('data /hydration/1')
    await rendered('/page/2')
    expectLog('Error thrown by data /hydration/1', { filter: (log) => log.logSource === 'Browser Error' })
    // The navigation supersedes the first render, whose error page isn't rendered
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.includes('onRenderClient /hydration/1')).toBe(false)
  })

  test('navigations started a few microtasks apart', async () => {
    // The second navigation starts while the first one is at each of its steps up to abortPreviousNavigation()
    for (let microtasks = 0; microtasks <= 40; microtasks++) {
      // Stay below the number of renderPageClient() calls that triggers its "infinite loop?" warning
      if (microtasks % 20 === 0) await load('/')
      const url = microtasks % 2 ? '/page/3' : '/page/2'
      await page.evaluate(
        async ({ url, microtasks }) => {
          document.querySelector<HTMLElement>('a[href="/page/1"]')!.click()
          for (let i = 0; i < microtasks; i++) await null
          document.querySelector<HTMLElement>(`a[href="${url}"]`)!.click()
        },
        { url, microtasks },
      )
      await rendered(url)
    }
  })

  test('throw redirect() from onBeforeRoute()', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/1') return 'redirect /page/2'
      }
    })
    await click('/page/1')
    await rendered('/page/2')
    // The first navigation stops at its routing
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.includes('onPageTransitionStart /page/1')).toBe(false)
  })

  test('throw redirect() from onBeforeRoute() of the first render', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('redirect', '/page/2'))
    await page.goto(getServerUrl() + '/page/1')
    await rendered('/page/2')
    // The redirect target renders with its own route, not the one the server sent for /page/1
    expect(await page.textContent('#data')).toBe('{"client":"2"}')
  })

  test('throw redirect() from onBeforeRoute() of a URL without page', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /does-not-exist') return 'redirect /page/1'
      }
    })
    const documentRequests: string[] = []
    const onRequest = (request: { resourceType(): string; url(): string }) => {
      if (request.resourceType() === 'document') documentRequests.push(request.url())
    }
    page.on('request', onRequest)
    await click('/does-not-exist')
    // The redirect target renders, without a full page load
    await rendered('/page/1')
    await page.waitForTimeout(500)
    page.off('request', onRequest)
    expect(documentRequests.length).toBe(0)
  })

  test('error thrown by onBeforeRoute() while the previous page is rendering', async () => {
    await load('/')
    await hold('onRenderClient /page/1')
    await click('/page/1')
    await reached('onRenderClient /page/1')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/2') throw new Error('Error thrown by onBeforeRoute /page/2')
      }
    })
    await click('/page/2')
    // The error page is rendered, after +onRenderClient of /page/1 ended
    await rendered('/page/2')
    expect(await page.textContent('#data')).toBe('error page')
    expectLog('Error thrown by onBeforeRoute /page/2', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('navigation cancelled by throw abort() while another navigation is loading', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/3') return 'abort'
      }
    })
    await hold('data /page/2')
    await click('/page/2')
    await reached('data /page/2')
    await click('/page/3')
    await reached('onBeforeRoute /page/3')
    await release('data /page/2')
    // The cancelled navigation is as if it never happened => /page/2 renders
    await rendered('/page/2')
  })

  test('redirect does not supersede a newer navigation at the same timestamp', async () => {
    await load('/')
    await page.evaluate(() => {
      const now = performance.now() + 1
      performance.now = () => now
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/1') return 'redirect /page/2'
      }
    })
    for (let microtasks = 0; microtasks <= 12; microtasks++) {
      const url = microtasks % 2 ? '/' : '/page/3'
      await page.evaluate(
        async ({ url, microtasks }) => {
          document.querySelector<HTMLElement>('a[href="/page/1"]')!.click()
          for (let i = 0; i < microtasks; i++) await null
          document.querySelector<HTMLElement>(`a[href="${url}"]`)!.click()
        },
        { url, microtasks },
      )
      await rendered(url)
    }
  })

  test('navigation at the timestamp of the first render supersedes its redirect', async () => {
    await load('/')
    await page.evaluate(() => {
      sessionStorage.setItem('redirect', '/hydration/1')
      sessionStorage.setItem('hold', 'onCreatePageContext /hydration/1')
      sessionStorage.setItem('freezeClock', '1000')
    })
    await page.goto(getServerUrl() + '/page/1')
    await reached('onCreatePageContext /hydration/1')
    // Same `timestamp` and `inc` as the first render: `isHydration` decides
    await click('/page/3')
    await rendered('/page/3')
    // The redirect has `pageContext.isHydration === false`: unlike the first render, it's aborted even though /hydration/1 sets +hydrationCanBeAborted to false
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(
      events.filter((event) => event === 'data /hydration/1' || event === 'onRenderClient /hydration/1').length,
    ).toBe(0)
  })

  test('handleErrorExternal() - the error page hands over an error, then a redirect()', async () => {
    await load('/page/1')
    // E.g. a UI component of /page/1 throws after the page rendered
    await handOver('Error thrown by /page/1')
    await rendered('/page/1')
    expect(await page.textContent('#data')).toBe('error page')
    // The error page throws: rendering it again would throw again, in a loop
    await handOver('Error thrown by the error page')
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.filter((event) => event === 'onRenderClient /page/1').length).toBe(2)
    // A redirect() doesn't render the error page
    await handOver('redirect /page/2')
    await rendered('/page/2')
    expectLog('Error thrown by /page/1', { filter: (log) => log.logSource === 'Browser Error' })
    expectLog('Error thrown by the error page', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('handleErrorExternal() - a navigation supersedes a redirect() that the previous page hands over', async () => {
    await load('/')
    await click('/page/1')
    await rendered('/page/1')
    await hold('data /page/2')
    await click('/page/2')
    await reached('data /page/2')
    await handOver('redirect /page/3')
    await release('data /page/2')
    await rendered('/page/2')
    await expectNoEvent('onBeforeRoute /page/3')
  })

  test('handleErrorExternal() - the redirect() of a user action that starts after a navigation supersedes it', async () => {
    await load('/')
    await click('/page/1')
    await rendered('/page/1')
    await hold('data /page/2')
    await click('/page/2')
    await reached('data /page/2')
    // E.g. a click on /page/1 that calls the server, which returns redirect('/page/3')
    await handOver('redirect /page/3', { isUserAction: true })
    await rendered('/page/3')
  })

  for (const seed of [1, 2, 3, 4, 5]) {
    test(`random navigations - seed ${seed}`, async () => {
      await load('/')
      const url = `/page/last-${seed}`
      await page.evaluate(
        async ({ seed, url }) => {
          const { test } = window as any
          // https://stackoverflow.com/questions/521295/seeding-the-random-number-generator-in-javascript/47593316#47593316
          let a = seed
          const random = () => {
            a += 0x6d2b79f5
            let t = a
            t = Math.imul(t ^ (t >>> 15), t | 1)
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
          }
          const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]!
          const navigate = (url: string) => {
            const link = document.createElement('a')
            link.href = url
            document.body.append(link)
            link.click()
            link.remove()
          }
          // Each +onCreatePageContext, +data and +onRenderClient call stays pending until it's released or aborted
          test.hold = 'all'
          // More navigations would trigger the "infinite loop?" warning of renderPageClient()
          let navigations = 40
          for (let step = 0; step < 80; step++) {
            if (navigations > 0 && random() < 0.6) {
              navigations--
              navigate(pick(['/', '/page/1', '/page/2', '/page/3', '/server/1', '/server/2']))
            } else if (test.held.length > 0) {
              pick<{ release: () => void }>(test.held).release()
            }
            const wait = random()
            if (wait < 0.4) {
              for (let i = Math.floor(random() * 40); i > 0; i--) await null
            } else if (wait < 0.8) {
              await new Promise((resolve) => setTimeout(resolve, 0))
            } else {
              await new Promise((resolve) => setTimeout(resolve, Math.floor(random() * 20)))
            }
          }
          test.hold = []
          navigate(url)
          while (test.held.length > 0) test.held[0].release()
        },
        { seed, url },
      )
      await rendered(url)
    })
  }
}

// Runs in the browser before the page's scripts
function installTestHook() {
  const test = {
    // The hook calls, e.g. 'data /page/1' then 'data /page/1 end' or 'data /page/1 aborted'
    events: [] as string[],
    // `pageContext.previousPageContext.urlPathname` of each hook call
    previousUrls: {} as Record<string, string | undefined>,
    // `pageContext.abortSignal` of each render
    renders: [] as { url: string; abortSignal: AbortSignal }[],
    // The hook calls a test holds: each entry holds one call, 'all' holds every call
    hold: [] as string[] | 'all',
    // The pending hook calls
    held: [] as { id: string; release: () => void; fail: () => void }[],
    // Upon abort, +data throws `abortSignal.reason` like `fetch(url, { signal })` does, or an error of its own
    throwOwnErrorUponAbort: false,
    // Called upon each hook call, e.g. to start a navigation; +onBeforeRoute cancels its navigation if 'abort' is returned, and redirects it if 'redirect <url>' is returned
    onHookCall: (_id: string): void | 'abort' | `redirect ${string}` => {},
  }
  {
    const id = sessionStorage.getItem('hold')
    sessionStorage.removeItem('hold')
    if (id) test.hold = [id]
  }
  {
    const frozenClock = sessionStorage.getItem('freezeClock')
    sessionStorage.removeItem('freezeClock')
    if (frozenClock !== null) {
      const now = Number(frozenClock)
      performance.now = () => now
    }
  }
  {
    // The first render's onBeforeRoute() redirects to the 'redirect' URL
    const url = sessionStorage.getItem('redirect')
    sessionStorage.removeItem('redirect')
    const id = `onBeforeRoute ${location.pathname}`
    if (url) test.onHookCall = (hookId) => (hookId === id ? `redirect ${url}` : undefined)
  }
  const testHook = (hookName: string, url: string, abortSignal?: AbortSignal, previousUrl?: string) => {
    const id = `${hookName} ${url}`
    test.events.push(id)
    test.previousUrls[id] = previousUrl
    const action = test.onHookCall(id)
    if (hookName === 'onBeforeRoute') return action
    // +onCreatePageContext, +data and +onRenderClient
    if (!abortSignal) return
    if (!test.renders.some((render) => render.abortSignal === abortSignal)) {
      test.renders.push({ url, abortSignal })
    }
    if (test.hold !== 'all') {
      const i = test.hold.indexOf(id)
      if (i === -1) {
        test.events.push(`${id} end`)
        return
      }
      test.hold.splice(i, 1)
    }
    return new Promise<void>((resolve, reject) => {
      const settle = (event: 'end' | 'aborted' | 'failed') => {
        test.held.splice(test.held.indexOf(call), 1)
        abortSignal.removeEventListener('abort', onAbort)
        test.events.push(`${id} ${event}`)
        if (event === 'end') resolve()
        else if (event === 'aborted' && !test.throwOwnErrorUponAbort) reject(abortSignal.reason)
        else reject(new Error(`Error thrown by ${id}`))
      }
      const call = { id, release: () => settle('end'), fail: () => settle('failed') }
      // Upon abort, +data throws, and +onRenderClient returns like vike-react's
      const onAbort = () => settle(hookName === 'data' ? 'aborted' : 'end')
      test.held.push(call)
      if (abortSignal.aborted) onAbort()
      else abortSignal.addEventListener('abort', onAbort)
    })
  }
  Object.assign(window, { test, testHook })
}

async function click(url: string) {
  await page.click(`a[href="${url}"]`)
}
// Hold the next call of a hook, e.g. 'data /page/1'
async function hold(id: string) {
  await page.evaluate((id) => (window as any).test.hold.push(id), id)
}
async function release(id: string) {
  await page.evaluate((id) => (window as any).test.held.find((call: { id: string }) => call.id === id).release(), id)
}
// Make a held hook call throw
async function fail(id: string) {
  await page.evaluate((id) => (window as any).test.held.find((call: { id: string }) => call.id === id).fail(), id)
}
async function reached(id: string) {
  await page.waitForFunction((id) => (window as any).test.events.includes(id), id)
}
async function expectEvent(id: string) {
  const events: string[] = await page.evaluate(() => (window as any).test.events)
  expect(events).toContain(id)
}
async function expectNoEvent(id: string) {
  const events: string[] = await page.evaluate(() => (window as any).test.events)
  expect(events).not.toContain(id)
}

// Hand over a value to handleErrorExternal() with the pageContext last given to the UI, as a renderer does from a root error callback
// - `value` is an error message, or 'redirect <url>'
// - `isUserAction`: the value originates from a user action that starts now
async function handOver(value: string, { isUserAction = false } = {}) {
  await page.evaluate(
    async ({ value, isUserAction }) => {
      const { handleErrorExternal, redirect, pageContextRendered } = window as any
      const err = value.startsWith('redirect ') ? redirect(value.slice('redirect '.length)) : new Error(value)
      await handleErrorExternal(err, {
        pageContext: pageContextRendered,
        userActionTimestamp: isUserAction ? performance.now() : undefined,
      })
    },
    { value, isUserAction },
  )
}

// The render of `url` is finished, and it left everything as a single render does
async function rendered(url: string) {
  await page.waitForFunction((url) => (window as any)._vike?.fullyRenderedUrl === url, url)
  const state = await page.evaluate(() => {
    const { test } = window as any
    const events: string[] = test.events
    let isRendering = false
    let isRenderingConcurrently = false
    for (const event of events) {
      if (!event.startsWith('onRenderClient ')) continue
      const isEnd = event.endsWith(' end')
      if (isRendering === !isEnd) isRenderingConcurrently = true
      isRendering = !isEnd
    }
    const count = (hookName: string) => events.filter((event) => event.startsWith(`${hookName} `)).length
    return {
      h1: document.querySelector('h1')!.textContent,
      pathname: window.location.pathname,
      held: test.held.map((call: { id: string }) => call.id),
      // Only the signal of the rendered page isn't aborted
      rendersNotAborted: test.renders
        .filter((render: { abortSignal: AbortSignal }) => !render.abortSignal.aborted)
        .map((render: { url: string }) => render.url),
      isRenderingConcurrently,
      transitionsNotEnded: count('onPageTransitionStart') - count('onPageTransitionEnd'),
    }
  })
  expect(JSON.stringify(state)).toBe(
    JSON.stringify({
      h1: url,
      pathname: url,
      held: [],
      rendersNotAborted: [url],
      isRenderingConcurrently: false,
      transitionsNotEnded: 0,
    }),
  )
}

// Hold the .pageContext.json request of a page
async function holdPageContextJson(url: string) {
  const isRequest = (requestUrl: URL) => requestUrl.pathname === `${url}/index.pageContext.json`
  let onSent: () => void
  const sent = new Promise<void>((resolve) => (onSent = resolve))
  let onRelease: () => void
  const released = new Promise<void>((resolve) => (onRelease = resolve))
  await page.route(isRequest, async (route) => {
    onSent()
    await released
    // Fails if the request was aborted
    await route.continue().catch(() => {})
  })
  return {
    sent,
    release: async () => {
      onRelease()
      await page.unroute(isRequest)
    },
  }
}
