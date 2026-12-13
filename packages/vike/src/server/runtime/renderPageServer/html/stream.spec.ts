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

  it('are written after the first burst of chunks, never inside it', async () => {
    const injector = createInjector('taskBoundary')
    let resolved = 0
    injector.inject(() => (resolved++, '<i>'))
    const pipe: StreamPipeNode = (writable) => {
      writable.write('<a>')
      writable.write('<b>')
      setTimeout(() => {
        writable.write('<c>')
        writable.end()
      }, 10)
    }
    stampPipe(pipe, 'node-stream')
    expect(await streamToString(await processStream(pipe, { ...opts, injector }))).toBe('<a><b><i><c>')
    expect(resolved).toBe(1)
  })

  it('wait for a burst delivered across microtasks', async () => {
    const injector = createInjector('taskBoundary')
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encode('<a>'))
        setTimeout(() => {
          controller.enqueue(encode('<b1>'))
          queueMicrotask(() => injector.inject('<i>'))
          controller.enqueue(encode('<b2>'))
          setTimeout(() => controller.close(), 10)
        }, 10)
      },
    })
    expect(await streamToString(await processStream(stream, { ...opts, injector }))).toBe('<a><b1><b2><i>')
  })

  it('wait for chunks of a Node.js Readable pushed in the same task', async () => {
    const injector = createInjector('taskBoundary')
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    setTimeout(() => {
      readable.push('<b1>')
      injector.inject('<i>')
      readable.push('<b2>')
      setTimeout(() => readable.push(null), 10)
    }, 10)
    expect(await streamToString(await processStream(readable, { ...opts, injector }))).toBe('<a><b1><b2><i>')
  })

  it('are written before the end, and rejected once the HTML has been sent', async () => {
    const injector = createInjector()
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    readable.push(null)
    injector.inject('<i>')
    const getHtmlEnd = async (): Promise<[string, string]> => ['', '</html>']
    expect(await streamToString(await processStream(readable, { ...opts, injector, getHtmlEnd }))).toBe('<a><i></html>')
    expect(() => injector.inject('<late>')).toThrow('the HTML has already been sent')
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

  it.each([
    // Only the HTML_STREAM tags belong in the stream
    ['deferred', { duringStream: true }, '<a><s><tail><e></body>'],
    // All that's injected while streaming belongs in the stream
    ['taskBoundary', {}, '<a><s><e><tail></body>'],
  ] as const)('stay in the stream if it ends before the next task boundary (%s)', async (timing, options, expected) => {
    const injector = createInjector(timing)
    injector.inject('<s>', options)
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    readable.push(null)
    const getHtmlEnd = async (): Promise<[string, string]> => ['<tail>', '</body>']
    injector.inject('<e>')
    expect(await streamToString(await processStream(readable, { ...opts, injector, getHtmlEnd }))).toBe(expected)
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

  // A source that writes `<a>` and never ends
  const sources = {
    'readable node': (onStop: () => void) => {
      const readable = new Readable({ read() {}, destroy: (_err, cb) => (onStop(), cb(null)) })
      readable.push('<a>')
      return readable
    },
    'readable web': (onStop: () => void) =>
      new ReadableStream({ start: (controller) => controller.enqueue(encode('<a>')), cancel: onStop }),
    'pipe node': (onStop: () => void) => {
      const pipe: StreamPipeNode = (writable) => {
        writable.write('<a>')
        writable.on('close', onStop)
      }
      stampPipe(pipe, 'node-stream')
      return pipe
    },
    'pipe web': (onStop: () => void) => {
      const pipe: StreamPipeWeb = (writable) => {
        const writer = writable.getWriter()
        writer.write(encode('<a>'))
        writer.closed.catch(onStop)
      }
      stampPipe(pipe, 'web-stream')
      return pipe
    },
  }
  it.each(Object.keys(sources) as (keyof typeof sources)[])(
    'fail and stop the source if writing after the first chunk throws (e.g. while serializing the pageContext): %s',
    async (source) => {
      const injector = createInjector()
      const err = new Error('Some passToClient getter throws')
      let stopped = false
      injector.inject(
        () => {
          throw err
        },
        { duringStream: true },
      )
      // Before the response has started: Vike can render the error page
      await expect(
        processStream(
          sources[source](() => (stopped = true)),
          { ...opts, injector },
        ),
      ).rejects.toBe(err)
      await sleep(10)
      expect(stopped).toBe(true)
    },
  )

  it("ignore an error thrown by the source's cleanup: the error that stopped it is reported", async () => {
    const injector = createInjector()
    const err = new Error('Some passToClient getter throws')
    let errorReported: unknown
    let stopped = false
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const source = new ReadableStream({
      start: (controller) => controller.enqueue(encode('<a>')),
      cancel: async () => {
        stopped = true
        throw new Error('Cleanup failed')
      },
    })
    injector.inject(
      () => {
        throw err
      },
      { duringStream: true },
    )
    await processStream(source, { ...opts, injector }).catch((e) => (errorReported = e))
    await sleep(10)
    process.off('unhandledRejection', unhandled)
    expect(stopped).toBe(true)
    expect(errorReported).toBe(err)
    expect(unhandled).not.toHaveBeenCalled()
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
    expect(() => injector.inject('<late>')).toThrow('the HTML has already been sent')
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

  it.each(['pipe node', 'pipe web'] as const)(
    'gets the HTML written before the source failed, if it is given afterwards (%s)',
    async (kind) => {
      const err = new Error('The source failed')
      let fail = () => {}
      let source: StreamPipeNode | StreamPipeWeb
      if (kind === 'pipe node') {
        source = (writable: Writable) => {
          writable.write('<main>')
          fail = () => void writable.destroy(err)
        }
      } else {
        source = (writable: WritableStream) => {
          const writer = writable.getWriter()
          writer.write(new TextEncoder().encode('<main>')).catch(() => {})
          fail = () => void writer.abort(err).catch(() => {})
        }
      }
      stampPipe(source, kind === 'pipe node' ? 'node-stream' : 'web-stream')
      const reports: unknown[] = []
      const streamWrapper = await processStream(source, {
        ...opts,
        injector: createHtmlInjector(),
        onErrorWhileStreaming: (e) => reports.push(e),
      })
      await sleep()
      fail()
      await sleep(10)
      let html: string
      if (kind === 'pipe node') {
        html = ''
        const res = new Writable({ write: (chunk, _encoding, callback) => ((html += chunk), callback()) })
        ;(streamWrapper as StreamPipeNode)(res)
        await new Promise((resolve) => res.on('finish', resolve))
      } else {
        const { readable, writable } = new TransformStream()
        ;(streamWrapper as StreamPipeWeb)(writable)
        html = await streamToString(readable)
      }
      expect(html).toBe('<main>')
      expect(reports).toEqual([err])
    },
  )

  it("ends and stops a Web stream if the response's flush() throws", async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    let cancelled = false
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1]))
      },
      cancel() {
        cancelled = true
      },
    })
    const res = Object.assign(response(), {
      flush() {
        throw new Error('Some flush error')
      },
    })
    pipeToStreamWritableNode(stream, res)
    await sleep(10)
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    expect({ cancelled, destroyed: res.destroyed }).toEqual({ cancelled: true, destroyed: true })
  })
})

