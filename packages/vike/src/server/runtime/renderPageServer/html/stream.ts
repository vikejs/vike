export { processStream }
export { streamToString }
export { stampPipe }
export { pipeStream }
export { pipeWebStream }
export { pipeNodeStream }
export { getStreamReadableNode }
export { getStreamReadableWeb }
export { pipeToStreamWritableNode }
export { pipeToStreamWritableWeb }
export { isStream }
export { isStreamPipeWeb }
export { isStreamPipeNode }
export { isStreamReadableWeb }
export { isStreamReadableNode }
export { getStreamName }
export { inferStreamName }
export { streamReadableWebToString }
export { streamReadableWebToBytes }
export { awaitFirstChunk }
export { streamPipeNodeToString }
export { isStreamWritableWeb }
export { isStreamWritableNode }
export type { StreamProviderAny }
export type { StreamProviderNormalized }
export type { StreamTypePatch }
export type { StreamReadableWeb }
export type { StreamReadableNode }
export type { StreamWritableWeb }
export type { StreamWritableNode }
export type { StreamPipeWeb }
export type { StreamPipeNode }

import { isCallable } from '../../../../utils/isCallable.js'
import { capitalizeFirstLetter } from '../../../../utils/capitalizeFirstLetter.js'
import { createDebug } from '../../../../utils/debug.js'
import { assert, assertUsage, assertWarning, isVikeBug } from '../../../../utils/assert.js'
import { checkType } from '../../../../utils/checkType.js'
import { hasProp } from '../../../../utils/hasProp.js'
import { isObject } from '../../../../utils/isObject.js'
import { objectAssign } from '../../../../utils/objectAssign.js'
import { HtmlRender } from './renderHtml.js'
import {
  getStreamOfReactStreamingPackage,
  isStreamFromReactStreamingPackage,
  StreamFromReactStreamingPackagePublic,
  streamFromReactStreamingPackageToString,
} from './stream/react-streaming.js'
import type { HtmlInjector } from './htmlInjector.js'
import { import_ } from '@brillout/import'
import type {
  Readable as Readable_,
  Writable as Writable_,
  PassThrough as PassThrough_,
  pipeline as pipeline_,
} from 'node:stream'
import pc from '@brillout/picocolors'
import '../../../assertEnvServer.js'

const debug = createDebug('vike:stream')

type StreamReadableWeb = ReadableStream
type StreamReadableNode = Readable_
type StreamWritableWeb = WritableStream
type StreamWritableNode = Writable_
type StreamPipeWeb = (writable: StreamWritableWeb) => void
type StreamPipeNode = (writable: StreamWritableNode) => void

type StreamProviderNormalized =
  | StreamReadableWeb
  | StreamReadableNode
  // stampPipe()
  | StreamPipeWeb
  // stampPipe()
  | StreamPipeNode
type StreamProviderAny =
  | StreamProviderNormalized
  | StreamFromReactStreamingPackagePublic
  // pipeWebStream()
  | StreamPipeWebWrapped
  // pipeNodeStream()
  | StreamPipeNodeWrapped

/* Not needed but just to clarify StreamProvider vs StreamConsumer
type StreamConsumer = StreamWritableWeb | StreamWritableNode
//*/

// ReactDOMServer.renderToNodeStream() returns a NodeJS.ReadableStream which differs from Stream.Readable
type StreamTypePatch = NodeJS.ReadableStream

function isStreamReadableWeb(thing: unknown): thing is StreamReadableWeb {
  return typeof ReadableStream !== 'undefined' && thing instanceof ReadableStream
}
function isStreamWritableWeb(thing: unknown): thing is StreamWritableWeb {
  return typeof WritableStream !== 'undefined' && thing instanceof WritableStream
}
function isStreamReadableNode(thing: unknown): thing is StreamReadableNode {
  if (isStreamReadableWeb(thing)) {
    return false
  }
  // https://stackoverflow.com/questions/17009975/how-to-test-if-an-object-is-a-stream-in-nodejs/37022523#37022523
  return hasProp(thing, 'read', 'function')
}
function isStreamWritableNode(thing: unknown): thing is StreamWritableNode {
  if (isStreamWritableWeb(thing)) {
    return false
  }
  // https://stackoverflow.com/questions/17009975/how-to-test-if-an-object-is-a-stream-in-nodejs/37022523#37022523
  return hasProp(thing, 'write', 'function')
}

async function streamReadableNodeToString(readableNode: StreamReadableNode): Promise<string> {
  // Copied from: https://stackoverflow.com/questions/10623798/how-do-i-read-the-contents-of-a-node-js-stream-into-a-string-variable/49428486#49428486
  const chunks: Buffer[] = []
  return new Promise((resolve, reject) => {
    readableNode.on('data', (chunk) => chunks.push(Buffer.from(chunk)))
    readableNode.on('error', (err) => reject(err))
    readableNode.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  })
}

