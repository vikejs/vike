export { injectHtmlTagsToString }
export { injectHtmlTagsToStream }
export type { PageContextInjectAssets }
export type { PageContextPromise }

import { isPromise } from '../../../../utils/isPromise.js'
import { isCallable } from '../../../../utils/isCallable.js'
import { assert } from '../../../../utils/assert.js'
import type { PageAsset } from '../getPageAssets.js'
import { assertPageContextProvidedByUser } from '../../../../shared-server-client/assertPageContextProvidedByUser.js'
import {
  joinHtmlTags,
  injectHtmlTags,
  injectHtmlTagsAtPlaceholder,
  createHtmlHeadIfMissing,
  injectHtmlTagsUsingStream,
} from './injectAssets/injectHtmlTags.js'
import { isAssetsPlaceholder, type HtmlPart } from './renderHtml.js'
import { getHtmlTags, type PreloadFilter, type HtmlTag } from './injectAssets/getHtmlTags.js'
import type { StreamFromReactStreamingPackage } from './stream/react-streaming.js'
import type { PageContextSerialization } from './serializeContext.js'
import {
  getStreamedValuesHtml,
  writeStreamedValuesHtmlAtStreamEnd,
  type PageContextStreamedValuesHtml,
} from './streamedValuesHtml.js'
import { getViteDevScript } from './injectAssets/getViteDevScript.js'
import type { GlobalContextServerInternal } from '../../globalContext.js'
import '../../../assertEnvServer.js'

type PageContextInjectAssets = {
  urlPathname: string
  __getPageAssets: () => Promise<PageAsset[]>
  pageId: string
  _isHtmlOnly: boolean
  _pageContextPromise: PageContextPromise
  _renderHook: {
    hookFilePath: string
    hookName: 'onRenderHtml'
  }
  _baseServer: string
  is404: null | boolean
  _globalContext: GlobalContextServerInternal
} & PageContextSerialization &
  PageContextStreamedValuesHtml

async function injectHtmlTagsToString(
  htmlParts: HtmlPart[],
  pageContext: PageContextInjectAssets & { _isStream: false },
  injectFilter: PreloadFilter,
): Promise<string> {
  const pageAssets = await pageContext.__getPageAssets()
  const viteDevScript = await getViteDevScript(pageContext)
  const htmlTags = await getHtmlTags(pageContext, null, injectFilter, pageAssets, viteDevScript, false)
  assert(htmlTags.filter((snippet) => snippet.position === 'HTML_STREAM').length === 0)
  const htmlFragmentBegin = getHtmlFragment(htmlTags, 'HTML_BEGIN')
  const htmlFragmentEnd = getHtmlFragment(htmlTags, 'HTML_END')
  // Awaited after `<script id="vike_pageContext">` is rendered (it starts the streamed values)
  const streamedValuesHtml = await getStreamedValuesHtml(pageContext)
  let { htmlString, injectedAt } = htmlPartsToString(htmlParts, pageAssets, {
    HTML_BEGIN: htmlFragmentBegin,
    HTML_END: htmlFragmentEnd + (streamedValuesHtml ?? ''),
  })
  if (injectedAt.HTML_BEGIN === null) htmlString = injectToHtmlBegin(htmlString, htmlFragmentBegin)
  if (injectedAt.HTML_END === null) {
    htmlString = injectToHtmlEnd(htmlString, htmlFragmentEnd)
    if (streamedValuesHtml !== null) htmlString = injectToHtmlEnd(htmlString, streamedValuesHtml)
  }
  return htmlString
}

