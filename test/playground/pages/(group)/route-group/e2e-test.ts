export { testRouteGroup }

import { autoRetry, expect, getServerUrl, page, test } from '@brillout/test-e2e'
import { ensureWasClientSideRouted, testCounter } from '../../../../utils'

function testRouteGroup(isDev: boolean) {
  if (!isDev) return
  // https://github.com/vikejs/vike/issues/3852
  test('pages/(group)/ is scanned by optimizeDeps', async () => {
    await page.goto(getServerUrl() + '/')
    await testCounter()
    await page.click('a[href="/route-group"]')
    await autoRetry(async () => {
      expect(await page.textContent('body')).toContain('Page inside a route group folder (hydrated: true)')
    })
    await ensureWasClientSideRouted('/pages/index')
  })
}
