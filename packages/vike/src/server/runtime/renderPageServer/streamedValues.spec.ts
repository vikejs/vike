import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('../../../client/assertEnvClient.js', () => ({}))
vi.mock('../loggerRuntime.js', () => ({ logRuntimeError: vi.fn() }))
// The transports serialize `pageContext._obj`
vi.mock('./html/serializeContext.js', () => ({
  getPageContextClientSerialized: (pageContext: { _obj: Record<string, unknown> }) => {
    const { serialized, streamedValues } = serialize(pageContext._obj, pageContext)
    return { pageContextSerialized: serialized, streamedValues }
  },
}))
import { stringify } from '@brillout/json-serializer/stringify'
import { getReplacer } from './streamedValues/registry.js'
import { getPageContextJson, getPageContextJsonFile } from './getPageContextJson.js'
import { serializePageContextHtml, getStreamedValuesLinesPrerendered } from './html/streamedValuesHtml.js'
import { getHtmlInjector } from './html/htmlInjector.js'
import { parsePageContextHtml } from '../../../client/shared/streamedValues.js'
import { readPageContextJson } from '../../../client/runtime-client-routing/streamedValues.js'
import { logRuntimeError } from '../loggerRuntime.js'

const enc = (s: string) => new TextEncoder().encode(s)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
function streamOf(chunks: unknown[], opts: { onCancel?: () => void; errorAt?: number } = {}) {
  let i = 0
  return new ReadableStream<unknown>(
    {
      pull(c) {
        if (i === opts.errorAt) c.error(new Error('stream failed'))
        else if (i < chunks.length) c.enqueue(chunks[i++])
        else c.close()
      },
      cancel: () => opts.onCancel?.(),
    },
    { highWaterMark: 0 },
  )
}
async function readAll(value: unknown): Promise<unknown[]> {
  const chunks: unknown[] = []
  if (value instanceof ReadableStream) {
    const reader = value.getReader()
    while (true) {
      const { done, value: chunk } = await reader.read()
      if (done) return chunks
      chunks.push(chunk)
    }
  }
  for await (const chunk of value as AsyncIterable<unknown>) chunks.push(chunk)
  return chunks
}

// A server pageContext, as the HTML delivery reads it
const getPageContextHtml = (
  _obj: Record<string, unknown>,
  { isPrerendering = false, cspNonce = null as null | string } = {},
) => ({ _obj, cspNonce, isPrerendering, _requestId: 1 }) as any
function serialize(obj: Record<string, unknown>, pageContext: object) {
  const { replacer, streamedValues } = getReplacer(pageContext)
  return { serialized: stringify(obj, { replacer }), streamedValues }
}

// Client-side navigation: the server's `.pageContext.json` body, read by the client
async function navigation(obj: Record<string, unknown>) {
  const body = getPageContextJson({ _obj: obj } as any)
  if (typeof body === 'string') return { body, pageContext: (await readPageContextJson(new Response(body))) as any }
  const [forClient, forText] = body.tee()
  const pageContextFromServer = (await readPageContextJson(new Response(forClient))) as any
  return { pageContext: pageContextFromServer, text: new Response(forText).text() }
}

// The HTML string: the injected `<script>` tags, once all values have ended
async function getInjectedHtml(pageContext: object): Promise<string> {
  const written: string[] = []
  const injector = getHtmlInjector(pageContext)
  injector._attach({ write: (html) => written.push(html), flush() {} })
  await injector._end()
  return written.join('')
}

// First render: the server's `<script>` tags, run by the "browser", read by the client
function runScripts(html: string, nonce: string) {
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
  expect(scripts.map((s) => s[0]).join('')).toBe(html)
  scripts.forEach(([, attrs, content]) => {
    expect(attrs).toBe(` nonce="${nonce}"`)
    expect(content).not.toMatch(/<\/script|<!--|<script/i)
    new Function(content!)()
  })
}
// A document being parsed: `endDocument()` is the parser reaching its end
function setDocument() {
  const document = Object.assign(new EventTarget(), { readyState: 'loading' })
  ;(globalThis as any).document = document
  return function endDocument() {
    document.readyState = 'interactive'
    document.dispatchEvent(new Event('DOMContentLoaded'))
  }
}
async function firstRender(obj: Record<string, unknown>, { runScriptsFirst = false } = {}) {
  const g = globalThis as any
  g.self = globalThis
  delete g.__vike_streamed
  const pageContextServer = getPageContextHtml(obj, { cspNonce: 'test-nonce' })
  const serialized = serializePageContextHtml(pageContextServer)
  const html = getInjectedHtml(pageContextServer)
  const getHtml = () => html
  if (runScriptsFirst) {
    runScripts(await getHtml(), 'test-nonce')
    return { pageContext: parsePageContextHtml(serialized) as any, getHtml }
  }
  const pageContext = parsePageContextHtml(serialized) as any
  // The scripts run after the client runtime loaded
  getHtml().then((html) => runScripts(html, 'test-nonce'))
  return { pageContext, getHtml }
}