async function streamReadableWebToString(readableWeb: ReadableStream): Promise<string> {
  const reader = readableWeb.getReader()
  const { decode, getClosingChunk } = decodeChunks()
  let str: string = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    str += decode(value)
  }
  str += getClosingChunk()
  return str
}
async function streamReadableWebToBytes(readableWeb: ReadableStream): Promise<Uint8Array> {
  const reader = readableWeb.getReader()
  const chunks: Uint8Array[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    assertUsage(value instanceof Uint8Array, `The stream emitted a chunk that isn't a Uint8Array: ${String(value)}`)
    chunks.push(value)
  }
  const bytes = new Uint8Array(chunks.reduce((len, chunk) => len + chunk.length, 0))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}
// Resolves after the first chunk (rejects if the stream errors before), then reads on demand
async function awaitFirstChunk(
  stream: StreamReadableWeb,
  onErrorWhileStreaming: (err: unknown) => void,
): Promise<StreamReadableWeb> {
  const reader = stream.getReader()
  const firstChunk = await reader.read()
  const streamStarted = new ReadableStream({
    start(controller) {
      if (firstChunk.done) controller.close()
      else controller.enqueue(firstChunk.value)
    },
    async pull(controller) {
      let chunk: ReadableStreamReadResult<unknown>
      try {
        chunk = await reader.read()
      } catch (err) {
        onErrorWhileStreaming(err)
        controller.error(err)
        return
      }
      if (chunk.done) controller.close()
      else controller.enqueue(chunk.value)
    },
    cancel(reason) {
      return reader.cancel(reason)
    },
  })
  return streamStarted
}
async function stringToStreamReadableNode(str: string | Uint8Array): Promise<StreamReadableNode> {
  const { Readable } = await loadStreamNodeModule()
  // Readable.from() iterates a Uint8Array byte by byte
  return Readable.from(typeof str === 'string' ? str : [str])
}
async function streamReadableWebToStreamReadableNode(stream: ReadableStream): Promise<StreamReadableNode> {
  const { Readable } = await loadStreamNodeModule()
  return Readable.fromWeb(stream as any)
}
function stringToStreamReadableWeb(str: string | Uint8Array): StreamReadableWeb {
  // ReadableStream.from() spec discussion: https://github.com/whatwg/streams/issues/1018
  assertReadableStreamConstructor()
  const readableStream = new ReadableStream({
    start(controller) {
      controller.enqueue(encodeForWebStream(str))
      controller.close()
    },
  })
  return readableStream
}
function stringToStreamPipeNode(str: string | Uint8Array): StreamPipeNode {
  return (writable: StreamWritableNode) => {
    writable.write(str)
    writable.end()
  }
}
function stringToStreamPipeWeb(str: string | Uint8Array): StreamPipeWeb {
  return (writable: StreamWritableWeb) => {
    const writer = writable.getWriter()
    writer.write(encodeForWebStream(str))
    writer.close()
  }
}

async function streamPipeNodeToString(streamPipeNode: StreamPipeNode): Promise<string> {
  let str: string = ''
  let resolve: () => void
  let reject: (err: unknown) => void
  const promise = new Promise<string>((resolve_, reject_) => {
    resolve = () => resolve_(str)
    reject = reject_
  })
  const { Writable } = await loadStreamNodeModule()
  const writable = new Writable({
    write(chunk, _encoding, callback) {
      const s = chunk.toString()
      assert(typeof s === 'string')
      str += s
      callback()
    },
    final(callback) {
      resolve()
      callback()
    },
    destroy(err) {
      if (err) {
        reject(err)
      } else {
        resolve()
      }
    },
  })
  streamPipeNode(writable)
  return promise
}
function streamPipeWebToString(streamPipeWeb: StreamPipeWeb): Promise<string> {
  const { decode, getClosingChunk } = decodeChunks()
  let str: string = ''
  let resolve: (s: string) => void
  const promise = new Promise<string>((r) => (resolve = r))
  const writable = new WritableStream({
    write(chunk) {
      str += decode(chunk)
    },
    close() {
      str += getClosingChunk()
      resolve(str)
    },
  })
  streamPipeWeb(writable)
  return promise
}

async function getStreamReadableNode(htmlRender: HtmlRender | Uint8Array): Promise<null | StreamReadableNode> {
  if (typeof htmlRender === 'string' || htmlRender instanceof Uint8Array) {
    return stringToStreamReadableNode(htmlRender)
  }
  if (isStreamReadableNode(htmlRender)) {
    return htmlRender
  }
  if (isStreamReadableWeb(htmlRender)) {
    return streamReadableWebToStreamReadableNode(htmlRender)
  }
  return null
}
function getStreamReadableWeb(htmlRender: HtmlRender | Uint8Array): StreamReadableWeb {
  if (typeof htmlRender === 'string' || htmlRender instanceof Uint8Array) {
    return stringToStreamReadableWeb(htmlRender)
  }
  if (isStreamReadableWeb(htmlRender)) {
    return htmlRender
  }
  if (isStreamPipeWeb(htmlRender)) {
    const streamPipeWeb = getStreamPipeWeb(htmlRender)
    assert(streamPipeWeb)

    const { readable, writable } = new TransformStream()
    streamPipeWeb(writable)
    return readable
  }
  if (isStreamReadableNode(htmlRender) || isStreamPipeNode(htmlRender)) {
    // A Node.js stream implies that Node.js's `stream` module is available
    const { readable, writable } = new TransformStream()
    loadStreamNodeModule().then(({ Readable, PassThrough }) => {
      const passThrough = new PassThrough()
      pipeToStreamWritableNode(htmlRender, passThrough)
      Readable.toWeb(passThrough)
        .pipeTo(writable as any)
        .catch(() => {})
    })
    return readable
  }
  checkType<never>(htmlRender)
  assert(false)
}

