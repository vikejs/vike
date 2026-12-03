export { testRun as test }

import {
  run,
  page,
  test,
  expect,
  getServerUrl,
  fetchHtml,
  autoRetry,
  expectLog,
  partRegex,
  sleep,
} from '@brillout/test-e2e'
import { ensureWasClientSideRouted, expectUrl, testCounter, expectPageContextJsonRequest } from '../utils'

function testRun(
  cmd: 'pnpm run dev:server' | 'pnpm run dev' | 'pnpm run preview' | 'pnpm run prod',
  pageContextInitIsPassedToClient = false,
) {
  run(cmd)

  // See `someFakeData` in server/index.js
  const isMakingPageContextJsonRequest = cmd === 'pnpm run dev:server' || cmd === 'pnpm run prod'
  const isDev = cmd === 'pnpm run dev' || cmd === 'pnpm run dev:server'

  test('HTML', async () => {
    const t = async (url: string) => {
      const html = await fetchHtml(url)
      expect(html).toContain('<h1>Welcome</h1>')
    }
    await t('/')
    await t('/render-homepage')
    await t('/redirect')
  })

  test('DOM', async () => {
    const t = async (url: string) => {
      await page.goto(getServerUrl() + url)
      expect(await page.textContent('h1')).toBe('Welcome')
      await testCounter()
    }
    await t('/')
    await t('/render-homepage')
    await t('/redirect')
  })

  test('rewrite - client-side (with Client Routing)', async () => {
    await page.goto(getServerUrl() + '/about')
    expect(await page.textContent('h1')).toBe('About')
    await hydrationDone()
    const done = expectPageContextJsonRequest(pageContextInitIsPassedToClient)
    await page.click('a[href="/render-homepage"]')
    await autoRetry(async () => {
      expect(await page.textContent('h1')).toBe('Welcome')
    })
    await testCounter()
    done()
    await ensureWasClientSideRouted('/pages/about')
  })

  test('redirect - server-side', async () => {
    await page.goto(getServerUrl() + '/redirect')
    await expectUrl('/')
  })

  test('redirect - client-side (with Client Routing)', async () => {
    await page.goto(getServerUrl() + '/about')
    await expectUrl('/about')
    await hydrationDone()
    const done = expectPageContextJsonRequest(pageContextInitIsPassedToClient)
    await page.click('a[href="/redirect"]')
    await expectUrl('/')
    await testCounter()
    done()
    await ensureWasClientSideRouted('/pages/about')
  })

  {
    const url = getServerUrl() + '/show-error-page'
    const expectErrServer = () => {
      // Maybe we should also show a log in production?
      if (cmd === 'pnpm run prod') return
      expectLog(partRegex`HTTP response ${/.*/} /show-error-page 499`, { filter: (log) => log.logSource === 'stderr' })
    }
    const expectErrClient = () =>
      expectLog('Failed to load resource: the server responded with a status of 499 (unknown)', {
        filter: (log) =>
          log.logSource === 'Browser Error' && partRegex`http://${/[^\/]+/}:3000/show-error-page`.test(log.logInfo),
      })
    test('render error page - HTML', async () => {
      const response = await fetch(url)
      expect(response.status).toBe(499)
      expectErrServer()
      expectLog('Unexpected status code 499', { filter: (log) => log.logSource === 'stderr' })
      const html = await response.text()
      expect(html).toContain('Testing throw render error page.')
      expect(html).toContain('<p style="font-size:1.3em">Testing throw render error page.</p>')
      expect(html).toContain('"abortReason":"Testing throw render error page."')
    })

    test('render error page - server-side routing', async () => {
      await page.goto(url)
      expectErrServer()
      expectErrClient()
      await testCounter()
      await expectUrl('/show-error-page')
    })

    test('render error page - client-side routing', async () => {
      await page.goto(getServerUrl() + '/about')
      await expectUrl('/about')
      await hydrationDone()
      const done = expectPageContextJsonRequest(pageContextInitIsPassedToClient)
      const pageContextJsonRequests: string[] = []
      const onRequest = (request: { url(): string }) => {
        if (new URL(request.url()).pathname.endsWith('.pageContext.json')) pageContextJsonRequests.push(request.url())
      }
      page.on('request', onRequest)
      await page.click('a[href="/show-error-page"]')
      await testCounter()
      page.off('request', onRequest)
      done()
      // One `.pageContext.json` request:
      // - If pageContextInitIsPassedToClient, the page's request: guard() runs on the server-side, and its response carries the error page's pageContext
      // - Otherwise, the error page's request: guard() runs on the client-side
      expect(pageContextJsonRequests.length).toBe(1)
      expect(await page.textContent('p')).toBe('Testing throw render error page.')
      expect(await page.textContent('#data')).toBe(
        '{"abortStatusCode":499,"abortReason":"Testing throw render error page."}',
      )
      await expectUrl('/show-error-page')
      await ensureWasClientSideRouted('/pages/about')
      if (
        // guard() is called on the client-side => warning is shown on the server-side (not on the client-side)
        !isMakingPageContextJsonRequest &&
        // The warning isn't shown on the client-side in production
        isDev
      )
        expectLog('Unexpected status code 499', { filter: (log) => log.logSource === 'Browser Warning' })
    })
  }

  test('render(404) - client-side routing', async () => {
    await page.goto(getServerUrl() + '/about')
    await expectUrl('/about')
    await hydrationDone()
    const done = expectPageContextJsonRequest(pageContextInitIsPassedToClient)
    await page.click('a[href="/render-404"]')
    await autoRetry(async () => {
      expect(await page.textContent('p')).toBe('Page not found.')
    })
    expect(await page.textContent('#data')).toBe('{"abortStatusCode":404}')
    done()
    await expectUrl('/render-404')
    await ensureWasClientSideRouted('/pages/about')
  })

  test('permanent redirect', async () => {
    const url = getServerUrl() + '/permanent-redirect'
    // server-side
    const resp = await fetch(url, { redirect: 'manual' })
    expect(resp.status).toBe(301)
    // client-side
    await page.click('a[href="/permanent-redirect"]')
    await expectUrl('/')
  })

  test('external redirect - client-side', async () => {
    await page.goto(getServerUrl() + '/')
    await hydrationDone()
    await page.click('a[href="/redirect-external"]')
    await page.waitForURL('https://brillout.github.io/star-wars/')
  })
  test('external redirect - server-side', async () => {
    await page.goto(getServerUrl() + '/redirect-external')
    await page.waitForURL('https://brillout.github.io/star-wars/')
  })

  test('permanent external redirect', async () => {
    const url = getServerUrl() + '/permanent-redirect'
    // server-side
    const resp = await fetch(url, { redirect: 'manual' })
    expect(resp.status).toBe(301)
    // client-side
    await page.goto(getServerUrl() + '/')
    await hydrationDone()
    await page.click('a[href="/star-wars-api/films/1.json"]')
    await page.waitForURL('https://brillout.github.io/star-wars/api/films/1.json')
  })

  test('throw abort() - link', async () => {
    await page.goto(getServerUrl() + '/abort-navigation')
    await hydrationDone()
    // Prefetching links (upon hover and when they're in the viewport) calls onBeforeRoute() with `pageContext.isPrefetch === true`
    let prefetchDialogs = 0
    const onPrefetchDialog = async (dialog: { dismiss(): Promise<void> }) => {
      prefetchDialogs++
      await dialog.dismiss()
    }
    page.on('dialog', onPrefetchDialog)
    await page.hover('a[href="/"]')
    await page.waitForTimeout(1000)
    page.off('dialog', onPrefetchDialog)
    expect(prefetchDialogs).toBe(0)
    let dialog = answerConfirm(false)
    await page.click('a[href="/"]')
    await dialog
    await expectUrl('/abort-navigation')
    // Neither re-rendered nor reloaded
    await testCounter(1)
    // The next navigation calls onBeforeRoute() again
    dialog = answerConfirm(true)
    await page.click('a[href="/"]')
    await dialog
    await autoRetry(async () => {
      expect(await page.textContent('h1')).toBe('Welcome')
    })
    await ensureWasClientSideRouted('/pages/abort-navigation')
  })

  test('throw abort() - back navigation', async () => {
    await page.goto(getServerUrl() + '/')
    await hydrationDone()
    await page.click('a[href="/about"]')
    await autoRetry(async () => {
      expect(await page.textContent('h1')).toBe('About')
    })
    await page.click('a[href="/abort-navigation"]')
    await testCounter()
    const dialog = answerConfirm(false)
    // Jump back over two history entries
    await page.evaluate(() => window.history.go(-2))
    await dialog
    // Vike reverts the URL
    await expectUrl('/abort-navigation')
    await testCounter(1)
    await ensureWasClientSideRouted('/pages/index')
  })

  {
    const isErrorPageRequest = (url: URL) => url.pathname.endsWith('.pageContext.json') && url.searchParams.has('_vike')
    const expectErrHydration = () =>
      expectLog('Testing +data error upon hydration.', { filter: (log) => log.logSource === 'Browser Error' })

    test('throw abort() - while the error page of a hydration error loads', async () => {
      const errorPage = await holdRequest(isErrorPageRequest)
      await page.goto(getServerUrl() + '/hydration-error')
      await errorPage.held
      await page.evaluate(() => ((window as any).hasUnsavedChanges = true))
      const dialog = answerConfirm(false)
      await page.click('a[href="/about"]')
      await dialog
      errorPage.release()
      await autoRetry(async () => {
        expect(await page.textContent('#page-content')).toContain('Something went wrong.')
      })
      await expectUrl('/hydration-error')
      await expectRenderingFinished('/hydration-error')
      await testCounter()
      expectErrHydration()
    })

    test('throw abort() - on a page that replaced a failing hydration', async () => {
      await page.goto(getServerUrl() + '/hydration-error?deferred')
      await page.waitForFunction(() => (window as any).throwHydrationError)
      await page.click('a[href="/"]')
      await testCounter()
      await page.evaluate(() => (window as any).throwHydrationError())
      const aboutData = await holdAboutData()
      await page.click('a[href="/about"]')
      await aboutData.held
      await page.evaluate(() => ((window as any).hasUnsavedChanges = true))
      const dialog = answerConfirm(false)
      await page.click('a[href="/abort-navigation"]')
      await dialog
      await aboutData.release()
      // The navigation to /about isn't the rendering of an error page => the cancelled navigation also cancels it
      await aboutData.aborted()
      await expectUrl('/')
      await testCounter(1)
      expectErrHydration()
    })
  }

  {
    const url = getServerUrl() + '/throw-after-render'
    const expectErrThrown = () => autoRetry(() => expectBrowserError('Thrown after render'))

    test('handleErrorExternal() - UI component throws after its page rendered', async () => {
      await page.goto(url)
      await hydrationDone()
      const historyLength = await page.evaluate(() => window.history.length)
      await page.click('#throw')
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Something went wrong.')
      })
      expect(await page.textContent('#data')).toBe('{}')
      await testCounter()
      await expectErrThrown()
      await expectUrl('/throw-after-render')
      expect(await page.evaluate(() => window.history.length)).toBe(historyLength)
      await ensureWasClientSideRouted('/pages/throw-after-render')
    })

    test("handleErrorExternal() - no hard reload when the error page's .pageContext.json is missing", async () => {
      const glob = '**/*.pageContext.json*'
      await page.route(glob, (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }))
      await page.goto(url)
      await hydrationDone()
      const stopCounting = countDocumentRequests()
      await page.click('#throw')
      await expectErrThrown()
      await autoRetry(() => expectBrowserError("couldn't be fetched"))
      await page.unroute(glob)
      expect(stopCounting()).toBe(0)
      expectBrowserError('Failed to load resource: the server responded with a status of 404')
    })

    test("handleErrorExternal() - no hard reload when `throw render('/some-url')` can't be rendered on the client-side", async () => {
      const stopCounting = countDocumentRequests()
      await page.goto(url + '?render-url') // The page throws on its own after every load
      await sleep(1500) // Long enough for several reloads
      expect(stopCounting()).toBe(1)
      expect(await page.textContent('p')).toBe('Something went wrong.')
      await expectUrl('/throw-after-render?render-url')
      await autoRetry(() => expectBrowserError("Can't render /does-not-exist"))
    })

    test('handleErrorExternal() - a value that a newer rendering replaces is logged', async () => {
      await page.goto(url + '?two-values')
      await autoRetry(() => expectBrowserError('First value'))
      expectBrowserError('Second value')
      await autoRetry(() => expectLog('handleErrorExternal() settled'))
    })

    // Holds the navigation to /about until it loads the code of /about
    const holdNavigationToAbout = async () => {
      const isAboutCode = (u: URL) => u.pathname.includes('pages_about') || u.pathname.includes('/pages/about/')
      let releaseAbout!: () => void
      const aboutReleased = new Promise<void>((resolve) => (releaseAbout = resolve))
      await page.route(isAboutCode, async (route) => {
        await aboutReleased
        await route.continue()
      })
      return async function releaseNavigationToAbout() {
        releaseAbout()
        await autoRetry(async () => {
          expect(await page.textContent('h1')).toBe('About')
        })
        await page.unroute(isAboutCode)
        await expectUrl('/about')
      }
    }

    test('handleErrorExternal() - a navigation goes on when the page it replaces throws', async () => {
      const releaseNavigationToAbout = await holdNavigationToAbout()
      await page.goto(url + '?throw-on-leave') // The page throws once a navigation aborts it
      await hydrationDone()
      await page.click('a[href="/about"]')
      await expectErrThrown()
      await releaseNavigationToAbout()
    })

    test('handleErrorExternal() - a navigation goes on when the page it replaces hands over an error once aborted', async () => {
      await page.goto(url + '?hand-over-on-leave')
      await hydrationDone()
      await page.click('a[href="/about"]')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await expectUrl('/about')
      await expectErrThrown()
    })

    test('handleErrorExternal() - a value handed over with the pageContext of a page that a navigation replaced is logged', async () => {
      await page.goto(url + '?hand-over-once-replaced')
      await hydrationDone()
      await page.click('a[href="/about"]')
      await expectRenderingFinished('/about')
      await page.evaluate(() => (window as any).handOver())
      await sleep(500) // Long enough for React to render an error page
      expect(await page.evaluate(() => document.getElementById('root')!.innerHTML)).not.toContain(
        'Something went wrong.',
      )
      expect(await page.textContent('h1')).toBe('About')
      await expectUrl('/about')
      await expectErrThrown()
    })

    test('handleErrorExternal() - `throw redirect()` handed over by the page a navigation replaces is swallowed', async () => {
      await page.goto(url + '?redirect-on-leave')
      await hydrationDone()
      await page.click('a[href="/about"]')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await expectUrl('/about')
    })

    test('handleErrorExternal() - `throw redirect()` handed over by the page that the error page replaces is swallowed', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => {
        ;(window as any).renderingHeld = new Promise((resolve) => ((window as any).releaseRendering = resolve))
      })
      await page.click('a[href="/render-404"]')
      await expectUrl('/render-404') // +onRenderClient renders the error page once the test releases it
      await page.click('#redirect-about')
      await page.evaluate(() => (window as any).releaseRendering())
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Page not found.')
      })
      await expectUrl('/render-404')
    })

    test("handleErrorExternal() - an error caused by firing pageContext.abortSignal isn't logged", async () => {
      const releaseNavigationToAbout = await holdNavigationToAbout()
      await page.goto(url + '?abort-on-leave') // The page throws `pageContext.abortSignal.reason` once a navigation aborts it
      await hydrationDone()
      await page.click('a[href="/about"]')
      // React unmounts the page that threw
      await autoRetry(async () => {
        expect(await page.textContent('#root')).toBe('')
      })
      await releaseNavigationToAbout()
    })

    test('handleErrorExternal() - a navigation goes on when the page it replaces throws while the next page renders', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => {
        ;(window as any).renderingHeld = new Promise((resolve) => ((window as any).releaseRendering = resolve))
      })
      await page.click('a[href="/about"]')
      await expectUrl('/about') // +onRenderClient renders /about once the test releases it
      await page.click('#throw')
      await expectErrThrown()
      await page.evaluate(() => (window as any).releaseRendering())
      await autoRetry(() => expectLog('handleErrorExternal() settled'))
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
    })

    test('handleErrorExternal() - a navigation goes on when the page it replaces throws once a navigation it superseded returned', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => {
        ;(window as any).transitionHeld = () => new Promise((resolve) => ((window as any).releaseTransition = resolve))
      })
      await page.click('a[href="/about"]')
      await page.waitForFunction(() => (window as any).releaseTransition) // The navigation to /about is committed
      await page.evaluate(() => {
        ;(window as any).routingHeld = () => new Promise((resolve) => ((window as any).releaseRouting = resolve))
      })
      await page.click('a[href="/"]')
      await page.waitForFunction(() => (window as any).releaseRouting) // The navigation to / isn't committed yet
      await page.evaluate(() => (window as any).releaseTransition()) // The navigation to /about returns, superseded
      await page.click('#throw')
      await expectErrThrown()
      await page.evaluate(() => (window as any).releaseRouting())
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('Welcome')
      })
      await expectUrl('/')
      expectLog('asynchronous routing is deprecated', { filter: (log) => log.logSource === 'Browser Warning' })
    })

    test('handleErrorExternal() - the error page shows when the page that React unmounts throws', async () => {
      await page.goto(url + '?throw-on-unmount') // The page throws once React unmounts it
      await hydrationDone()
      await page.click('a[href="/about"]')
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Something went wrong.')
      })
      await expectUrl('/about')
      await expectErrThrown()
    })

    const expectErrorPage = () =>
      autoRetry(
        async () => {
          // Not page.textContent('p'), which waits for a <p>: React may have unmounted the page
          expect(await page.evaluate(() => document.getElementById('root')!.innerHTML)).toContain(
            'Something went wrong.',
          )
        },
        { timeout: 5000 },
      )

    // Holds the error page's pageContext.json request until releaseErrorPage()
    const holdErrorPage = async () => {
      const isErrorPageRequest = (u: URL) => u.pathname.endsWith('.pageContext.json')
      let release!: () => void
      const errorPageReleased = new Promise<void>((resolve) => (release = resolve))
      let setHeld!: () => void
      const errorPageHeld = new Promise<void>((resolve) => (setHeld = resolve))
      await page.route(isErrorPageRequest, async (route) => {
        setHeld()
        await errorPageReleased
        await route.continue()
      })
      return {
        errorPageHeld,
        async releaseErrorPage() {
          release()
          await expectErrorPage()
          await page.unroute(isErrorPageRequest)
        },
      }
    }

    test('handleErrorExternal() - the error page shows when `throw abort()` cancels the navigation that superseded it', async () => {
      await page.goto(url)
      await hydrationDone()
      const { errorPageHeld, releaseErrorPage } = await holdErrorPage()
      await page.click('#throw') // React unmounts the page
      await errorPageHeld
      await page.evaluate(() => {
        ;(window as any).hasUnsavedChanges = true
        // A link outside of the React root
        const a = document.createElement('a')
        a.href = '/'
        a.id = 'outside-link'
        a.textContent = 'Outside link'
        document.body.append(a)
      })
      const dialog = answerConfirm(false)
      await page.click('#outside-link')
      await dialog
      await releaseErrorPage()
      await page.evaluate(() => ((window as any).hasUnsavedChanges = false))
      await expectUrl('/throw-after-render')
      await expectErrThrown()
    })

    test('handleErrorExternal() - the error page shows when a same-page Back superseded it', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => window.history.pushState(null, '', '/throw-after-render?tab=2'))
      const { errorPageHeld, releaseErrorPage } = await holdErrorPage()
      await page.click('#throw') // React unmounts the page
      await errorPageHeld
      await page.goBack()
      await expectUrl('/throw-after-render')
      await releaseErrorPage()
      await expectErrThrown()
    })

    test('handleErrorExternal() - the error page shows when `throw abort()` cancels the navigation that superseded it during hydration', async () => {
      await holdHydration()
      await page.goto(url + '?hand-over-during-hydration')
      await page.waitForFunction(() => (window as any).releaseRouting && (window as any).handOver)
      await page.evaluate(() => {
        ;(window as any).handOver()
        ;(window as any).hasUnsavedChanges = true
      })
      await page.click('a[href="/"]')
      const dialog = answerConfirm(false)
      await page.evaluate(() => (window as any).releaseRouting())
      await dialog
      await expectErrorPage()
      await page.evaluate(() => ((window as any).hasUnsavedChanges = false))
      await expectUrl('/throw-after-render?hand-over-during-hydration')
      await expectErrThrown()
      expectLog('asynchronous routing is deprecated', { filter: (log) => log.logSource === 'Browser Warning' })
    })

    test('handleErrorExternal() - a navigation supersedes a `throw redirect()` handed over before it during hydration', async () => {
      await holdHydration()
      await page.goto(url + '?hand-over-during-hydration')
      await page.waitForFunction(() => (window as any).releaseRouting && (window as any).handOverRedirect)
      await page.evaluate(() => {
        ;(window as any).handOverRedirect()
      })
      await page.click('a[href="/"]')
      await page.evaluate(() => (window as any).releaseRouting())
      await expectRenderingFinished('/')
      await expectUrl('/')
      expectLog('asynchronous routing is deprecated', { filter: (log) => log.logSource === 'Browser Warning' })
    })

    if (isMakingPageContextJsonRequest) {
      test('handleErrorExternal() - the error page shows after a navigation fails once `throw abort()` cancelled the navigation that superseded it', async () => {
        await page.goto(url)
        await hydrationDone()
        let setHeld!: () => void
        const held = new Promise<void>((resolve) => (setHeld = resolve))
        let fail!: () => void
        const failed = new Promise<void>((resolve) => (fail = resolve))
        await page.route(
          '**/about/index.pageContext.json',
          async (route) => {
            setHeld()
            await failed
            await route.abort()
          },
          { times: 1 },
        )
        await page.click('a[href="/about"]')
        await held // The navigation to /about is committed
        await page.evaluate(() => ((window as any).hasUnsavedChanges = true))
        const dialog = answerConfirm(false)
        await page.click('a[href="/"]')
        await dialog
        await page.evaluate(() => ((window as any).hasUnsavedChanges = false))
        fail() // The navigation to /about fails
        await autoRetry(() => expectBrowserError('Failed to fetch'))
        await page.click('#throw') // React unmounts the page
        await expectErrorPage()
        await expectUrl('/throw-after-render')
        await expectErrThrown()
        expectBrowserError('Failed to load resource: net::ERR_FAILED')
      })
    }

    test('handleErrorExternal() - a value handed over once the error page failed to render is handled', async () => {
      const glob = '**/*.server.pageContext.json*' // The error page's request
      await page.route(glob, (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }))
      await page.goto(url)
      await hydrationDone()
      await page.click('#redirect-after-error-page-failed')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await page.unroute(glob)
      await expectUrl('/about')
      expectBrowserError('First value')
      expectBrowserError("couldn't be fetched")
      expectBrowserError('Failed to load resource: the server responded with a status of 404')
    })

    test("handleErrorExternal() - an error caused by firing pageContext.abortSignal isn't handled once the error page failed to render", async () => {
      await page.goto(url)
      await hydrationDone()
      const glob = '**/*.server.pageContext.json*' // The error page's request
      await page.route(glob, (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }), {
        times: 1,
      })
      await page.click('#abort-reason-after-error-page-failed')
      await autoRetry(() => expectLog('handleErrorExternal() settled'))
      await page.unroute(glob)
      expect(await page.textContent('h1')).toBe('Throw after render')
      await expectUrl('/throw-after-render')
      expectBrowserError('First value')
      expectBrowserError("couldn't be fetched")
      expectBrowserError('Failed to load resource: the server responded with a status of 404')
    })

    test('handleErrorExternal() - a value handed over once the error page is shown is logged', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.click('#value-after-error-page')
      await autoRetry(() => expectLog('handleErrorExternal() settled'))
      // Not the render(404) handed over second
      expect(await page.textContent('p')).toBe('Something went wrong.')
      expectBrowserError('First value')
      expectBrowserError('AbortRender')
    })

    test('handleErrorExternal() - an error of the error page is logged once', async () => {
      let errorPageErrors = 0
      const onConsole = (msg: { type(): string; text(): string }) => {
        if (msg.type() === 'error' && msg.text().includes('Thrown by the error page')) errorPageErrors++
      }
      page.on('console', onConsole)
      await page.goto(url + '?error-page-throws') // The page throws on its own, then the error page throws
      await autoRetry(() => expectBrowserError('Thrown by the error page'))
      await sleep(1000) // Long enough for a second error page
      page.off('console', onConsole)
      expect(errorPageErrors).toBe(1)
      expect(await page.textContent('#root')).toBe('') // React unmounted the error page that threw
      await expectUrl('/throw-after-render?error-page-throws')
      await expectErrThrown()
    })

    if (isMakingPageContextJsonRequest) {
      test("handleErrorExternal() - no hard reload when the .pageContext.json of `throw render('/some-url')` is missing", async () => {
        const glob = '**/about/index.pageContext.json'
        await page.route(glob, (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }))
        const stopCounting = countDocumentRequests()
        await page.goto(url + '?render-about') // The page throws on its own after every load
        await sleep(1500) // Long enough for several reloads
        await page.unroute(glob)
        expect(stopCounting()).toBe(1)
        expect(await page.textContent('p')).toBe('Something went wrong.')
        expectBrowserError("couldn't be fetched")
        expectBrowserError('Failed to load resource: the server responded with a status of 404')
      })
    }

    test("handleErrorExternal() - `throw redirect('/some-url')` can hard load a page the client can't render", async () => {
      await page.goto(url + '?redirect-html-only')
      await expectUrl('/html-only')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('HTML only')
      })
    })

    if (isMakingPageContextJsonRequest) {
      test('handleErrorExternal() - `throw redirect()` to the URL of the page that threw can hard load it', async () => {
        await page.goto(url)
        await hydrationDone()
        const glob = '**/throw-after-render/index.pageContext.json'
        await page.route(glob, (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }))
        const stopCounting = countDocumentRequests()
        await page.click('#redirect-self')
        await sleep(1500) // Long enough for the hard load
        await page.unroute(glob)
        expect(stopCounting()).toBe(1)
        expect(await page.textContent('h1')).toBe('Throw after render')
        await testCounter() // The hard load reset the counter
        expectBrowserError('Failed to load resource: the server responded with a status of 404')
      })
    }

    // Static assets are hard reloaded only in production
    if (!isDev) {
      test("handleErrorExternal() - no hard reload loop when the error page's JavaScript is missing", async () => {
        const glob = '**/assets/entries/pages_error.*.js'
        await page.route(glob, (route) => route.abort())
        const stopCounting = countDocumentRequests()
        let pageErrors = 0
        const onPageError = () => pageErrors++
        page.on('pageerror', onPageError)
        await page.goto(url + '?late') // The page throws on its own after every load
        await sleep(1500) // Long enough for several reloads
        await page.unroute(glob)
        page.off('pageerror', onPageError)
        // One reload: the reloaded page doesn't reload again
        expect(stopCounting()).toBe(2)
        expect(pageErrors).toBe(0) // The loading error is logged, not thrown
        await expectErrThrown()
        await autoRetry(() => expectBrowserError('Failed to fetch dynamically imported module'))
        expectBrowserError('Failed to load resource: net::ERR_FAILED')
      })
    }
  }
}