function injectHtmlTagsToStream(
  pageContext: PageContextInjectAssets & { _isStream: true },
  streamFromReactStreamingPackage: null | StreamFromReactStreamingPackage,
  injectFilter: PreloadFilter,
) {
  let htmlTags: HtmlTag[] | undefined

  return {
    injectAtStreamBegin,
    injectAtStreamAfterFirstChunk,
    injectAtStreamEnd,
  }

  async function injectAtStreamBegin(htmlPartsBegin: HtmlPart[]): Promise<string> {
    const pageAssets = await pageContext.__getPageAssets()
    const viteDevScript = await getViteDevScript(pageContext)
    htmlTags = await getHtmlTags(
      pageContext,
      streamFromReactStreamingPackage,
      injectFilter,
      pageAssets,
      viteDevScript,
      true,
    )

    const htmlFragment = getHtmlFragment(htmlTags, 'HTML_BEGIN')
    let { htmlString: htmlBegin, injectedAt } = htmlPartsToString(htmlPartsBegin, pageAssets, {
      HTML_BEGIN: htmlFragment,
    })
    if (injectedAt.HTML_BEGIN === null) htmlBegin = injectToHtmlBegin(htmlBegin, htmlFragment)
    if (streamFromReactStreamingPackage) {
      injectHtmlTagsUsingStream(htmlTags, streamFromReactStreamingPackage)
    }

    return htmlBegin
  }

  // Is it worth it? Should we remove this? https://github.com/vikejs/vike/pull/1740#issuecomment-2230540892
  function injectAtStreamAfterFirstChunk(): null | string {
    // React has its own stream injection mechanism, see injectHtmlTagsUsingStream()
    if (streamFromReactStreamingPackage) return null
    assert(htmlTags)
    const tags = htmlTags.filter((h) => h.position === 'HTML_STREAM')
    if (tags.length === 0) return null
    const htmlFragment = joinHtmlTags(tags)
    return htmlFragment
  }

  async function injectAtStreamEnd(htmlPartsEnd: HtmlPart[], writeHtml: (html: string) => void): Promise<string> {
    assert(htmlTags)
    await resolvePageContextPromise(pageContext)
    const pageAssets = await pageContext.__getPageAssets()
    const htmlFragment = getHtmlFragment(htmlTags, 'HTML_END')
    let { htmlString: htmlEnd, injectedAt } = htmlPartsToString(htmlPartsEnd, pageAssets, { HTML_END: htmlFragment })
    if (injectedAt.HTML_END === null) htmlEnd = injectToHtmlEnd(htmlEnd, htmlFragment)
    htmlEnd = await writeStreamedValuesHtmlAtStreamEnd(pageContext, htmlEnd, injectedAt.HTML_END, writeHtml)
    return htmlEnd
  }
}

function getHtmlFragment(htmlTags: HtmlTag[], position: 'HTML_BEGIN' | 'HTML_END'): string {
  return joinHtmlTags(htmlTags.filter((h) => h.position === position))
}

function injectToHtmlBegin(htmlBegin: string, htmlFragment: string): string {
  // Ensure existence of `<head>`
  htmlBegin = createHtmlHeadIfMissing(htmlBegin)
  htmlBegin = injectHtmlTags(htmlBegin, htmlFragment, 'HTML_BEGIN')
  return htmlBegin
}

function injectToHtmlEnd(htmlEnd: string, htmlFragment: string): string {
  htmlEnd = injectHtmlTags(htmlEnd, htmlFragment, 'HTML_END')
  return htmlEnd
}

// https://vike.dev/streaming#initial-data-after-stream-end
type PageContextPromise = null | Promise<unknown> | (() => void | Promise<unknown>)
async function resolvePageContextPromise(pageContext: {
  _pageContextPromise: PageContextPromise
  _renderHook: {
    hookFilePath: string
    hookName: 'onRenderHtml'
  }
}) {
  const pageContextPromise = pageContext._pageContextPromise
  if (!pageContextPromise) {
    return
  }
  let pageContextProvidedByUser: unknown
  if (isCallable(pageContextPromise)) {
    pageContextProvidedByUser = await pageContextPromise()
  } else if (isPromise(pageContextPromise)) {
    pageContextProvidedByUser = await pageContextPromise
  } else {
    assert(false)
  }
  assertPageContextProvidedByUser(pageContextProvidedByUser, pageContext._renderHook)
  Object.assign(pageContext, pageContextProvidedByUser)
}

// Concatenates the HTML parts, inserting the HTML fragments at the placeholders `html.assetsBegin` and `html.assetsEnd`
function htmlPartsToString(
  htmlParts: HtmlPart[],
  pageAssets: PageAsset[],
  htmlFragments: { HTML_BEGIN?: string; HTML_END?: string },
) {
  let htmlString = ''
  // The index where the HTML fragment inserted at the placeholder ends — `null` if the HTML has no placeholder
  const injectedAt = { HTML_BEGIN: null as null | number, HTML_END: null as null | number }
  htmlParts.forEach((p, i) => {
    if (isAssetsPlaceholder(p)) {
      const position = p._assetsPlaceholder
      const htmlFragment = htmlFragments[position]
      assert(htmlFragment !== undefined)
      // A placeholder is a template variable: it's always surrounded by the template's strings
      const before = htmlParts[i - 1]
      const after = htmlParts[i + 1]
      assert(typeof before === 'string' && typeof after === 'string')
      htmlString += injectHtmlTagsAtPlaceholder(htmlFragment, before, after)
      injectedAt[position] = htmlString.length
      return
    }
    htmlString += typeof p === 'string' ? p : p(pageAssets)
  })
  return { htmlString, injectedAt }
}
