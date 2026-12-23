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
  createHtmlHeadIfMissing,
  injectHtmlTagsUsingStream,
  type Position,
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
  let htmlFragmentEnd = getHtmlFragment(htmlTags, 'HTML_END')
  // Awaited after `<script id="vike_pageContext">` is rendered (it starts the streamed values)
  htmlFragmentEnd += (await getStreamedValuesHtml(pageContext)) ?? ''
  let { htmlString, injectedAt } = htmlPartsToString(htmlParts, pageAssets, {
    HTML_BEGIN: htmlFragmentBegin,
    HTML_END: htmlFragmentEnd,
  })
  if (injectedAt.HTML_BEGIN === undefined) {
    htmlString = injectToHtmlBegin(htmlString, htmlFragmentBegin)
    htmlString = injectHtmlTags(htmlString, htmlFragmentEnd, 'HTML_END')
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
    if (injectedAt.HTML_BEGIN === undefined) htmlBegin = injectToHtmlBegin(htmlBegin, htmlFragment)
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
    if (injectedAt.HTML_END === undefined) htmlEnd = injectHtmlTags(htmlEnd, htmlFragment, 'HTML_END')
    htmlEnd = await writeStreamedValuesHtmlAtStreamEnd(pageContext, htmlEnd, injectedAt.HTML_END, writeHtml)
    return htmlEnd
  }
}

function getHtmlFragment(htmlTags: HtmlTag[], position: Position): string {
  return joinHtmlTags(htmlTags.filter((h) => h.position === position))
}

function injectToHtmlBegin(htmlBegin: string, htmlFragment: string): string {
  // Ensure existence of `<head>`
  htmlBegin = createHtmlHeadIfMissing(htmlBegin)
  htmlBegin = injectHtmlTags(htmlBegin, htmlFragment, 'HTML_BEGIN')
  return htmlBegin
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

function htmlPartsToString(
  htmlParts: HtmlPart[],
  pageAssets: PageAsset[],
  htmlFragments: Partial<Record<Position, string>>,
) {
  let htmlString = ''
  // The index right after the inserted HTML fragment
  const injectedAt: Partial<Record<Position, number>> = {}
  htmlParts.forEach((p) => {
    if (isAssetsPlaceholder(p)) {
      const htmlFragment = htmlFragments[p._assetsPlaceholder]
      assert(htmlFragment !== undefined)
      htmlString += htmlFragment
      injectedAt[p._assetsPlaceholder] = htmlString.length
    } else {
      htmlString += typeof p === 'string' ? p : p(pageAssets)
    }
  })
  return { htmlString, injectedAt }
}
