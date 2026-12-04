export { testRun as test }

import { run, page, test, expect, getServerUrl, expectLog } from '@brillout/test-e2e'

// Stress tests renderPageClient(): renderings that supersede each other while they are routing, loading, or rendering.
// - Each hook of the app calls window.testHook(), see /renderer/testHook.ts
// - A test holds a hook to keep a rendering pending, and then starts another rendering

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

  test('link clicked again while its page is loading', async () => {
    await load('/')
    await hold('data /page/1')
    await click('/page/1')
    await reached('data /page/1')
    await click('/page/1')
    await rendered('/page/1')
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
    // The +data hook of the first rendering stays pending
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    await click('/page/2')
    await rendered('/page/2')
    await expectEvent('data /page/1 aborted')
  })

  test('navigation before Vike knows that the hydration can be aborted', async () => {
    await load('/')
    // The first rendering stays pending before Vike reads its +hydrationCanBeAborted setting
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

  test('two navigations waiting for the hydration', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'onCreatePageContext /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('onCreatePageContext /page/1')
    const documentRequests: string[] = []
    const onRequest = (request: { resourceType(): string; url(): string }) => {
      if (request.resourceType() === 'document') documentRequests.push(request.url())
    }
    page.on('request', onRequest)
    await click('/does-not-exist')
    await click('/page/2')
    await release('onCreatePageContext /page/1')
    // Only the newest navigation goes on => /does-not-exist doesn't do a full page load
    await rendered('/page/2')
    page.off('request', onRequest)
    expect(documentRequests.length).toBe(0)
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
    expect(await page.evaluate(() => (window as any).test.previousUrls['data /page/2'])).toBe('/hydration/1')
  })

  test('navigation started before the first rendering routes', async () => {
    await load('/')
    // The first rendering of /page/1 stays before its routing, see /renderer/+onCreateGlobalContext.client.ts
    await page.evaluate(() => sessionStorage.setItem('holdGlobalContext', '1'))
    await page.goto(getServerUrl() + '/page/1')
    await page.waitForFunction(() => typeof (window as any).releaseGlobalContext === 'function')
    await click('/page/2')
    await page.evaluate(() => (window as any).releaseGlobalContext())
    // The user's click supersedes the first rendering
    await rendered('/page/2')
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

  test('first rendering fails while a navigation waits for the hydration', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /hydration/1'))
    await page.goto(getServerUrl() + '/hydration/1')
    await reached('data /hydration/1')
    // The navigation waits, because /hydration/1 sets +hydrationCanBeAborted to false
    await click('/page/2')
    await fail('data /hydration/1')
    await rendered('/page/2')
    expectLog('Error thrown by data /hydration/1', { filter: (log) => log.logSource === 'Browser Error' })
    // The navigation supersedes the first rendering, whose error page isn't rendered
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.includes('onRenderClient /hydration/1')).toBe(false)
  })

  test('navigation cancelled by throw abort() while the error page of the first rendering is loading', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    await hold('onCreatePageContext /page/1')
    await fail('data /page/1')
    // The error page is loading
    await page.waitForFunction(() =>
      (window as any).test.held.some((call: { id: string }) => call.id === 'onCreatePageContext /page/1'),
    )
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/2') return 'abort'
      }
    })
    await click('/page/2')
    await reached('onBeforeRoute /page/2')
    await release('onCreatePageContext /page/1')
    // The cancelled navigation leaves the page of the failed hydration => its error page is rendered
    await rendered('/page/1')
    expect(await page.textContent('#data')).toBe('error page')
    expectLog('Error thrown by data /page/1', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('navigation cancelled by throw abort() after a navigation superseded the failing first rendering', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('hold', 'data /page/1'))
    await page.goto(getServerUrl() + '/page/1')
    await reached('data /page/1')
    // The first rendering fails once the navigation supersedes it
    await page.evaluate(() => ((window as any).test.throwOwnErrorUponAbort = true))
    await click('/')
    await rendered('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.throwOwnErrorUponAbort = false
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
    expectLog('Error thrown by data /page/1', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('navigations started a few microtasks apart', async () => {
    // The second navigation starts while the first one is at each of its steps before commitRendering()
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

  test('throw redirect() from onBeforeRoute() of the first rendering', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('redirect', '/page/2'))
    await page.goto(getServerUrl() + '/page/1')
    await rendered('/page/2')
    // The redirect target renders with its own route, not the one the server sent for /page/1
    expect(await page.textContent('#data')).toBe('{"client":"2"}')
  })

  test('throw render() from onBeforeRoute() of the first rendering to a URL without page', async () => {
    await load('/')
    await page.evaluate(() => sessionStorage.setItem('render', '/does-not-exist'))
    await page.goto(getServerUrl() + '/page/1')
    // A full page load would re-run the first rendering => the error page is rendered instead
    await page.waitForFunction(() => document.querySelector('#data')?.textContent === 'error page')
    expectLog("Can't render /does-not-exist", { filter: (log) => log.logSource === 'Browser Error' })
    // rendered() asserts that the navigation fires the error page's pageContext.abortSignal
    await click('/page/2')
    await rendered('/page/2')
  })

  test('throw redirect() from onBeforeRoute(), then the redirect target cancelled by throw abort()', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/1') return 'redirect /page/2'
        if (id === 'onBeforeRoute /page/2') return 'abort'
      }
    })
    await click('/page/1')
    await reached('onBeforeRoute /page/2')
    await page.waitForTimeout(500)
    // The redirect target is cancelled => the page stays as it was
    expect(await page.evaluate(() => window.location.pathname)).toBe('/')
    expect(await page.textContent('h1')).toBe('/')
    // The next navigation renders
    await click('/page/3')
    await rendered('/page/3')
  })

  test('navigation started by the onBeforeRoute() hook of another navigation, then cancelled by throw abort()', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /page/1') document.querySelector<HTMLElement>('a[href="/page/2"]')!.click()
        if (id === 'onBeforeRoute /page/2') return 'abort'
      }
    })
    await click('/page/1')
    await reached('onBeforeRoute /page/2')
    // The navigation that onBeforeRoute() started is cancelled => the first navigation renders
    await rendered('/page/1')
    // The next navigation renders
    await click('/page/3')
    await rendered('/page/3')
  })

  test('navigation to a URL without page whose onBeforeRoute() hook starts another navigation', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'onBeforeRoute /does-not-exist') document.querySelector<HTMLElement>('a[href="/page/1"]')!.click()
      }
    })
    let onDocumentRequest!: (url: string) => void
    const documentRequest = new Promise<string>((resolve) => (onDocumentRequest = resolve))
    const onRequest = (request: { resourceType(): string; url(): string }) => {
      if (request.resourceType() === 'document') onDocumentRequest(request.url())
    }
    page.on('request', onRequest)
    await click('/does-not-exist')
    // The navigation that onBeforeRoute() started hasn't routed yet => /does-not-exist isn't superseded, and it does a full page load
    expect(await documentRequest).toBe(getServerUrl() + '/does-not-exist')
    page.off('request', onRequest)
    expectLog('the server responded with a status of 404', { filter: (log) => log.logSource === 'Browser Error' })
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

  test('error thrown by onBeforeRoute() after it started another navigation', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id !== 'onBeforeRoute /page/1') return
        document.querySelector<HTMLElement>('a[href="/page/2"]')!.click()
        throw new Error('Error thrown by onBeforeRoute /page/1')
      }
    })
    await click('/page/1')
    // The error is logged, and the error page isn't rendered
    await rendered('/page/2')
    expect(await page.textContent('#data')).toBe('{"client":"2"}')
    expectLog('Error thrown by onBeforeRoute /page/1', { filter: (log) => log.logSource === 'Browser Error' })
  })

  test('navigation started by the +data hook of another navigation', async () => {
    await load('/')
    await page.evaluate(() => {
      const { test } = window as any
      test.onHookCall = (id: string) => {
        if (id === 'data /page/1') document.querySelector<HTMLElement>('a[href="/page/2"]')!.click()
      }
    })
    await click('/page/1')
    await rendered('/page/2')
    // /page/1 isn't rendered
    const events: string[] = await page.evaluate(() => (window as any).test.events)
    expect(events.includes('onRenderClient /page/1')).toBe(false)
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

  for (const order of [
    ['/page/3', '/page/4'],
    ['/page/4', '/page/3'],
  ]) {
    test(`two overlapping navigations cancelled by throw abort() while a navigation loads - ${order.join(' then ')}`, async () => {
      await load('/')
      await page.evaluate(() => {
        const { test } = window as any
        test.onHookCall = (id: string) => {
          if (id === 'onBeforeRoute /page/3' || id === 'onBeforeRoute /page/4') return 'abort'
        }
      })
      await hold('data /page/2')
      await click('/page/2')
      await reached('data /page/2')
      // Both navigations start before either one reaches its onBeforeRoute() hook
      await page.evaluate((order) => {
        for (const url of order) {
          const link = document.createElement('a')
          link.href = url
          document.body.append(link)
          link.click()
          link.remove()
        }
      }, order)
      // Both navigations reach their onBeforeRoute() hook
      await reached(`onBeforeRoute ${order[0]}`)
      await reached(`onBeforeRoute ${order[1]}`)
      await release('data /page/2')
      // The cancelled navigations are as if they never happened => /page/2 renders
      await rendered('/page/2')
    })
  }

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
    // `pageContext.abortSignal` of each rendering
    renderings: [] as { url: string; abortSignal: AbortSignal }[],
    // The hook calls a test holds: each entry holds one call, 'all' holds every call
    hold: [] as string[] | 'all',
    // The pending hook calls
    held: [] as { id: string; release: () => void; fail: () => void }[],
    // Upon abort, +data throws `abortSignal.reason` like `fetch(url, { signal })` does, or an error of its own
    throwOwnErrorUponAbort: false,
    // Called upon each hook call, e.g. to start a navigation; +onBeforeRoute cancels its navigation if 'abort' is returned, redirects it if 'redirect <url>' is returned, and rewrites its URL if 'render <url>' is returned
    onHookCall: (_id: string): void | 'abort' | `redirect ${string}` | `render ${string}` => {},
  }
  {
    const id = sessionStorage.getItem('hold')
    sessionStorage.removeItem('hold')
    if (id) test.hold = [id]
  }
  {
    // The first rendering's onBeforeRoute() redirects to the 'redirect' URL, or rewrites its URL to the 'render' URL
    const url = sessionStorage.getItem('redirect')
    const urlRewrite = sessionStorage.getItem('render')
    sessionStorage.removeItem('redirect')
    sessionStorage.removeItem('render')
    const id = `onBeforeRoute ${location.pathname}`
    if (url) test.onHookCall = (hookId) => (hookId === id ? `redirect ${url}` : undefined)
    if (urlRewrite) test.onHookCall = (hookId) => (hookId === id ? `render ${urlRewrite}` : undefined)
  }
  const testHook = (hookName: string, url: string, abortSignal?: AbortSignal, previousUrl?: string) => {
    const id = `${hookName} ${url}`
    test.events.push(id)
    test.previousUrls[id] = previousUrl
    const action = test.onHookCall(id)
    if (hookName === 'onBeforeRoute') return action
    // +onCreatePageContext, +data and +onRenderClient
    if (!abortSignal) return
    if (!test.renderings.some((rendering) => rendering.abortSignal === abortSignal)) {
      test.renderings.push({ url, abortSignal })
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

// The rendering of `url` is finished, and it left everything as a single rendering does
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
      renderingsNotAborted: test.renderings
        .filter((rendering: { abortSignal: AbortSignal }) => !rendering.abortSignal.aborted)
        .map((rendering: { url: string }) => rendering.url),
      isRenderingConcurrently,
      transitionsNotEnded: count('onPageTransitionStart') - count('onPageTransitionEnd'),
    }
  })
  expect(JSON.stringify(state)).toBe(
    JSON.stringify({
      h1: url,
      pathname: url,
      held: [],
      renderingsNotAborted: [url],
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