async function hydrationDone() {
  await testCounter()
}

function expectBrowserError(logText: string) {
  expectLog(logText, { filter: (log) => log.logSource === 'Browser Error' })
}

function countDocumentRequests() {
  let count = 0
  const onRequest = (request: { isNavigationRequest(): boolean }) => {
    if (request.isNavigationRequest()) count++
  }
  page.on('request', onRequest)
  return () => {
    page.off('request', onRequest)
    return count
  }
}

// Click on Cancel (or OK) of the next window.confirm() dialog
function answerConfirm(accept: boolean) {
  return new Promise<void>((resolve) => {
    page.once('dialog', async (dialog) => {
      await (accept ? dialog.accept() : dialog.dismiss())
      resolve()
    })
  })
}

async function holdRequest(match: (url: URL) => boolean) {
  let setHeld!: () => void
  const held = new Promise<void>((resolve) => (setHeld = resolve))
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    match,
    async (route) => {
      setHeld()
      await released
      await route.continue()
    },
    { times: 1 },
  )
  return { held, release }
}

// Holds the hydration, not the navigations after it
async function holdHydration() {
  await page.addInitScript(() => {
    if (location.search !== '?hand-over-during-hydration') return
    ;(window as any).routingHeld = () => {
      delete (window as any).routingHeld
      return new Promise((resolve) => ((window as any).releaseRouting = resolve))
    }
  })
}

async function holdAboutData() {
  await page.evaluate(() => {
    const w = window as any
    w.holdAboutData = (abortSignal: AbortSignal) => {
      w.aboutDataAbortSignal = abortSignal
      return new Promise((resolve) => (w.releaseAboutData = resolve))
    }
  })
  return {
    held: page.waitForFunction(() => (window as any).releaseAboutData),
    release: () => page.evaluate(() => (window as any).releaseAboutData()),
    aborted: () => page.waitForFunction(() => (window as any).aboutDataAbortSignal.aborted),
  }
}

// The rendering went until its end (page scrolling included), not only until +onRenderClient
async function expectRenderingFinished(url: string) {
  await autoRetry(async () => {
    expect(await page.evaluate(() => (window as any)._vike?.fullyRenderedUrl)).toBe(url)
  })
}
