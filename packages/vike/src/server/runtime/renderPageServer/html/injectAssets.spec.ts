import { describe, it, expect, vi, beforeEach } from 'vitest'
// Vike's own tags: none, unless a test adds some
const htmlTags = vi.hoisted(() => [] as { htmlTag: string; position: 'HTML_END' }[])
vi.mock('./injectAssets/getHtmlTags.js', () => ({ getHtmlTags: async () => htmlTags }))
vi.mock('./injectAssets/getViteDevScript.js', () => ({ getViteDevScript: async () => '' }))
import { injectHtmlTagsToStream, injectHtmlTagsToString } from './injectAssets.js'
import { createHtmlInjector } from './htmlInjector.js'

const getPageContext = (_isStream: boolean) => {
  const injector = createHtmlInjector()
  const pageContext = { _isStream, _htmlInjector: injector, _pageContextPromise: null, __getPageAssets: async () => [] }
  return { pageContext: pageContext as any, injector }
}

beforeEach(() => {
  htmlTags.length = 0
})

describe('the HTML injected with pageContext.injectToStream()', () => {
  it('is inserted as is into an HTML string', async () => {
    const { pageContext, injector } = getPageContext(false)
    injector.inject('\n<pre>a\n<b>b</b></pre>\n')
    const html = await injectHtmlTagsToString(['<html><head></head><body><p>page</p></body></html>'], pageContext, null)
    expect(html).toBe('<html><head></head><body><p>page</p>\n<pre>a\n<b>b</b></pre>\n</body></html>')
  })

  it.each([
    ['<HTML><HEAD></HEAD><BODY>', '</BODY></HTML>'],
    ['<html>\n<head id="h"></head><body class="b">', '</body></html>'],
  ])('is written before the end of the body, however its tags are written (%#)', async (begin, end) => {
    const { pageContext, injector } = getPageContext(true)
    const written: string[] = []
    injector._attach({ write: (html) => written.push(html), flush() {} })
    const { injectAtStreamBegin, injectAtStreamEnd } = injectHtmlTagsToStream(pageContext, null)
    // A `<head>` isn't added if there's one already
    expect(await injectAtStreamBegin([begin])).toBe(begin)
    injector.inject('<p>message</p>')
    // As processStream() does
    const [before, after] = await injectAtStreamEnd([`<p>end</p>${end}`])
    await injector._end(before)
    expect(written.join('') + after).toBe(`<p>end</p><p>message</p>${end}`)
  })

  // E.g. a `<script>` that sets up the client, injected while the `onRenderHtml()` hook runs
  it("is in call order with Vike's scripts at the end of the HTML", async () => {
    htmlTags.push({ htmlTag: '<script id="vike"></script>', position: 'HTML_END' })
    const expected = '<script id="setup"></script><script id="vike"></script></body></html>'

    const string = getPageContext(false)
    string.injector.inject('<script id="setup"></script>')
    const html = await injectHtmlTagsToString(['<html><head></head><body></body></html>'], string.pageContext, null)
    expect(html).toBe(`<html><head></head><body>${expected}`)

    const stream = getPageContext(true)
    stream.injector.inject('<script id="setup"></script>')
    const written: string[] = []
    stream.injector._attach({ write: (html) => written.push(html), flush() {} })
    const { injectAtStreamBegin, injectAtStreamEnd } = injectHtmlTagsToStream(stream.pageContext, null)
    await injectAtStreamBegin(['<html><head></head><body>'])
    const [before, after] = await injectAtStreamEnd(['</body></html>'])
    await stream.injector._end(before)
    expect(written.join('') + after).toBe(expected)
  })
})