function pipeToStreamWritableWeb(htmlRender: HtmlRender | Uint8Array, writable: StreamWritableWeb): boolean {
  if (typeof htmlRender === 'string' || htmlRender instanceof Uint8Array) {
    const streamPipeWeb = stringToStreamPipeWeb(htmlRender)
    streamPipeWeb(writable)
    return true
  }
  if (isStreamReadableWeb(htmlRender)) {
    // pipeTo() propagates a failure of either side to the other side
    htmlRender.pipeTo(writable).catch(() => {})
    return true
  }
  if (isStreamPipeWeb(htmlRender)) {
    const streamPipeWeb = getStreamPipeWeb(htmlRender)
    assert(streamPipeWeb)
    streamPipeWeb(writable)
    return true
  }
  if (isStreamReadableNode(htmlRender) || isStreamPipeNode(htmlRender)) {
    return false
  }
  checkType<never>(htmlRender)
  assert(false)
}
function pipeToStreamWritableNode(htmlRender: HtmlRender | Uint8Array, writable: StreamWritableNode): boolean {
  if (typeof htmlRender === 'string' || htmlRender instanceof Uint8Array) {
    const streamPipeNode = stringToStreamPipeNode(htmlRender)
    streamPipeNode(writable)
    return true
  }
  if (isStreamPipeNode(htmlRender)) {
    const streamPipeNode = getStreamPipeNode(htmlRender)
    assert(streamPipeNode)
    streamPipeNode(writable)
    return true
  }
  if (isStreamReadableNode(htmlRender) || isStreamReadableWeb(htmlRender)) {
    getStreamReadableNode(htmlRender).then(async (readable) => {
      assert(readable)
      const { pipeline } = await loadStreamNodeModule()
      // pipeline() throws if the writable is already destroyed (e.g. the client left before the first chunk)
      if (writable.destroyed) return readable.destroy()
      // Unlike pipe(), pipeline() destroys the readable if the writable closes early, and the writable if the readable errors or closes before its end
      pipeline(readable, writable, () => {})
      // E.g. compression() holds the writes until flush()
      const w: StreamWritableNode & { flush?: () => void } = writable
      readable.on('data', () => {
        // Vike's Node.js Readable reports the error (see processStream()), while a Web stream's reader would reject unhandled
        if (!isStreamReadableWeb(htmlRender)) return w.flush?.()
        try {
          w.flush?.()
        } catch (err) {
          // pipeline() ends the response, which stops the source
          readable.destroy(err as Error)
        }
      })
    })
    return true
  }
  if (isStreamPipeWeb(htmlRender)) {
    return false
  }
  checkType<never>(htmlRender)
  assert(false)
}