// Whatever the stream type, timing and moment of the failure: the error is reported once, a source still running is
// stopped, the pending streamed values are cancelled and the response ends
describe('processStream() failures', () => {
  const encode = (s: string) => new TextEncoder().encode(s)
  const sourceKinds = ['readable node', 'readable web', 'pipe node', 'pipe web'] as const
  const timings = ['deferred', 'taskBoundary'] as const
  const failures = ['first chunk', 'during the stream', 'end of the HTML', 'after the end', 'source'] as const
  // The response's `write()` and `flush()` (e.g. compression middleware): only a Node.js Writable throws them, or
  // errors after a write
  const responseFailures = [
    'flush during the stream',
    'flush after the end',
    'response write',
    'response error',
  ] as const
  // The source fails to clean up once it's stopped because of the first chunk's failure
  const cleanupFailures = ['source cleanup'] as const
  type Failure = (typeof failures)[number] | (typeof responseFailures)[number] | (typeof cleanupFailures)[number]
  function failsWhileStreaming(timing: (typeof timings)[number], failure: Failure) {
    if (failure === 'during the stream') return timing !== 'deferred'
    return [
      'first chunk',
      'source',
      'flush during the stream',
      'response write',
      'response error',
      'source cleanup',
    ].includes(failure)
  }

  // Writes `<a>` right away; the test writes, ends or fails it afterwards
  function createSource(kind: (typeof sourceKinds)[number], onStop: () => void, cleanupErr?: Error) {
    let write = (_html: string) => {}
    let end = () => {}
    let fail = (_err: Error) => {}
    let source: unknown
    if (kind === 'readable node') {
      const readable = new Readable({ read() {}, destroy: (err, cb) => (onStop(), cb(cleanupErr ?? err)) })
      readable.push('<a>')
      write = (html) => void readable.push(html)
      end = () => void readable.push(null)
      fail = (err) => void readable.destroy(err)
      source = readable
    } else if (kind === 'readable web') {
      let controller!: ReadableStreamDefaultController
      source = new ReadableStream({
        start(c) {
          controller = c
          c.enqueue(encode('<a>'))
        },
        cancel: onStop,
      })
      const ignoreIfCancelled = (fn: () => void) => {
        try {
          fn()
        } catch {}
      }
      write = (html) => ignoreIfCancelled(() => controller.enqueue(encode(html)))
      end = () => ignoreIfCancelled(() => controller.close())
      fail = (err) => ignoreIfCancelled(() => controller.error(err))
    } else if (kind === 'pipe node') {
      const pipe: StreamPipeNode = (writable) => {
        writable.on('close', onStop)
        writable.write('<a>')
        write = (html) => void (writable.destroyed || writable.write(html))
        end = () => void (writable.destroyed || writable.end())
        fail = (err) => void writable.destroy(err)
      }
      stampPipe(pipe, 'node-stream')
      source = pipe
    } else {
      const pipe: StreamPipeWeb = (writable) => {
        const writer = writable.getWriter()
        writer.closed.catch(onStop)
        writer.write(encode('<a>')).catch(() => {})
        write = (html) => void writer.write(encode(html)).catch(() => {})
        end = () => void writer.close().catch(() => {})
        fail = (err) => void writer.abort(err).catch(() => {})
      }
      stampPipe(pipe, 'web-stream')
      source = pipe
    }
    return {
      source: source as Parameters<typeof processStream>[0],
      write: (h: string) => write(h),
      end: () => end(),
      fail: (e: Error) => fail(e),
    }
  }

  const cases = [
    ...sourceKinds.flatMap((kind) =>
      timings.flatMap((timing) => failures.map((failure) => [kind, timing, failure] as const)),
    ),
    ...timings.flatMap((timing) => responseFailures.map((failure) => ['pipe node', timing, failure] as const)),
    ...timings.flatMap((timing) => cleanupFailures.map((failure) => ['readable node', timing, failure] as const)),
  ]
  it.each(cases)('%s, %s, failure: %s', async (kind, timing, failure: Failure) => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    process.on('uncaughtExceptionMonitor', unhandled)
    const err = new Error(`Failure: ${failure}`)
    const throwing = () => {
      throw err
    }
    const injector = createHtmlInjector()
    injector._setTiming(timing)

    let sourceEnded = false
    let stopped = false
    const reports: { err: unknown; sourceEnded: boolean }[] = []
    const report = (e: unknown) => reports.push({ err: e, sourceEnded })
    let valueCancelled = false
    let settleValue = () => {}
    const valueDone = new Promise<void>((r) => (settleValue = r))
    injector.keepOpen({ done: valueDone, cancel: () => ((valueCancelled = true), settleValue()) })

    const cleanupErr = failure === 'source cleanup' ? new Error('Cleanup failure') : undefined
    const { source, write, end, fail } = createSource(kind, () => (stopped = true), cleanupErr)
    if (failure === 'first chunk' || failure === 'source cleanup') injector.inject(throwing, { duringStream: true })
    // Written, then flushed, while the stream runs
    if (failure === 'flush during the stream') injector.inject('<i>', { duringStream: true })
    const getHtmlEnd = async (): Promise<[string, string]> => {
      if (failure === 'end of the HTML') throw err
      return ['', '</body>']
    }
    // In sequence: timers can fire late, but not out of order
    void (async () => {
      await sleep(5)
      if (failure === 'during the stream' && !injector.isCancelled()) injector.inject(throwing)
      await sleep(5)
      if (failure === 'source') fail(err)
      else write('<b>')
      await sleep(10)
      sourceEnded = true
      end()
      await sleep(10)
      // E.g. a streamed value resolves once the stream has ended
      if (failure === 'after the end' && !injector.isCancelled()) injector.inject(throwing)
      if (failure === 'flush after the end' && !injector.isCancelled()) injector.inject('<value>')
      await sleep(30)
      settleValue()
    })()

    let responseEnded = true
    let output = ''
    let responseEnds = 0
    try {
      const streamWrapper = await processStream(source, { onErrorWhileStreaming: report, injector, getHtmlEnd })
      let consumed: Promise<unknown>
      if (kind === 'pipe node') {
        const response = Object.assign(
          new Writable({
            write(chunk, _encoding, callback) {
              if (failure === 'response error' && String(chunk) === '<b>') setTimeout(() => callback(err))
              else callback()
            },
          }),
          {
            flush() {
              if (failure === 'flush during the stream' || (failure === 'flush after the end' && sourceEnded)) throw err
            },
          },
        )
        const write = response.write.bind(response) as (...args: unknown[]) => boolean
        const end = response.end.bind(response) as (...args: unknown[]) => Writable
        response.write = ((chunk: unknown, ...args: unknown[]) => {
          if (failure === 'response write' && String(chunk) === '<b>') throw err
          output += String(chunk)
          return write(chunk, ...args)
        }) as typeof response.write
        response.end = ((...args: unknown[]) => {
          responseEnds++
          return end(...args)
        }) as typeof response.end
        consumed = new Promise((resolve) => response.on('finish', resolve).on('close', resolve))
        ;(streamWrapper as StreamPipeNode)(response)
      } else {
        consumed = streamToString(streamWrapper).then((html) => (output = html))
      }
      responseEnded = await Promise.race([
        consumed.then(
          () => true,
          () => true,
        ),
        sleep(300).then(() => false),
      ])
    } catch (e) {
      // Before the response has started: Vike can render the error page
      report(e)
    }
    await sleep(80)
    process.off('unhandledRejection', unhandled)
    process.off('uncaughtExceptionMonitor', unhandled)

    expect(reports.map((r) => r.err)).toEqual([err])
    if (failsWhileStreaming(timing, failure)) {
      expect(reports[0]!.sourceEnded).toBe(false)
      // A source that failed has stopped by itself
      if (failure !== 'source') expect(stopped).toBe(true)
    }
    // Nothing is lost or written twice
    if (output) expect(output.startsWith('<a>')).toBe(true)
    for (const html of ['<a>', '<b>', '<i>', '<value>', '</body>']) expect(output.split(html).length).toBeLessThan(3)
    expect(responseEnds).toBeLessThan(2)
    expect(valueCancelled).toBe(true)
    expect(responseEnded).toBe(true)
    expect(unhandled).not.toHaveBeenCalled()
  })
})
