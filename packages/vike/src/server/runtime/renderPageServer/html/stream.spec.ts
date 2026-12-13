import {
  awaitFirstChunk,
  pipeToStreamWritableNode,
  processStream,
  stampPipe,
  streamReadableWebToBytes,
  streamToString,
  type StreamPipeNode,
  type StreamPipeWeb,
} from './stream.js'
import { createHtmlInjector, type HtmlInjectorTiming } from './htmlInjector.js'
import { expect, describe, it, vi } from 'vitest'
import { Readable, Writable } from 'node:stream'

describe('streamReadableWebToBytes', () => {
  it('concatenates the chunks without decoding them', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([0x68, 0xc3]))
        controller.enqueue(new Uint8Array([]))
        controller.enqueue(new Uint8Array([0xa9, 0xff]))
        controller.close()
      },
    })
    expect(await streamReadableWebToBytes(stream)).toEqual(new Uint8Array([0x68, 0xc3, 0xa9, 0xff]))
  })
  it('rejects chunks that are not a Uint8Array', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue('hello')
        controller.close()
      },
    })
    await expect(streamReadableWebToBytes(stream)).rejects.toThrow("The stream emitted a chunk that isn't a Uint8Array")
  })
})

describe('awaitFirstChunk', () => {
  it('rejects if the stream errors before the first chunk', async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.error(new Error('Some error'))
      },
    })
    await expect(awaitFirstChunk(stream, () => {})).rejects.toThrow('Some error')
  })
  it('errors the stream if it errors after the first chunk', async () => {
    const errors: unknown[] = []
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c
        controller.enqueue(new Uint8Array([1]))
      },
    })
    const reader = (await awaitFirstChunk(stream, (err) => errors.push(err))).getReader()
    expect((await reader.read()).value).toEqual(new Uint8Array([1]))
    controller.error(new Error('Some error'))
    await expect(reader.read()).rejects.toThrow('Some error')
    expect(errors).toEqual([new Error('Some error')])
  })
  it('reads on demand', async () => {
    let pulled = 0
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          controller.enqueue(new Uint8Array([pulled++]))
        },
      },
      { highWaterMark: 0 },
    )
    const reader = (await awaitFirstChunk(stream, () => {})).getReader()
    await new Promise((r) => setTimeout(r, 10))
    expect(pulled).toBeLessThan(3)
    expect((await reader.read()).value).toEqual(new Uint8Array([0]))
    expect((await reader.read()).value).toEqual(new Uint8Array([1]))
  })
  it('cancels the original stream', async () => {
    let reason: unknown
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]))
      },
      cancel(r) {
        reason = r
      },
    })
    await (await awaitFirstChunk(stream, () => {})).cancel('Some reason')
    expect(reason).toBe('Some reason')
  })
})

const opts = { onErrorWhileStreaming() {} }
const sleep = (ms?: number) => new Promise((r) => setTimeout(r, ms))

describe('processStream', () => {
  it('cancels the original Web stream', async () => {
    let reason: unknown
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]))
      },
      cancel(r) {
        reason = r
      },
    })
    const streamWrapper = (await processStream(stream, { ...opts, injector: createHtmlInjector() })) as ReadableStream
    await streamWrapper.cancel('Some reason')
    expect(reason).toBe('Some reason')
  })

  it("cancels react-streaming's Web stream", async () => {
    let cancelled = false
    const readable = new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array([1]))
      },
      cancel() {
        cancelled = true
      },
    })
    const streamReactStreaming = { readable, pipe: null, injectToStream() {}, hasStreamEnded: () => false }
    const streamWrapper = (await processStream(streamReactStreaming as never, {
      ...opts,
      injector: createHtmlInjector(),
    })) as ReadableStream
    await streamWrapper.cancel()
    expect(cancelled).toBe(true)
  })

  it("doesn't let the error of a Node.js pipe's source reach the process", async () => {
    const uncaught = vi.fn()
    process.on('uncaughtExceptionMonitor', uncaught)
    const err = new Error('The source failed')
    const pipe: StreamPipeNode = (writable) => {
      writable.write('a')
      setTimeout(() => writable.destroy(err), 5)
    }
    stampPipe(pipe, 'node-stream')
    let reported: unknown
    const streamWrapper = await processStream(pipe, {
      ...opts,
      injector: createHtmlInjector(),
      onErrorWhileStreaming: (e) => (reported = e),
    })
    ;(streamWrapper as StreamPipeNode)(new Writable({ write: (_chunk, _encoding, callback) => callback() }))
    await sleep(20)
    process.off('uncaughtExceptionMonitor', uncaught)
    expect(reported).toBe(err)
    expect(uncaught).not.toHaveBeenCalled()
  })
})