async function processStream(
  streamOriginal: StreamProviderAny,
  {
    injectStringAtBegin,
    injector,
    getHtmlEnd,
    onErrorWhileStreaming,
    enableEagerStreaming,
  }: {
    injectStringAtBegin?: () => Promise<string>
    /** Also told when the stream is cancelled (e.g. the user closed the tab) or failed */
    injector: HtmlInjector
    /** The end of the HTML: the injector writes its HTML between the two parts (e.g. before `</body>`) */
    getHtmlEnd?: () => Promise<[string, string]>
    onErrorWhileStreaming: (err: unknown) => void
    enableEagerStreaming?: boolean
  },
): Promise<StreamProviderNormalized> {
  const buffer: unknown[] = []
  let streamOriginalHasStartedEmitting = false
  let streamOriginalEnded = false
  let streamClosed = false
  let onEndWasCalled = false
  let isReadyToWrite = false
  let wrapperCreated = false
  let shouldFlushStream = false
  let resolve: (result: StreamProviderNormalized) => void
  let reject: (err: unknown) => void
  let promiseHasResolved = false
  let hasErrored = false
  // Not the same as `hasErrored`: after a source failure, the HTML it wrote is still written to the response
  let isResponseBroken = false
  const onCancel = () => injector._onCancel()
  const onError = (err: unknown) => {
    // E.g. not the source's cleanup error, once it's stopped because of the first one
    if (hasErrored) return
    hasErrored = true
    // The HTML won't end: its streamed pageContext values won't be sent
    onCancel()
    if (!promiseHasResolved) {
      reject(err)
    } else {
      onErrorWhileStreaming(err)
    }
  }
  // E.g. a `passToClient` getter throws while the `pageContext` JSON is written. Possibly upon the first chunk, which can
  // arrive while the stream wrapper is created.
  let errorBeforeWrapper = null as null | { err: unknown }
  injector._attach({
    write: writeStream,
    flush: flushStream,
    onError: (err) => {
      if (wrapperCreated) streamWrapperOperations.abort(err)
      else errorBeforeWrapper ??= { err }
    },
  })
  const streamWrapperPromise = new Promise<StreamProviderNormalized>((resolve_, reject_) => {
    resolve = (streamWrapper) => {
      promiseHasResolved = true
      resolve_(streamWrapper)
    }
    reject = (err) => {
      promiseHasResolved = true
      reject_(err)
    }
  })
  let resolveReadyToWrite: () => void
  const promiseReadyToWrite = new Promise<void>((r) => (resolveReadyToWrite = r))

  if (injectStringAtBegin) {
    const injectedChunk: string = await injectStringAtBegin()
    writeStream(injectedChunk) // Adds injectedChunk to buffer
    flushStream() // Sets shouldFlushStream to true
  }

  // We call onStreamDataOrEnd() also when the stream ends in order to properly handle the situation when the stream didn't emit any data
  const onStreamDataOrEnd = (cb: () => void) => {
    assert(streamOriginalEnded === false)
    streamOriginalHasStartedEmitting = true
    cb()
    if (wrapperCreated) resolvePromise()
  }

  const { streamWrapper, streamWrapperOperations } = await createStreamWrapper({
    streamOriginal,
    onReadyToWrite() {
      debug('stream begin')
      isReadyToWrite = true
      flushBuffer()
      resolveReadyToWrite()
    },
    onError,
    onData(chunk: unknown) {
      onStreamDataOrEnd(() => {
        writeStream(chunk)
        injector._onChunk()
      })
    },
    async onEnd(isCancel_) {
      // A pipe's source ends after the response was closed, without telling it was cancelled. The response can also be
      // cancelled while the end is written.
      const isCancel = () => isCancel_ || injector.isCancelled()
      try {
        assert(!onEndWasCalled)
        onEndWasCalled = true
        debug('stream end')
        // We call onStreamDataOrEnd() also here in case the stream didn't emit any data
        onStreamDataOrEnd(() => {
          streamOriginalEnded = true
        })
        if (!isCancel()) {
          try {
            injector._onStreamEnd()
            const htmlEnd = getHtmlEnd ? await getHtmlEnd() : null
            await injector._end(htmlEnd?.[0])
            if (htmlEnd && !isCancel()) writeStream(htmlEnd[1])
          } catch (err) {
            if (isVikeBug(err)) throw err
            // E.g. the `pageContext` JSON can't be serialized: the HTML won't end
            onError(err)
          }
        }
        await promiseReadyToWrite // E.g. if the user calls the pipe wrapper after the original writable has ended
        assert(isReady())
        if (!isCancel()) flushBuffer()
        streamClosed = true
        debug('stream ended')
      } catch (err) {
        // Ideally, we should catch and gracefully handle user land errors, as any error thrown here kills the server. (I assume that the fact it kills the server is a Node.js bug?)

        // Show "[vike][Bug] You stumbled upon a bug in Vike's source code" to user while printing original error
        if (!isVikeBug(err)) {
          console.error(err)
          assert(false)
        }

        throw err
      }
    },
    onFlush() {
      flushStream()
    },
    onCancel,
  })
  wrapperCreated = true
  if (errorBeforeWrapper) {
    streamWrapperOperations.abort(errorBeforeWrapper.err)
    return streamWrapperPromise
  }

  flushBuffer() // In case onReadyToWrite() was already called (the flushBuffer() of onReadyToWrite() wasn't called because `wrapperCreated === false`)

  if (!delayStreamStart()) resolvePromise()

  return streamWrapperPromise

  function writeStream(chunk: unknown) {
    buffer.push(chunk)
    flushBuffer()
  }

  function flushBuffer() {
    if (!isReady() || isResponseBroken) return
    assert(!streamClosed)
    // Taken out first: not written again if a write throws
    const chunks = buffer.splice(0)
    try {
      chunks.forEach((chunk) => {
        streamWrapperOperations.writeChunk(chunk)
      })
    } catch (err) {
      if (isVikeBug(err)) throw err
      // The response's `write()`: same as its `flush()` below
      isResponseBroken = true
      streamWrapperOperations.abort(err)
      return
    }
    if (shouldFlushStream) flushStream()
  }

  function resolvePromise() {
    assert(!delayStreamStart()) // The stream promise shouldn't resolve before delayStreamStart()
    assert(wrapperCreated) // Doesn't make sense to resolve streamWrapper if it isn't defined yet
    debug('stream promise resolved')
    resolve(streamWrapper)
  }

  function flushStream() {
    if (!isReady()) {
      shouldFlushStream = true
      return
    }
    if (streamWrapperOperations.flushStream === null || isResponseBroken) return
    shouldFlushStream = false
    try {
      streamWrapperOperations.flushStream()
    } catch (err) {
      // E.g. compression middleware's `flush()`. Not thrown to whoever wrote: the source, a timer, a streamed value's
      // reader (which would then send an error for a value already sent), or the server giving the response.
      isResponseBroken = true
      streamWrapperOperations.abort(err)
      return
    }
    debug('stream flushed')
  }

  function isReady() {
    /*
    console.log('isReadyToWrite', isReadyToWrite)
    console.log('wrapperCreated', wrapperCreated)
    console.log('!delayStreamStart()', !delayStreamStart())
    */
    return (
      isReadyToWrite &&
      // We can't use streamWrapperOperations.writeChunk() if it isn't defined yet
      wrapperCreated &&
      // See comment below
      !delayStreamStart()
    )
  }

  // Delay streaming, so that if the page shell fails then Vike is able to render the error page.
  //  - We can't erase the previously written stream data => we need to delay streaming if we want to be able to restart rendering anew for the error page
  //  - This is what React expects.
  //  - Does this make sense for UI frameworks other than React?
  //  - We don't need this anymore if we implement a client-side recover mechanism.
  //     - I.e. rendering the error page on the client-side if there is an error during the stream.
  //       - We cannot do this with Server Routing
  //     - Emitting the wrong status code doesn't matter with libraries like react-streaming which automatically disable streaming for bots. (Emitting the right status code only matters for bots.)
  function delayStreamStart() {
    return !enableEagerStreaming && !streamOriginalHasStartedEmitting
  }
}