const bytes = Uint8Array.from({ length: 256 }, (_, i) => i)
function getValues() {
  async function* generator() {
    yield 1
    yield { date: new Date(0), inner: Promise.resolve('from generator') }
    yield enc('text')
  }
  const shared = streamOf([enc('shared')])
  return {
    normal: { a: 1, s: '!VikeStream:0', u: undefined },
    stream: streamOf([enc('hello\n'), bytes, enc('€').slice(0, 2), { obj: true }]),
    promise: Promise.resolve({ bytes, map: new Map([[1, 2]]) }),
    generator: generator(),
    nested: Promise.resolve({ stream: streamOf([enc('nested')]), deeper: Promise.resolve(Promise.resolve(42)) }),
    array: [shared, shared],
  }
}
async function expectValues(pageContext: any) {
  expect(pageContext.normal).toEqual({ a: 1, s: '!VikeStream:0', u: undefined })
  expect(pageContext.stream).toBeInstanceOf(ReadableStream)
  const chunks = await readAll(pageContext.stream)
  expect(new TextDecoder().decode(chunks[0] as Uint8Array)).toBe('hello\n')
  expect(chunks[1]).toEqual(bytes)
  expect(chunks[2]).toEqual(enc('€').slice(0, 2))
  expect(chunks[3]).toEqual({ obj: true })
  expect(await pageContext.promise).toEqual({ bytes, map: new Map([[1, 2]]) })
  const generated = await readAll(pageContext.generator)
  expect(generated[0]).toBe(1)
  expect((generated[1] as any).date).toEqual(new Date(0))
  expect(await (generated[1] as any).inner).toBe('from generator')
  expect(generated[2]).toEqual(enc('text'))
  const nested = await pageContext.nested
  expect(await readAll(nested.stream)).toEqual([enc('nested')])
  expect(await nested.deeper).toBe(42)
  // The same value referenced twice is one value
  expect(pageContext.array[0]).toBe(pageContext.array[1])
  expect(await readAll(pageContext.array[0])).toEqual([enc('shared')])
}

beforeEach(() => {
  vi.mocked(logRuntimeError).mockClear()
  setDocument()
})

describe('client-side navigation', () => {
  it('round-trips every kind, nested and mixed, with exact bytes', async () => {
    const { pageContext, text } = await navigation(getValues())
    await expectValues(pageContext)
    expect(logRuntimeError).not.toHaveBeenCalled()
    // The body is one valid JSON value: `[pageContext, ...lines]`
    const json = JSON.parse(await text!)
    expect(json[0].stream).toBe('!VikeStream:0')
    expect(json.at(-1)).toEqual({ s: expect.any(Number), end: true })
    const bodyWithEmptyChunk = streamOf([new Uint8Array(), enc('[{"a":1}\n]\n')])
    expect(await readPageContextJson(new Response(bodyWithEmptyChunk))).toMatchObject({ a: 1 })
  })

  it('without streamed values: the body is the serialized pageContext, as is', async () => {
    const { body, pageContext } = await navigation({ a: 1, date: new Date(0) })
    expect(body).toBe(stringify({ a: 1, date: new Date(0) }))
    expect(pageContext).toEqual({ a: 1, date: new Date(0) })
    expect(getPageContextJsonFile({ _obj: { a: 1 } } as any, null)).toBe('{"a":1}')
  })

  it('a failing value fails alone; the error is logged, not sent', async () => {
    const { pageContext, text } = await navigation({
      rejected: Promise.reject(new Error('secret')),
      failing: streamOf([enc('a')], { errorAt: 1 }),
      nonSerializable: Promise.resolve({ fn: () => {} }),
      ok: Promise.resolve('ok'),
    })
    await expect(pageContext.rejected).rejects.toThrow('failed on the server-side')
    await expect(readAll(pageContext.failing)).rejects.toThrow('failed on the server-side')
    await expect(pageContext.nonSerializable).rejects.toThrow('failed on the server-side')
    expect(await pageContext.ok).toBe('ok')
    expect(logRuntimeError).toHaveBeenCalledTimes(3)
    expect(await text).not.toContain('secret')
  })

  it('navigating away cancels the values on the server', async () => {
    const onCancel = vi.fn()
    const onReturn = vi.fn()
    async function* infinite() {
      try {
        while (true) {
          yield 'tick'
          await sleep(1)
        }
      } finally {
        onReturn()
      }
    }
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const _obj = { s: new ReadableStream({ pull: () => new Promise(() => {}), cancel: onCancel }), g: infinite() }
    const body = getPageContextJson({ _obj } as any) as ReadableStream
    // Like `fetch(url, { signal })`: aborting the signal cancels the response on the server and errors its body
    const abortController = new AbortController()
    const response = new Response(body.pipeThrough(new TransformStream(), { signal: abortController.signal }))
    const pageContextFromServer = (await readPageContextJson(response, abortController.signal)) as any
    abortController.abort()
    const settled = vi.fn()
    readAll(pageContextFromServer.g).then(settled, settled)
    await sleep(10)
    expect(settled).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalled()
    expect(onReturn).toHaveBeenCalled()
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })

  it('a response that ends early fails the values still pending', async () => {
    const reader = (getPageContextJson({ _obj: { p: new Promise(() => {}) } } as any) as ReadableStream).getReader()
    const { value: lineFirst } = await reader.read()
    reader.cancel()
    const pageContextFromServer = (await readPageContextJson(new Response(streamOf([lineFirst])))) as any
    await expect(pageContextFromServer.p).rejects.toThrow('ended before')
  })

  it('breaking out of one value leaves the others intact', async () => {
    const { pageContext } = await navigation({ g: streamOf(['a', 'b', 'c']), late: sleep(20).then(() => 'late') })
    for await (const _ of pageContext.g) break
    expect(await pageContext.late).toBe('late')
  })
})

