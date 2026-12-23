// Writes HTML into the rendered HTML, one injector per render: the entry `<script>`, the `pageContext` JSON, the
// streamed pageContext values and `injectToStream()` calls. What's injected while the UI framework is
// streaming is written:
// - react-streaming: by react-streaming, which orders it with React's writes (see ./stream/react-streaming.ts).
// - `pageContext.enableStreamInjection`: at the next task boundary after a chunk of the UI framework.
// - Otherwise: once the UI framework's stream (or the HTML string) has ended, before `</body>` (after the stream if
//   `onRenderHtml()` returns it without an HTML template). Except `injectScriptsAt: 'HTML_STREAM'` tags: right after
//   the UI framework's first chunk.

export { initHtmlInjector }
export { injectToStream }
export { getHtmlInjector }
export { createHtmlInjector }
export type { HtmlInjector }
export type { HtmlInjectorTiming }
export type { PageContextHtmlInjector }

import { assert, assertUsage } from '../../../../utils/assert.js'
import { objectAssign } from '../../../../utils/objectAssign.js'
import '../../../assertEnvServer.js'

/** A function is called when the HTML is written (e.g. so that the `pageContext` JSON includes what the stream's first chunk set) */
type Html = string | (() => string)
type Writer = {
  write: (html: string) => void
  flush: () => void
  /** Without it, the error is thrown to the caller of `_end()` */
  onError?: (err: unknown) => void
}
/** Where the HTML is written if it isn't written right away: in the stream (after the content the UI framework has
 * written so far), or at the end (before `</body>`) */
type Position = 'stream' | 'end'
type HtmlInjectorTiming =
  | 'deferred'
  | 'taskBoundary'
  // react-streaming
  | { write: (html: string) => void; hasEnded: () => boolean }
type HtmlInjector = {
  /** `duringStream`: written right after the stream's first chunk even if the stream doesn't accept injections
   * (`injectScriptsAt: 'HTML_STREAM'`) */
  inject: (html: Html, options?: { duringStream?: boolean }) => void
  isLive: () => boolean
  /** The response was cancelled (e.g. the user closed the tab) or failed: nothing is written anymore */
  isCancelled: () => boolean
  /** The HTML ends once `done` settles (one hold per render: the streamed `pageContext` values); `cancel()` is called if
   * the response is cancelled */
  keepOpen: (hold: { done: Promise<unknown>; cancel: () => void }) => void
  _setTiming: (timing: HtmlInjectorTiming) => void
  _attach: (writer: Writer) => void
  _onChunk: () => void
  _onStreamEnd: () => void
  /** Writes what belongs in the stream, `htmlBefore`, then the rest; closes once all holds settled */
  _end: (htmlBefore?: string) => Promise<void>
  _onCancel: () => void
}
type PageContextHtmlInjector = { _htmlInjector?: HtmlInjector }

function initHtmlInjector(pageContext: Record<string, unknown>) {
  const injector = createHtmlInjector()
  objectAssign(pageContext, { _htmlInjector: injector })
}
/**
 * @beta Breaking changes may occur at any time (even in a patch update).
 *
 * Inject HTML into the HTML stream, e.g. a `<script>` that sends data to the client while the page is still streaming.
 *
 * https://vike.dev/streaming#injecttostream
 */
function injectToStream(html: string, pageContext: object): void {
  assertUsage(typeof html === 'string', 'injectToStream(html, pageContext): argument html should be a string')
  const injector = (pageContext as PageContextHtmlInjector | undefined)?._htmlInjector
  assertUsage(
    injector,
    'injectToStream(html, pageContext): argument pageContext should be the pageContext object of the page that is being rendered',
  )
  injector.inject(html)
}
function getHtmlInjector(pageContext: PageContextHtmlInjector): HtmlInjector {
  // Not set if the deprecated `injectAssets()` is used with a pageContext that isn't the hook's one
  pageContext._htmlInjector ??= createHtmlInjector()
  return pageContext._htmlInjector
}