async function createStreamWrapper({
  streamOriginal,
  onError,
  onData,
  onEnd,
  onFlush,
  onReadyToWrite,
  onCancel,
}: {
  streamOriginal: StreamProviderAny
  onError: (err: unknown) => void
  onData: (chunk: unknown) => void
  onEnd: (isCancel?: boolean) => Promise<void>
  onFlush: () => void
  onReadyToWrite: () => void
  onCancel: () => void
}): Promise<{
  streamWrapper: StreamProviderNormalized
  streamWrapperOperations: {
    writeChunk: (chunk: unknown) => void
    flushStream: null | (() => void)
    /** Reports the error, stops the source and ends the response */
    abort: (err: unknown) => void
  }
}> {
  if (isStreamFromReactStreamingPackage(streamOriginal)) {
    debug(`onRenderHtml() hook returned ${pc.cyan('react-streaming')} result`)
    const stream = getStreamOfReactStreamingPackage(streamOriginal)
    ;(streamOriginal as StreamProviderAny) = stream
  }

  if (isStreamPipeNode(streamOriginal)) {
    debug('onRenderHtml() hook returned Node.js Stream Pipe')

    let writableOriginal: null | (StreamWritableNode & { flush?: () => void }) = null
    const pipeProxy: StreamPipeNode = (writable_: StreamWritableNode) => {
      writableOriginal = writable_
      debug('original Node.js Writable received')
      // Let the source know when the response closes early (no-op once it has ended)
      const onClose = () => {
        if (!hasEnded) onCancel()
        writableProxy.destroy()
      }
      if (writableOriginal.destroyed) onClose()
      else writableOriginal.on('close', onClose)
      // E.g. its write() fails asynchronously: same as if it throws (see processStream())
      writableOriginal.on('error', (err) => {
        if (!writableOriginal!.writableFinished) abort(err)
      })
      onReadyToWrite()
      if (hasEnded) {
        // onReadyToWrite() already wrote everything; we can close the stream right away
        endResponse()
      }
    }
    stampPipe(pipeProxy, 'node-stream')
    const writeChunk = (chunk: unknown) => {
      assert(writableOriginal)
      writableOriginal.write(chunk)
      debugWithChunk('data written (Node.js Writable)', chunk)
    }
    // For libraries such as https://www.npmjs.com/package/compression
    //  - React calls writable.flush() when available
    //  - https://github.com/vikejs/vike/issues/466#issuecomment-1269601710
    const flushStream = () => {
      assert(writableOriginal)
      if (typeof writableOriginal.flush === 'function') {
        writableOriginal.flush()
        debug('stream flush() performed (Node.js Writable)')
      }
    }

    let hasEnded = false
    // Not the same as `hasEnded`: the source can end before the response is given, and writing the buffered HTML to the
    // response can end it
    let isResponseEnded = false
    const endResponse = () => {
      if (!writableOriginal || isResponseEnded) return
      isResponseEnded = true
      writableOriginal.end()
    }
    const endStream = () => {
      hasEnded = true
      endResponse()
    }
    let isAborted = false
    const abort = (err: unknown) => {
      onError(err)
      isAborted = true
      // The source's next writes fail
      writableProxy.destroy()
      endStream()
    }

    const { Writable } = await loadStreamNodeModule()
    const writableProxy = new Writable({
      async write(chunk, _encoding, callback) {
        onData(chunk)
        callback()
      },
      async destroy(err, callback) {
        if (err) {
          onError(err)
        } else if (!isAborted) {
          // Not if aborted: the response may never be given
          await onEnd()
        }
        callback(err)
        endStream()
      },
    })

    // Already handled by destroy() above: don't let the error reach the process (otherwise it emits an 'error' event and reaches the process as an uncaught exception)
    writableProxy.on('error', () => {})

    // Forward the flush() call
    objectAssign(writableProxy, {
      flush: () => {
        onFlush()
      },
    })
    assert(typeof writableProxy.flush === 'function')

    const pipeOriginal = getStreamPipeNode(streamOriginal)
    pipeOriginal(writableProxy)

    return { streamWrapper: pipeProxy, streamWrapperOperations: { writeChunk, flushStream, abort } }
  }

  if (isStreamPipeWeb(streamOriginal)) {
    debug('onRenderHtml() hook returned Web Stream Pipe')

    let writerOriginal: null | WritableStreamDefaultWriter<unknown> = null
    const pipeProxy: StreamPipeWeb = (writableOriginal: StreamWritableWeb) => {
      writerOriginal = writableOriginal.getWriter()
      debug('original Web Writable received')
      // Let the source know when the response closes early
      writerOriginal.closed.catch((err) => {
        onCancel()
        readerProxy?.cancel(err)
      })
      ;(async () => {
        // CloudFlare Workers does not implement `ready` property
        //  - https://github.com/vuejs/vue-next/issues/4287
        try {
          await writerOriginal.ready
        } catch (e: any) {}
        onReadyToWrite()
        if (hasEnded) {
          // onReadyToWrite() already wrote everything; we can close the stream right away
          writerOriginal.close()
        }
      })()
    }
    stampPipe(pipeProxy, 'web-stream')
    const writeChunk = (chunk: unknown) => {
      assert(writerOriginal)
      writerOriginal.write(encodeForWebStream(chunk)).catch(() => {})
      debugWithChunk('data written (Web Writable)', chunk)
    }
    // Web Streams have compression built-in
    //  - https://developer.mozilla.org/en-US/docs/Web/API/Compression_Streams_API
    //  - It seems that there is no flush interface? Flushing just works automagically?
    const flushStream = null

    let hasEnded = false
    const endStream = () => {
      if (hasEnded) return
      hasEnded = true
      if (writerOriginal) {
        writerOriginal.close().catch(() => {})
      }
    }
    const abort = (err: unknown) => {
      onError(err)
      // The source's next writes fail, and the response ends once handleReadableWeb() sees the end
      if (readerProxy) readerProxy.cancel(err)
      else endStream()
    }

    let writableProxy: WritableStream<unknown>
    let readerProxy: undefined | ReadableStreamDefaultReader
    if (typeof ReadableStream !== 'function') {
      writableProxy = new WritableStream({
        write(chunk) {
          onData(chunk)
        },
        async close() {
          await onEnd()
          endStream()
        },
        abort(err) {
          onError(err)
          endStream()
        },
      })
    } else {
      const { readable, writable } = new TransformStream()
      writableProxy = writable
      readerProxy = readable.getReader()
      handleReadableWeb(readerProxy, {
        onData,
        onError(err) {
          onError(err)
          endStream()
        },
        async onEnd() {
          await onEnd()
          endStream()
        },
      })
    }

    const pipeOriginal = getStreamPipeWeb(streamOriginal)
    pipeOriginal(writableProxy)

    return { streamWrapper: pipeProxy, streamWrapperOperations: { writeChunk, flushStream, abort } }
  }

  if (isStreamReadableWeb(streamOriginal)) {
    debug('onRenderHtml() hook returned Web Readable')

    const readerOriginal = streamOriginal.getReader()

    let isClosed = false
    let isCancel = false
    const closeStream = async () => {
      if (isClosed) return
      await onEnd(isCancel)
      isClosed = true
      if (!isCancel) controllerProxy.close()
    }
    let controllerProxy: ReadableStreamController<unknown>
    assertReadableStreamConstructor()
    const readableProxy = new ReadableStream<unknown>({
      start(controller) {
        controllerProxy = controller
        onReadyToWrite()
        handleReadableWeb(readerOriginal, {
          onData,
          onError(err) {
            onError(err)
            controllerProxy.close()
          },
          async onEnd() {
            await closeStream()
          },
        })
      },
      async cancel(reason) {
        debug('stream cancelled')
        isCancel = true
        onCancel()
        // Ends handleReadableWeb() which then calls closeStream()
        await readerOriginal.cancel(reason)
      },
    })

    const writeChunk = (chunk: unknown) => {
      if (!isCancel && !isClosed) {
        controllerProxy.enqueue(encodeForWebStream(chunk) as any)
        debugWithChunk('data written (Web Readable)', chunk)
      } else {
        debugWithChunk('data emitted but not written (Web Readable)', chunk)
      }
    }
    // Readables don't have the notion of flushing
    const flushStream = null
    const abort = (err: unknown) => {
      onError(err)
      // The response ends once handleReadableWeb() sees the end. The error is reported: an error thrown by the source's
      // cleanup is ignored.
      readerOriginal.cancel(err).catch(() => {})
    }

    return {
      streamWrapper: readableProxy as typeof streamOriginal,
      streamWrapperOperations: { writeChunk, flushStream, abort },
    }
  }

  if (isStreamReadableNode(streamOriginal)) {
    debug('onRenderHtml() hook returned Node.js Readable')

    const readableOriginal: StreamReadableNode = streamOriginal

    const { Readable } = await loadStreamNodeModule()
    // Vue doesn't always set the read() handler: https://github.com/vikejs/vike/issues/138#issuecomment-934743375
    if (readableOriginal._read === Readable.prototype._read) {
      readableOriginal._read = function () {}
    }

    const writeChunk = (chunk: unknown) => {
      readableProxy.push(chunk)
      debugWithChunk('data written (Node.js Readable)', chunk)
    }
    // Readables don't have the notion of flushing
    const flushStream = null
    const closeProxy = () => {
      readableProxy.push(null)
    }
    const readableProxy: StreamReadableNode = new Readable({ read() {} })
    // Destroy the source when the consumer closes early
    readableProxy.once('close', () => {
      if (!readableProxy.readableEnded) onCancel()
      readableOriginal.destroy()
    })

    onReadyToWrite()

    readableOriginal.on('data', (chunk) => {
      onData(chunk)
    })
    readableOriginal.on('error', (err) => {
      onError(err)
      closeProxy()
    })
    readableOriginal.on('end', async () => {
      await onEnd()
      closeProxy()
    })
    const abort = (err: unknown) => {
      onError(err)
      readableOriginal.destroy()
      closeProxy()
    }

    return {
      streamWrapper: readableProxy as typeof streamOriginal,
      streamWrapperOperations: { writeChunk, flushStream, abort },
    }
  }

  assert(false)
}