describe('first render (HTML)', () => {
  it('round-trips every kind, with the CSP nonce, whether the scripts run before or after the client runtime', async () => {
    await expectValues((await firstRender(getValues())).pageContext)
    await expectValues((await firstRender(getValues(), { runScriptsFirst: true })).pageContext)
  })

  it("escapes </script> and <!-- (the script can't be broken out of)", async () => {
    const xss = '</script><script>alert(1)</script><!--  '
    const { pageContext, getHtml } = await firstRender({ p: Promise.resolve({ xss }), s: streamOf([enc(xss)]) })
    expect(await pageContext.p).toEqual({ xss })
    expect(new TextDecoder().decode((await readAll(pageContext.s))[0] as Uint8Array)).toBe(xss)
    expect(await getHtml()).not.toContain('</script><script>alert')
  })

  it('a document that ends without the values fails the values still pending', async () => {
    ;(globalThis as any).self = globalThis
    const serialized = serializePageContextHtml(getPageContextHtml({ p: new Promise(() => {}) }))
    const endDocument = setDocument()
    const pageContext = parsePageContextHtml(serialized) as any
    endDocument()
    await expect(pageContext.p).rejects.toThrow('ended before')
    // The client runtime loaded after the document ended
    await expect((parsePageContextHtml(serialized) as any).p).rejects.toThrow('ended before')
  })

  it('HTML stream: the values are written once the HTML stream ends, then as they are produced', async () => {
    let resolveLater!: (value: string) => void
    const later = new Promise<string>((resolve) => (resolveLater = resolve))
    const pageContext = getPageContextHtml({ now: Promise.resolve('now'), later })
    serializePageContextHtml(pageContext)
    await sleep(0)
    const written: string[] = []
    const injector = getHtmlInjector(pageContext)
    injector._attach({ write: (html) => written.push(html), flush() {} })
    const htmlEnd = injector._end('<p>end</p>')
    expect(written.join('')).toMatch(/^<p>end<\/p><script>.*now.*<\/script>$/)
    const count = written.length
    resolveLater('later')
    await htmlEnd
    expect(written).toHaveLength(count + 1)
    expect(written.at(-1)).toContain('later')
  })

  it("doesn't read the values once the response is cancelled", async () => {
    let reads = 0
    const pageContext = getPageContextHtml({
      g: (async function* () {
        reads++
        yield 1
      })(),
    })
    getHtmlInjector(pageContext)._onCancel()
    serializePageContextHtml(pageContext)
    await sleep(0)
    expect(reads).toBe(0)
  })
})

describe('pre-rendering', () => {
  it('the HTML and index.pageContext.json have the same lines, read once', async () => {
    const values = { s: streamOf([enc('a'), bytes]), p: Promise.resolve(1) }
    const pageContext = getPageContextHtml(values, { isPrerendering: true })
    const serialized = serializePageContextHtml(pageContext)
    const html = await getInjectedHtml(pageContext)
    // The pageContext.json is serialized after the HTML: same ids
    const { serialized: serializedJson } = serialize(values, pageContext)
    expect(`[${serializedJson}]`).toBe(serialized)
    const lines = (await getStreamedValuesLinesPrerendered(pageContext))!
    expect(lines).toHaveLength(4)
    const json = JSON.parse(getPageContextJsonFile(pageContext, lines))
    expect(json).toHaveLength(1 + lines.length)
    expect(lines.every((line) => html.includes(JSON.stringify(line).slice(1, -1).replaceAll('/', '\\/')))).toBe(true)
  })

  it('a failing value fails the pre-rendering', async () => {
    const pageContext = getPageContextHtml({ p: Promise.reject(new Error('boom')) }, { isPrerendering: true })
    serializePageContextHtml(pageContext)
    await expect(getStreamedValuesLinesPrerendered(pageContext)).rejects.toThrow('boom')
  })
})