// `enableStreamInjection`: a chunk may end in the middle of a tag (e.g. React writes 2048-byte pieces) while the UI
// framework writes the chunks of a burst within one task (synchronously, or across microtasks such as `reader.read()`
// of a Web Stream): we only write at a task boundary, after a chunk of the UI framework.
function createHtmlInjector(): HtmlInjector {
  let timing: HtmlInjectorTiming = 'deferred'
  let writer: null | Writer = null
  /** What's injected and not written yet, in call order */
  const queues: Record<Position, Html[]> = { stream: [], end: [] }
  let hold: null | { done: Promise<unknown>; cancel: () => void } = null
  let hasFirstChunk = false
  let hasStreamEnded = false
  let isScheduled = false
  let isWriting = false
  let isEndOpen = false
  let isClosed = false
  let isCancelled = false

  return {
    inject(html, options) {
      // The page may still be rendering while the response was cancelled (e.g. the user closed the tab)
      if (isCancelled) return
      if (isClosed) {
        assertUsage(false, `Cannot inject the following because the HTML has already been sent:\n${resolve(html)}`)
      }
      route(html, options?.duringStream ?? false)
    },
    isLive() {
      if (hasStreamEnded || isEndOpen) return false
      if (typeof timing === 'object') return !timing.hasEnded()
      return timing === 'taskBoundary'
    },
    isCancelled: () => isCancelled,
    keepOpen(hold_) {
      assert(!isClosed && !hold)
      hold = hold_
    },
    _setTiming(timing_) {
      timing = timing_
      // Injected while the `onRenderHtml()` hook ran (Vike injects its `HTML_STREAM` tags once the stream started)
      assert(queues.stream.length === 0)
      queues.end.splice(0).forEach((html) => route(html, false))
    },
    _attach(writer_) {
      writer = writer_
    },
    _onChunk() {
      const isFirstChunk = !hasFirstChunk
      hasFirstChunk = true
      if (timing === 'taskBoundary') schedule()
      else if (isFirstChunk) writeAndFlush('stream')
    },
    _onStreamEnd() {
      hasStreamEnded = true
    },
    async _end(htmlBefore = '') {
      if (isEndOpen || isClosed) return
      assert(writer)
      isEndOpen = true
      // The stream can end without a chunk, or before the next task boundary
      let hasWritten = writeQueue('stream')
      if (isClosed) return
      if (htmlBefore) {
        writer.write(htmlBefore)
        hasWritten = true
      }
      if (writeQueue('end')) hasWritten = true
      // Also if only `htmlBefore` was written: it can contain the entry `<script>`, while the holds can take long
      if (hasWritten) writer.flush()
      // Set by now: the `pageContext` JSON, which starts the streamed values, has been written
      await hold?.done.catch(() => {})
      close()
    },
    _onCancel: cancel,
  }

  function route(html: Html, duringStream: boolean) {
    if (isEndOpen) {
      queues.end.push(html)
      writeAndFlush('end')
      return
    }
    if (typeof timing === 'object' && !timing.hasEnded()) {
      timing.write(resolve(html))
      return
    }
    const position =
      !hasStreamEnded && (timing === 'taskBoundary' || (duringStream && !hasFirstChunk)) ? 'stream' : 'end'
    queues[position].push(html)
    schedule()
  }
  function schedule() {
    if (timing !== 'taskBoundary' || !hasFirstChunk || hasStreamEnded || isScheduled) return
    if (queues.stream.length === 0) return
    isScheduled = true
    setMacrotask(() => {
      isScheduled = false
      if (isClosed || hasStreamEnded || isEndOpen) return
      writeAndFlush('stream')
    })
  }
  function writeAndFlush(position: Position) {
    if (writeQueue(position)) writer!.flush()
  }
  function writeQueue(position: Position): boolean {
    assert(writer)
    // Resolving an HTML function can inject (e.g. the `pageContext` JSON starts streaming its values): the loop below
    // writes it afterwards
    if (isWriting) return false
    isWriting = true
    let hasWritten = false
    const queue = queues[position]
    // Removed once written, all at once: `shift()` is linear (the queue can grow while it's written)
    let i = 0
    try {
      while (!isClosed && i < queue.length) {
        const html = queue[i++]!
        let htmlResolved: string
        try {
          htmlResolved = resolve(html)
        } catch (err) {
          onWriteError(err)
          break
        }
        writer.write(htmlResolved)
        hasWritten = true
      }
    } finally {
      queue.splice(0, i)
      isWriting = false
    }
    return hasWritten
  }
  // Resolving the HTML runs user code (e.g. a `passToClient` getter), possibly in a timer: no caller can catch the error
  function onWriteError(err: unknown) {
    assert(writer)
    if (!writer.onError) throw err
    cancel()
    writer.onError(err)
  }
  function cancel() {
    if (isCancelled) return
    isCancelled = true
    hold?.cancel()
    close()
  }
  function close() {
    isClosed = true
    queues.stream.length = 0
    queues.end.length = 0
  }
}

function resolve(html: Html): string {
  return typeof html === 'string' ? html : html()
}
function setMacrotask(fn: () => void) {
  if (typeof setImmediate === 'function') setImmediate(fn)
  else setTimeout(fn, 0)
}
