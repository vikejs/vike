import { createHttpResponseRedirect } from './createHttpResponse.js'
import { expect, describe, it } from 'vitest'

describe('createHttpResponseRedirect()', () => {
  it('encodes the Location header', () => {
    expect(getLocation('/日本/ü?q=é#ş')).toBe('/%E6%97%A5%E6%9C%AC/%C3%BC?q=%C3%A9#%C5%9F')
    expect(getLocation('/a b')).toBe('/a%20b')
    expect(getLocation('/😀')).toBe('/%F0%9F%98%80')
    // Already encoded => no double encoding
    expect(getLocation('/%E6%97%A5/日')).toBe('/%E6%97%A5/%E6%97%A5')
    // Left as-is
    for (const url of [
      '/npm/@org/pkg?a=1&b=[2]#c',
      'https://example.org/100%25',
      'mailto:foo@bar.test?subject=Hello',
    ]) {
      expect(getLocation(url)).toBe(url)
    }
  })
})

function getLocation(url: string) {
  const pageContext = { urlOriginal: '/', pageContextsAborted: [] }
  const { headers } = createHttpResponseRedirect({ url, statusCode: 302 }, pageContext as any)
  // `new Response()` throws if a header contains invalid characters
  return new Response(null, { headers }).headers.get('Location')
}