async function handleReadableWeb(
  reader: ReadableStreamDefaultReader,
  {
    onData,
    onError,
    onEnd,
  }: { onData: (chunk: unknown) => void; onError: (err: unknown) => void; onEnd: () => Promise<void> },
) {
  while (true) {
    let result: ReadableStreamReadResult<unknown>
    try {
      result = await reader.read()
    } catch (err) {
      onError(err)
      return
    }
    const { value, done } = result
    if (done) {
      break
    }
    onData(value)
  }
  await onEnd()
}

function isStream(something: unknown): something is StreamProviderAny {
  if (
    isStreamReadableWeb(something) ||
    isStreamReadableNode(something) ||
    isStreamPipeNode(something) ||
    isStreamPipeWeb(something) ||
    isStreamFromReactStreamingPackage(something)
  ) {
    checkType<StreamProviderAny>(something)
    return true
  }
  return false
}

const __streamPipeWeb = '__streamPipeWeb'
type StreamPipeWebWrapped = { [__streamPipeWeb]: StreamPipeWeb }
/** @deprecated */
function pipeWebStream(pipe: StreamPipeWeb): StreamPipeWebWrapped {
  assertWarning(false, 'pipeWebStream() is outdated, use stampPipe() instead. See https://vike.dev/streaming', {
    onlyOnce: true,
    showStackTrace: true,
  })
  return { [__streamPipeWeb]: pipe }
}
function getStreamPipeWeb(thing: StreamPipeWebWrapped | StreamPipeWeb): StreamPipeWeb
function getStreamPipeWeb(thing: unknown): null | StreamPipeWeb
function getStreamPipeWeb(thing: unknown): null | StreamPipeWeb {
  if (!isStreamPipeWeb(thing)) {
    return null
  }
  if (isObject(thing)) {
    // pipeWebStream()
    assert(__streamPipeWeb && thing)
    return thing[__streamPipeWeb]
  } else {
    // stampPipe()
    assert(isCallable(thing) && 'isWebStreamPipe' in thing)
    return thing
  }
}
function isStreamPipeWeb(thing: unknown): thing is StreamPipeWebWrapped | StreamPipeWeb {
  // pipeWebStream()
  if (isObject(thing) && __streamPipeWeb in thing) {
    return true
  }
  // stampPipe()
  if (isCallable(thing) && 'isWebStreamPipe' in thing) {
    return true
  }
  return false
}

