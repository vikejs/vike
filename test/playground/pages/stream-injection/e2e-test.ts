export { testStreamInjection }

import { autoRetry, expect, fetchHtml, getServerUrl, page, test } from '@brillout/test-e2e'

function testStreamInjection() {
  test('stream injection: injected after the first chunk and before the last chunk', async () => {
    const html = await fetchHtml('/stream-injection')
    const iFirst = html.indexOf('<h1>Stream injection</h1>')
    const iLast = html.indexOf('<p id="last">')
    expect(iFirst).not.toBe(-1)
    const injected = [
      '<script id="vike_pageContext"',
      '<script id="vike_globalContext"',
      // The entry <script>
      ' type="module" async',
      // The streamed pageContext value
      '(self.__vike_streamed=',
      // pageContext.injectToStream()
      '<p id="injected">',
    ]
    const misplaced = injected.filter((s) => {
      const i = html.indexOf(s)
      return !(iFirst < i && i < iLast)
    })
    expect(misplaced.join(', ')).toBe('')
  })

  test('stream injection: the client reads the streamed value', async () => {
    await page.goto(getServerUrl() + '/stream-injection')
    await autoRetry(async () => expect(await page.textContent('#value')).toBe('streamed value'))
  })
}