describe('processStream() injections', () => {
  const encode = (s: string) => new TextEncoder().encode(s)
  const createInjector = (timing: HtmlInjectorTiming = 'deferred') => {
    const injector = createHtmlInjector()
    injector._setTiming(timing)
    return injector
  }

  it('`duringStream` ones are written right after the first chunk: the chunks after it may end in the middle of a tag', async () => {
    const injector = createInjector()
    let resolved = 0
    injector.inject(() => (resolved++, '<i>'), { duringStream: true })
    const pipe: StreamPipeNode = (writable) => {
      writable.write('<p>ok</p>')
      writable.write('<span title="')
      setTimeout(() => {
        writable.write('hi">')
        writable.end()
      }, 10)
    }
    stampPipe(pipe, 'node-stream')
    expect(await streamToString(await processStream(pipe, { ...opts, injector }))).toBe('<p>ok</p><i><span title="hi">')
    expect(resolved).toBe(1)
  })

  it('are written before the end, and rejected once the HTML has been sent', async () => {
    const injector = createInjector()
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    readable.push(null)
    injector.inject('<i>')
    const getHtmlEnd = async (): Promise<[string, string]> => ['', '</html>']
    expect(await streamToString(await processStream(readable, { ...opts, injector, getHtmlEnd }))).toBe('<a><i></html>')
    expect(() => injector.inject('<late>')).toThrow()
  })

  it("wait for the end if the stream doesn't accept injections, except `duringStream` ones", async () => {
    const injector = createInjector('deferred')
    injector.inject('<i>')
    injector.inject('<d>', { duringStream: true })
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    setTimeout(() => {
      readable.push('<b>')
      readable.push(null)
    }, 10)
    // The template's end: the injected HTML goes before `</body>`
    const getHtmlEnd = async (): Promise<[string, string]> => ['<x>', '</body>']
    expect(await streamToString(await processStream(readable, { ...opts, injector, getHtmlEnd }))).toBe(
      '<a><d><b><x><i></body>',
    )
  })

  it("aren't given to react-streaming once React's stream has ended", async () => {
    const injector = createHtmlInjector()
    // Injected while the onRenderHtml() hook ran
    injector.inject('<i>')
    const write = () => {
      throw new Error('The stream has already ended')
    }
    injector._setTiming({ write, hasEnded: () => true })
    const written: string[] = []
    injector._attach({ write: (html) => written.push(html), flush() {} })
    await injector._end()
    expect(written).toEqual(['<i>'])
  })

  it('report an error thrown while writing to the stream (e.g. while serializing the pageContext)', async () => {
    const injector = createInjector()
    const err = new Error('Some passToClient getter throws')
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    setTimeout(() => {
      readable.push('<b>')
      readable.push(null)
    }, 10)
    let errorReported: unknown
    const onErrorWhileStreaming = (e: unknown) => (errorReported = e)
    const streamWrapper = await processStream(readable, { onErrorWhileStreaming, injector })
    injector.inject(
      () => {
        throw err
      },
      { duringStream: true },
    )
    await streamToString(streamWrapper)
    expect(errorReported).toBe(err)
  })

  it("report an error thrown while ending the HTML (e.g. the pageContext JSON can't be serialized)", async () => {
    const injector = createInjector()
    const err = new Error('Some passToClient value cannot be serialized')
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    readable.push(null)
    const getHtmlEnd = async (): Promise<[string, string]> => {
      throw err
    }
    let errorReported: unknown
    const onErrorWhileStreaming = (e: unknown) => (errorReported = e)
    const streamWrapper = await processStream(readable, { onErrorWhileStreaming, injector, getHtmlEnd })
    expect(await streamToString(streamWrapper)).toBe('<a>')
    expect(errorReported).toBe(err)
  })

  it('keep the HTML open until the holds settle, in the order of the injections', async () => {
    const injector = createHtmlInjector()
    const written: string[] = []
    injector._attach({ write: (html) => written.push(html), flush() {} })
    let settle = () => {}
    injector.keepOpen({ done: new Promise<void>((r) => (settle = r)), cancel() {} })
    injector.inject('<i1>')
    const end = injector._end()
    injector.inject('<i2>')
    settle()
    await end
    expect(written).toEqual(['<i1>', '<i2>'])
    expect(() => injector.inject('<late>')).toThrow()
  })

  it('flush the end of the HTML before waiting for the holds', async () => {
    const injector = createHtmlInjector()
    let flushed = false
    injector._attach({ write() {}, flush: () => (flushed = true) })
    injector.keepOpen({ done: new Promise(() => {}), cancel() {} })
    injector._end('<script src="entry.js"></script>')
    expect(flushed).toBe(true)
  })

  it('are dropped once the response is cancelled', async () => {
    const injector = createInjector()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encode('<a>'))
      },
    })
    const streamWrapper = (await processStream(stream, { ...opts, injector })) as ReadableStream
    await streamWrapper.cancel()
    expect(() => injector.inject('<i>')).not.toThrow()
  })
})

