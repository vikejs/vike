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

const opts = { onErrorWhileStreaming() {}, onCancel() {} }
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
    const streamWrapper = (await processStream(stream, opts)) as ReadableStream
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
    const streamWrapper = (await processStream(streamReactStreaming as never, opts)) as ReadableStream
    await streamWrapper.cancel()
    expect(cancelled).toBe(true)
  })

  it("report an error thrown while ending the HTML (e.g. the pageContext JSON can't be serialized)", async () => {
    const err = new Error('Some passToClient value cannot be serialized')
    const readable = new Readable({ read() {} })
    readable.push('<a>')
    readable.push(null)
    const injectStringAtEnd = async () => {
      throw err
    }
    let errorReported: unknown
    const onErrorWhileStreaming = (e: unknown) => (errorReported = e)
    const streamWrapper = await processStream(readable, { ...opts, onErrorWhileStreaming, injectStringAtEnd })
    expect(await streamToString(streamWrapper)).toBe('<a>')
    expect(errorReported).toBe(err)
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
      onErrorWhileStreaming: (e) => (reported = e),
    })
    ;(streamWrapper as StreamPipeNode)(new Writable({ write: (_chunk, _encoding, callback) => callback() }))
    await sleep(20)
    process.off('uncaughtExceptionMonitor', uncaught)
    expect(reported).toBe(err)
    expect(uncaught).not.toHaveBeenCalled()
  })
})

describe('the response', () => {
  const response = () => new Writable({ write: (_chunk, _encoding, callback) => callback() })
  const withOnCancel = (onCancels: string[], source: string) => ({ ...opts, onCancel: () => onCancels.push(source) })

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
    let endInjected = false
    const injectStringAtEnd = async () => {
      endInjected = true
      return '</html>'
    }
    const pipe: StreamPipeNode = (writable) => writable.write('a')
    stampPipe(pipe, 'node-stream')
    const res = response()
    ;((await processStream(pipe, { ...opts, injectStringAtEnd })) as StreamPipeNode)(res)
    res.destroy()
    await sleep(10)
    expect(endInjected).toBe(false)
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