const __streamPipeNode = '__streamPipeNode'
type StreamPipeNodeWrapped = { [__streamPipeNode]: StreamPipeNode }
/** @deprecated */
function pipeNodeStream(pipe: StreamPipeNode): StreamPipeNodeWrapped {
  assertWarning(false, 'pipeNodeStream() is outdated, use stampPipe() instead. See https://vike.dev/streaming', {
    onlyOnce: true,
    showStackTrace: true,
  })
  return { [__streamPipeNode]: pipe }
}
function getStreamPipeNode(thing: StreamPipeNodeWrapped | StreamPipeNode): StreamPipeNode
function getStreamPipeNode(thing: unknown): null | StreamPipeNode
function getStreamPipeNode(thing: unknown): null | StreamPipeNode {
  if (!isStreamPipeNode(thing)) {
    return null
  }
  if (isObject(thing)) {
    // pipeNodeStream()
    assert(__streamPipeNode in thing)
    return thing[__streamPipeNode]
  } else {
    // stampPipe()
    assert(isCallable(thing) && 'isNodeStreamPipe' in thing)
    return thing
  }
}
function isStreamPipeNode(thing: unknown): thing is StreamPipeNodeWrapped | StreamPipeNode {
  // pipeNodeStream()
  if (isObject(thing) && __streamPipeNode in thing) {
    return true
  }
  // stampPipe()
  if (isCallable(thing) && 'isNodeStreamPipe' in thing) {
    return true
  }
  return false
}