describe('the response', () => {
  const response = () => new Writable({ write: (_chunk, _encoding, callback) => callback() })
  const withOnCancel = (onCancels: string[], source: string) => {
    const injector = createHtmlInjector()
    injector.keepOpen({ done: new Promise(() => {}), cancel: () => onCancels.push(source) })
    return { ...opts, injector }
  }

  it('stops the source if the response is already closed', async () => {
    const [closedResponse1, closedResponse2] = [response().destroy(), response().destroy()]
    await sleep() // Let them emit 'close'
    let cancelled = false
    const onCancels: string[] = []
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1]))
      },
      cancel() {
        cancelled = true
      },
    })
    pipeToStreamWritableNode(await processStream(stream, withOnCancel(onCancels, 'readable web')), closedResponse1)
    let closed = false
    const pipe: StreamPipeNode = (writable) => {
      writable.write('a')
      writable.on('close', () => (closed = true))
    }
    stampPipe(pipe, 'node-stream')
    ;((await processStream(pipe, withOnCancel(onCancels, 'pipe node'))) as StreamPipeNode)(closedResponse2)
    await sleep(10)
    expect({ cancelled, closed }).toEqual({ cancelled: true, closed: true })
    expect(onCancels.sort()).toEqual(['pipe node', 'readable web'])
  })

  it("doesn't write the end of the HTML once the response is closed", async () => {
    const injector = createHtmlInjector()
    let endInjected = false
    const getHtmlEnd = async (): Promise<[string, string]> => {
      endInjected = true
      return ['', '</html>']
    }
    const pipe: StreamPipeNode = (writable) => writable.write('a')
    stampPipe(pipe, 'node-stream')
    const res = response()
    ;((await processStream(pipe, { ...opts, injector, getHtmlEnd })) as StreamPipeNode)(res)
    res.destroy()
    await sleep(10)
    expect(endInjected).toBe(false)
    expect(() => injector.inject('<i>')).not.toThrow()
  })

  it('stops every kind of source when the response closes early', async () => {
    const stopped: string[] = []
    const onCancels: string[] = []
    const readableWeb = new ReadableStream({
      async pull(controller) {
        await sleep()
        controller.enqueue(new Uint8Array([1]))
      },
      cancel: () => void stopped.push('readable web'),
    })
    const readable = new Readable({ read() {} })
    readable.push('a')
    readable.on('close', () => stopped.push('readable'))
    const pipeNode: StreamPipeNode = (writable) => {
      writable.write('a')
      writable.on('close', () => stopped.push('pipe node'))
    }
    stampPipe(pipeNode, 'node-stream')
    const pipeWeb: StreamPipeWeb = (writable) => {
      const writer = writable.getWriter()
      writer.write(new Uint8Array([1]))
      writer.closed.catch(() => stopped.push('pipe web'))
    }
    stampPipe(pipeWeb, 'web-stream')
    const responses = [response(), response(), response()] as const
    pipeToStreamWritableNode(await processStream(readableWeb, withOnCancel(onCancels, 'readable web')), responses[0])
    pipeToStreamWritableNode(await processStream(readable, withOnCancel(onCancels, 'readable')), responses[1])
    ;((await processStream(pipeNode, withOnCancel(onCancels, 'pipe node'))) as StreamPipeNode)(responses[2])
    const { readable: responseWeb, writable } = new TransformStream()
    ;((await processStream(pipeWeb, withOnCancel(onCancels, 'pipe web'))) as StreamPipeWeb)(writable)
    await sleep(10)
    responses.forEach((res) => res.destroy())
    await responseWeb.cancel()
    await sleep(10)
    expect(stopped.sort()).toEqual(['pipe node', 'pipe web', 'readable', 'readable web'])
    expect(onCancels.sort()).toEqual(['pipe node', 'pipe web', 'readable', 'readable web'])
  })

  it('is destroyed if the stream closes before its end', async () => {
    const readable = new Readable({ read() {} })
    readable.push('a')
    const res = response()
    pipeToStreamWritableNode(readable, res)
    await sleep(10)
    readable.destroy()
    await sleep(10)
    expect(res.destroyed).toBe(true)
  })

  it('is destroyed if the stream errors', async () => {
    let pulls = 0
    const stream = new ReadableStream({
      pull(controller) {
        if (pulls++ === 0) controller.enqueue(new Uint8Array([1]))
        else controller.error(new Error('Some error'))
      },
    })
    const res = response()
    let err: unknown
    res.on('error', (e) => (err = e))
    // Unlike processStream() which closes on error, awaitFirstChunk() (pageContext.content) errors
    pipeToStreamWritableNode(await awaitFirstChunk(stream, () => {}), res)
    await sleep(10)
    expect((err as Error).message).toBe('Some error')
  })
})
