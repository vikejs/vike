// Writes HTML into the rendered HTML, one injector per render: the streamed pageContext values. What's injected while the
// UI framework is streaming is written:
// - react-streaming: by react-streaming, which orders it with React's writes (see ./stream/react-streaming.ts).
// - Otherwise: once the UI framework's stream (or the HTML string) has ended, before `</body>` (after the stream if
//   `onRenderHtml()` returns it without an HTML template).

export { initHtmlInjector }
export { getHtmlInjector }
export { createHtmlInjector }
export type { HtmlInjector }
export type { HtmlInjectorTiming }
export type { PageContextHtmlInjector }

import { assert } from '../../../../utils/assert.js'
import { objectAssign } from '../../../../utils/objectAssign.js'
import '../../../assertEnvServer.js'

type Writer = {
  write: (html: string) => void
  flush: () => void
}
type HtmlInjectorTiming =
  | 'deferred'
  // react-streaming
  | { write: (html: string) => void; hasEnded: () => boolean }
type HtmlInjector = {
  inject: (html: string) => void
  /** The response was cancelled (e.g. the user closed the tab) or failed: nothing is written anymore */
  isCancelled: () => boolean
  /** The HTML ends once `done` settles (one hold per render: the streamed `pageContext` values); `cancel()` is called if
   * the response is cancelled */
  keepOpen: (hold: { done: Promise<unknown>; cancel: () => void }) => void
  _setTiming: (timing: HtmlInjectorTiming) => void
  _attach: (writer: Writer) => void
  /** Writes `htmlBefore`, then what's pending; closes once the hold settled */
  _end: (htmlBefore?: string) => Promise<void>
  _onCancel: () => void
}
type PageContextHtmlInjector = { _htmlInjector?: HtmlInjector }

function initHtmlInjector(pageContext: Record<string, unknown>) {
  const injector = createHtmlInjector()
  objectAssign(pageContext, { _htmlInjector: injector })
}
function getHtmlInjector(pageContext: PageContextHtmlInjector): HtmlInjector {
  // Not set if the deprecated `injectAssets()` is used with a pageContext that isn't the hook's one
  pageContext._htmlInjector ??= createHtmlInjector()
  return pageContext._htmlInjector
}

function createHtmlInjector(): HtmlInjector {
  let timing: HtmlInjectorTiming = 'deferred'
  let writer: null | Writer = null
  /** What's injected and not written yet, in call order */
  const pending: string[] = []
  let hold: null | { done: Promise<unknown>; cancel: () => void } = null
  let isEndOpen = false
  let isClosed = false
  let isCancelled = false

  return {
    inject(html) {
      // The page may still be rendering while the response was cancelled (e.g. the user closed the tab)
      if (isCancelled) return
      assert(!isClosed)
      route(html)
    },
    isCancelled: () => isCancelled,
    keepOpen(hold_) {
      assert(!isClosed && !hold)
      hold = hold_
    },
    _setTiming(timing_) {
      timing = timing_
      pending.splice(0).forEach(route)
    },
    _attach(writer_) {
      writer = writer_
    },
    async _end(htmlBefore = '') {
      if (isEndOpen || isClosed) return
      assert(writer)
      isEndOpen = true
      const html = htmlBefore + pending.splice(0).join('')
      if (html) {
        writer.write(html)
        // Also if only `htmlBefore` is written: it can contain the entry `<script>`, while the hold can take long
        writer.flush()
      }
      // Set by now: the `pageContext` JSON, which starts the streamed values, has been written
      await hold?.done.catch(() => {})
      close()
    },
    _onCancel: cancel,
  }

  function route(html: string) {
    if (isEndOpen) {
      writer!.write(html)
      writer!.flush()
      return
    }
    if (typeof timing === 'object' && !timing.hasEnded()) {
      timing.write(html)
      return
    }
    pending.push(html)
  }
  function cancel() {
    if (isCancelled) return
    isCancelled = true
    hold?.cancel()
    close()
  }
  function close() {
    isClosed = true
    pending.length = 0
  }
}