function stampPipe(pipe: StreamPipeNode | StreamPipeWeb, pipeType: 'web-stream' | 'node-stream') {
  assertUsage(pipeType, `stampPipe(pipe, pipeType): argument ${pc.cyan('pipeType')} is missing.)`, {
    showStackTrace: true,
  })
  assertUsage(
    ['web-stream', 'node-stream'].includes(pipeType),
    `stampPipe(pipe, pipeType): argument ${pc.cyan('pipeType')} should be either ${pc.cyan(
      "'web-stream'",
    )} or ${pc.cyan("'node-stream'")}.`,
    { showStackTrace: true },
  )
  if (pipeType === 'node-stream') {
    Object.assign(pipe, { isNodeStreamPipe: true })
  } else {
    Object.assign(pipe, { isWebStreamPipe: true })
  }
}

type StreamPipe = (writable: StreamWritableNode | StreamWritableWeb) => void
const __streamPipe = '__streamPipe'
type StreamPipeWrapped = { [__streamPipe]: StreamPipe }
function pipeStream(pipe: StreamPipe): StreamPipeWrapped {
  return { [__streamPipe]: pipe }
}

async function streamToString(stream: StreamProviderAny): Promise<string> {
  if (isStreamReadableWeb(stream)) {
    return await streamReadableWebToString(stream)
  }
  if (isStreamReadableNode(stream)) {
    return await streamReadableNodeToString(stream)
  }
  if (isStreamPipeNode(stream)) {
    return await streamPipeNodeToString(getStreamPipeNode(stream))
  }
  if (isStreamPipeWeb(stream)) {
    return await streamPipeWebToString(getStreamPipeWeb(stream))
  }
  if (isStreamFromReactStreamingPackage(stream)) {
    return await streamFromReactStreamingPackageToString(stream)
  }
  assert(false)
}

function assertReadableStreamConstructor() {
  assertUsage(
    typeof ReadableStream === 'function',
    // Error message copied from vue's renderToWebStream() implementation
    "ReadableStream constructor isn't available in the global scope. " +
      'If the target environment does support web streams, consider using ' +
      'pipeToWebWritable() with an existing WritableStream instance instead.',
  )
}

let encoder: TextEncoder
function encodeForWebStream(thing: unknown) {
  if (!encoder) {
    encoder = new TextEncoder()
  }
  if (typeof thing === 'string') {
    return encoder.encode(thing)
  }
  return thing
}

// Because of Cloudflare Workers, we cannot statically import the `stream` module, instead we dynamically import it.
async function loadStreamNodeModule(): Promise<{
  Readable: typeof Readable_
  Writable: typeof Writable_
  PassThrough: typeof PassThrough_
  pipeline: typeof pipeline_
}> {
  const streamModule = (await import_('stream')).default as Awaited<typeof import('stream')>
  const { Readable, Writable, PassThrough, pipeline } = streamModule
  return { Readable, Writable, PassThrough, pipeline }
}

function getStreamName(
  kind: 'pipe' | 'readable' | 'writable',
  type: 'web' | 'node',
): `a ${string} Stream` | `a ${string} Stream Pipe` {
  let typeName = capitalizeFirstLetter(type)
  if (typeName === 'Node') {
    typeName = 'Node.js'
  }
  const kindName = capitalizeFirstLetter(kind)
  if (kind !== 'pipe') {
    return `a ${kindName} ${typeName} Stream`
  }
  if (kind === 'pipe') {
    return `a ${typeName} Stream Pipe`
  }
  assert(false)
}

function inferStreamName(stream: StreamProviderNormalized) {
  if (isStreamReadableWeb(stream)) {
    return getStreamName('readable', 'web')
  }
  if (isStreamReadableNode(stream)) {
    return getStreamName('readable', 'node')
  }
  if (isStreamPipeNode(stream)) {
    return getStreamName('pipe', 'node')
  }
  if (isStreamPipeWeb(stream)) {
    return getStreamName('pipe', 'web')
  }
  assert(false)
}

function decodeChunks() {
  const decoder = new TextDecoder()
  const decode = (chunk: unknown): string => {
    if (typeof chunk === 'string') {
      return chunk
    } else if (chunk instanceof Uint8Array) {
      return decoder.decode(chunk, { stream: true })
    } else {
      assert(false)
    }
  }
  // https://github.com/vikejs/vike/pull/1799#discussion_r1713554096
  const getClosingChunk = (): string => {
    return decoder.decode()
  }
  return { decode, getClosingChunk }
}

function debugWithChunk(msg: string, chunk: unknown): void {
  if (!debug.isActivated) return

  let chunkStr: string
  try {
    chunkStr = new TextDecoder().decode(chunk as any)
  } catch (err) {
    chunkStr = String(chunk)
  }

  debug(msg, chunkStr)
}
