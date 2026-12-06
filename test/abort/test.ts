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
    const url = getServerUrl() + '/throw-after-render'
    const expectErrThrown = () => autoRetry(() => expectBrowserError('Thrown after render'))

    test('handleErrorExternal() - UI component throws after its page rendered', async () => {
      await page.goto(url)
      await hydrationDone()
      const historyLength = await page.evaluate(() => window.history.length)
      await page.evaluate(() => ((window as any).hasUnsavedChanges = true)) // +onBeforeRoute doesn't run for a handed-over error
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

    test('handleErrorExternal() - the error page shows at the URL a hash link sets while it loads', async () => {
      const isErrorPageCode = (u: URL) => u.pathname.includes('pages_error') || u.pathname.includes('/pages/_error/')
      let releaseErrorPage!: () => void
      const errorPageReleased = new Promise<void>((resolve) => (releaseErrorPage = resolve))
      let errorPageRequested!: () => void
      const errorPageLoading = new Promise<void>((resolve) => (errorPageRequested = resolve))
      await page.route(isErrorPageCode, async (route) => {
        errorPageRequested()
        await errorPageReleased
        await route.continue()
      })
      await page.goto(url)
      await hydrationDone()
      const historyLength = await page.evaluate(() => window.history.length)
      await page.click('#throw')
      await errorPageLoading
      await page.evaluate(() => (location.hash = 'section')) // Like a click on <a href="#section">
      releaseErrorPage()
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Something went wrong.')
      })
      await page.unroute(isErrorPageCode)
      await expectErrThrown()
      await expectUrl('/throw-after-render#section')
      expect(await page.evaluate(() => window.history.length)).toBe(historyLength + 1) // Only the hash link's entry
    })

    test("handleErrorExternal() - `throw render('/some-url')` shows that page at the current URL", async () => {
      await page.goto(url + '?render-about') // The page throws on its own after every load
      const historyLength = await page.evaluate(() => window.history.length)
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await expectUrl('/throw-after-render?render-about')
      expect(await page.evaluate(() => window.history.length)).toBe(historyLength)
    })

    test('handleErrorExternal() - `throw render(404)` shows the error page with `pageContext.is404`', async () => {
      await page.goto(url + '?render-404') // The page throws on its own after every load
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Page not found.')
      })
      await expectUrl('/throw-after-render?render-404')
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
      await page.goto(url)
      await hydrationDone()
      await page.click('#two-values')
      await autoRetry(() => expectBrowserError('First value'))
      expectBrowserError('Second value')
    })

    // Back from an entry the app added with history.pushState(): Vike doesn't re-render the page, as it stays the same
    const backToSamePage = () =>
      page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            window.addEventListener('popstate', () => setTimeout(resolve, 0), { once: true }) // After Vike's listener
            window.history.back()
          }),
      )

    test('handleErrorExternal() - the error page shows after a Back that stays on the same page', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => window.history.pushState(null, '', '?tab=2'))
      await backToSamePage()
      await page.click('#throw')
      await autoRetry(async () => {
        expect(await page.textContent('p')).toBe('Something went wrong.')
      })
      await expectErrThrown()
      await expectUrl('/throw-after-render')
    })

    const isAboutCode = (u: URL) => u.pathname.includes('pages_about') || u.pathname.includes('/pages/about/')
    // Holds the navigation to /about until it loads the code of /about
    const holdNavigationToAbout = async () => {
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

    test('handleErrorExternal() - a navigation goes on when the page it replaces hands over an error and a redirect() once aborted', async () => {
      await page.goto(url + '?hand-over-on-leave')
      await hydrationDone()
      await page.click('a[href="/about"]')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await sleep(500) // Long enough for the redirect()
      await expectUrl('/about')
      await expectErrThrown()
      expectBrowserError('AbortRender')
    })

    test('a Back that stays on the same page cancels a navigation that loads', async () => {
      let releaseAbout!: () => void
      const aboutReleased = new Promise<void>((resolve) => (releaseAbout = resolve))
      await page.route(isAboutCode, async (route) => {
        await aboutReleased
        await route.continue()
      })
      await page.goto(url)
      await hydrationDone()
      await page.evaluate(() => window.history.pushState(null, '', '?tab=2'))
      await page.click('a[href="/about"]')
      await backToSamePage()
      releaseAbout()
      await sleep(500) // Long enough for /about to render
      await page.unroute(isAboutCode)
      expect(await page.textContent('h1')).toBe('Throw after render')
      await expectUrl('/throw-after-render')
    })

    test('handleErrorExternal() - `throw redirect()` navigates', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.click('#redirect-about')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await expectUrl('/about')
    })

    test('handleErrorExternal() - a navigation wins over a redirect() that its old page hands over right after', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.click('#navigate-and-redirect')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('About')
      })
      await sleep(500) // Long enough for the redirect()
      await expectUrl('/about')
      expectBrowserError('AbortRender')
    })

    test('handleErrorExternal() - the last of two redirect() wins', async () => {
      await page.goto(url)
      await hydrationDone()
      await page.click('#two-redirects')
      await sleep(1000) // Long enough for both redirect()
      expect(await page.textContent('h1')).toBe('Welcome')
      await expectUrl('/')
    })

    // An action (e.g. a call to the server) hands over its `redirect()` with the timestamp of when it started: the latest of the action and the navigation wins
    test('handleErrorExternal() - the redirect() of an action that starts after a navigation wins', async () => {
      let releaseAbout!: () => void
      const aboutReleased = new Promise<void>((resolve) => (releaseAbout = resolve))
      await page.route(isAboutCode, async (route) => {
        await aboutReleased
        await route.continue()
      })
      await page.goto(url)
      await hydrationDone()
      await page.click('a[href="/about"]')
      await page.click('#action-start')
      await page.click('#action-redirect')
      await autoRetry(async () => {
        expect(await page.textContent('h1')).toBe('Welcome')
      })
      releaseAbout()
      await sleep(500) // Long enough for /about to render
      await page.unroute(isAboutCode)
      expect(await page.textContent('h1')).toBe('Welcome')
      await expectUrl('/')
    })
    test('handleErrorExternal() - a navigation that starts after an action wins over its redirect()', async () => {
      const releaseNavigationToAbout = await holdNavigationToAbout()
      await page.goto(url)
      await hydrationDone()
      await page.click('#action-start')
      await page.click('a[href="/about"]')
      await page.click('#action-redirect')
      await autoRetry(() => expectBrowserError('AbortRender'))
      await releaseNavigationToAbout()
      await sleep(500) // Long enough for the redirect()
      await expectUrl('/about')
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
