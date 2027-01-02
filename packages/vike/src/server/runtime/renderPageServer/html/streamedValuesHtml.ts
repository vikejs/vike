// The streamed pageContext values (see shared-server-client/streamedValues.ts) of the HTML's
// `<script id="vike_pageContext">`: each line is sent as a `<script>` that pushes it to `self.__vike_streamed` (read by
// Vike's client runtime, see client/shared/streamedValues.ts).
// - The `<script>` tags are injected into the HTML (see ./htmlInjector.ts), which ends once all values have ended.
// - Pre-rendering: the lines are also collected for `index.pageContext.json`, so that the values are read once.

export { serializePageContextHtml }
export { getStreamedValuesLinesPrerendered }
export type { PageContextStreamedValuesHtml }

import { assert } from '../../../../utils/assert.js'
import { pumpStreamedValues } from '../streamedValues/pump.js'
import { getPageContextClientSerialized, type PageContextSerialization } from './serializeContext.js'
import type { PageContextCreatedServer } from '../createPageContextServer.js'
import { getHtmlInjector, type PageContextHtmlInjector } from './htmlInjector.js'
import { inferNonceAttr, type PageContextCspNonce } from '../csp.js'
import '../../../assertEnvServer.js'

type StreamedValuesHtml = {
  done: Promise<void>
  /** Pre-rendering: all lines */
  lines: null | string[]
}
type PageContextStreamedValuesHtml = PageContextCreatedServer &
  PageContextCspNonce &
  PageContextHtmlInjector & {
    _requestId: number
    _streamedValuesHtml?: StreamedValuesHtml
  }

// The pageContext of `<script id="vike_pageContext">`, as `[pageContext]` if it has streamed values (which start streaming)
function serializePageContextHtml(pageContext: PageContextStreamedValuesHtml & PageContextSerialization): string {
  const { pageContextSerialized, streamedValues } = getPageContextClientSerialized(pageContext, true)
  if (streamedValues.length === 0) return pageContextSerialized
  // The pageContext is serialized once per HTML
  assert(!pageContext._streamedValuesHtml)
  const { isPrerendering } = pageContext
  const injector = getHtmlInjector(pageContext)
  // Reading a value can start work (e.g. a database query): not for a response that was cancelled. (The pageContext can
  // be serialized after an async boundary, such as the `pageContext` promise.)
  if (injector.isCancelled()) return `[${pageContextSerialized}]`
  const lines: null | string[] = isPrerendering ? [] : null
  const write = (line: string) => {
    lines?.push(line)
    injector.inject(getScript(line, pageContext))
  }
  // A pre-rendered page can't have a failed value
  const { done, cancel } = pumpStreamedValues(pageContext, streamedValues, write, { failFast: isPrerendering })
  // Pre-rendering: the error is thrown by getStreamedValuesLinesPrerendered()
  done.catch(() => {})
  injector.keepOpen({ done, cancel })
  pageContext._streamedValuesHtml = { done, lines }
  return `[${pageContextSerialized}]`
}

// Pre-rendering: the lines for `index.pageContext.json` (the values are read once, while rendering the HTML)
async function getStreamedValuesLinesPrerendered(pageContext: PageContextStreamedValuesHtml): Promise<null | string[]> {
  const streamedValuesHtml = pageContext._streamedValuesHtml
  if (!streamedValuesHtml) return null
  await streamedValuesHtml.done
  assert(streamedValuesHtml.lines)
  return streamedValuesHtml.lines
}

function getScript(line: string, pageContext: PageContextCspNonce): string {
  // A JavaScript string literal: JSON.stringify() escapes quotes, backslashes and line breaks; `<` is escaped so that the
  // script never contains `</script>` nor `<!--`; `/` is escaped for the same reason as in `<script id="vike_pageContext">`
  // (https://github.com/vikejs/vike/pull/2603)
  const literal = JSON.stringify(line).replaceAll('<', '\\u003c').replaceAll('/', '\\/')
  return `<script${inferNonceAttr(pageContext)}>(self.__vike_streamed=self.__vike_streamed||[]).push(${literal})</script>`
}
