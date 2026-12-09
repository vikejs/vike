export { html }
export { escapeInject }
export { dangerouslySkipEscape }
export { renderDocumentHtml }
export { isDocumentHtml }
export { getHtmlString }
export { isAssetsPlaceholder }
export type { HtmlRender }
export type { HtmlPart }
export type { DocumentHtml }
// This export is needed even though it's not used anywhere, see https://github.com/vikejs/vike/issues/511
export type { TemplateWrapped }

import { escapeHtml } from '../../../../utils/escapeHtml.js'
import { isPromise } from '../../../../utils/isPromise.js'
import { isHtml } from '../../../../utils/isHtml.js'
import { assert, assertUsage, assertWarning } from '../../../../utils/assert.js'
import { checkType } from '../../../../utils/checkType.js'
import { hasProp } from '../../../../utils/hasProp.js'
import { objectAssign } from '../../../../utils/objectAssign.js'
import { injectHtmlTagsToString, injectHtmlTagsToStream } from './injectAssets.js'
import type { PageContextInjectAssets } from './injectAssets.js'
import {
  processStream,
  isStream,
  StreamProviderAny,
  streamToString,
  StreamTypePatch,
  StreamProviderNormalized,
} from './stream.js'
import { isStreamFromReactStreamingPackage } from './stream/react-streaming.js'
import { cancelStreamedValuesHtml } from './streamedValuesHtml.js'
import type { StreamFromReactStreamingPackage } from './stream/react-streaming.js'
import type { PageAsset } from '../getPageAssets.js'
import type { PreloadFilter } from './injectAssets/getHtmlTags.js'
import pc from '@brillout/picocolors'
import '../../../assertEnvServer.js'

type DocumentHtml = TemplateWrapped | EscapedString | StreamProviderAny
type HtmlRender = string | StreamProviderNormalized

type TemplateStrings = TemplateStringsArray
type TemplateVariable = string | EscapedString | StreamProviderAny | TemplateWrapped | AssetsPlaceholder
type TemplateWrapped = {
  _template: TemplateContent
}
type TemplateContent = {
  templateStrings: TemplateStrings
  templateVariables: TemplateVariable[]
}

function isDocumentHtml(something: unknown): something is DocumentHtml {
  if (isTemplateWrapped(something) || isEscapedString(something) || isStream(something)) {
    checkType<DocumentHtml>(something)
    return true
  }
  return false
}

async function renderDocumentHtml(
  documentHtml: DocumentHtml,
  pageContext: PageContextInjectAssets,
  onErrorWhileStreaming: (err: unknown) => void,
  injectFilter: PreloadFilter,
): Promise<HtmlRender> {
  if (isEscapedString(documentHtml)) {
    objectAssign(pageContext, { _isStream: false as const })
    let htmlString = getEscapedString(documentHtml)
    htmlString = await injectHtmlTagsToString([htmlString], pageContext, injectFilter)
    return htmlString
  }
  if (isStream(documentHtml)) {
    objectAssign(pageContext, { _isStream: true as const })
    const stream = documentHtml
    const streamWrapper = await renderHtmlStream(stream, null, pageContext, onErrorWhileStreaming, injectFilter)
    return streamWrapper
  }
  if (isTemplateWrapped(documentHtml)) {
    const templateContent = documentHtml._template
    const render = renderTemplate(templateContent, pageContext)
    assertAssetsPlaceholders(render, pageContext)
    if (!('htmlStream' in render)) {
      objectAssign(pageContext, { _isStream: false as const })
      const { htmlPartsAll } = render
      const htmlString = await injectHtmlTagsToString(htmlPartsAll, pageContext, injectFilter)
      return htmlString
    } else {
      objectAssign(pageContext, { _isStream: true as const })
      const { htmlStream } = render
      const streamWrapper = await renderHtmlStream(
        htmlStream,
        {
          htmlPartsBegin: render.htmlPartsBegin,
          htmlPartsEnd: render.htmlPartsEnd,
        },
        pageContext,
        onErrorWhileStreaming,
        injectFilter,
      )
      return streamWrapper
    }
  }
  checkType<never>(documentHtml)
  assert(false)
}

async function renderHtmlStream(
  streamOriginal: StreamProviderAny & { injectionBuffer?: string[] },
  injectString: null | { htmlPartsBegin: HtmlPart[]; htmlPartsEnd: HtmlPart[] },
  pageContext: PageContextInjectAssets & { enableEagerStreaming?: boolean; _isStream: true },
  onErrorWhileStreaming: (err: unknown) => void,
  injectFilter: PreloadFilter,
) {
  const processStreamOptions: Parameters<typeof processStream>[1] = {
    onErrorWhileStreaming,
    enableEagerStreaming: pageContext.enableEagerStreaming,
    onCancel: () => cancelStreamedValuesHtml(pageContext),
  }

  if (injectString) {
    let streamFromReactStreamingPackage: null | StreamFromReactStreamingPackage = null
    if (isStreamFromReactStreamingPackage(streamOriginal) && !streamOriginal.disabled) {
      streamFromReactStreamingPackage = streamOriginal
    }
    const { injectAtStreamBegin, injectAtStreamAfterFirstChunk, injectAtStreamEnd } = injectHtmlTagsToStream(
      pageContext,
      streamFromReactStreamingPackage,
      injectFilter,
    )
    processStreamOptions.injectStringAtBegin = async () => {
      return await injectAtStreamBegin(injectString.htmlPartsBegin)
    }
    processStreamOptions.injectStringAtEnd = async (writeHtml) => {
      return await injectAtStreamEnd(injectString.htmlPartsEnd, writeHtml)
    }
    processStreamOptions.injectStringAfterFirstChunk = () => {
      return injectAtStreamAfterFirstChunk()
    }
  }

  let makeClosableAgain = () => {}
  if (isStreamFromReactStreamingPackage(streamOriginal)) {
    // Make sure Vike injects its HTML fragments, such as `<script id="vike_pageContext" type="application/json">`, before the stream is closed (if React/Vue finishes its stream before the promise below resolves).
    makeClosableAgain = streamOriginal.doNotClose()
  }
  try {
    const streamWrapper = await processStream(streamOriginal, processStreamOptions)
    return streamWrapper
  } finally {
    makeClosableAgain()
  }
}

function isTemplateWrapped(something: unknown): something is TemplateWrapped {
  return hasProp(something, '_template')
}
function isEscapedString(something: unknown): something is EscapedString {
  const result = hasProp(something, '_escaped')
  if (result) {
    assert(hasProp(something, '_escaped', 'string'))
    checkType<EscapedString>(something)
  }
  return result
}

function getEscapedString(escapedString: EscapedString): string {
  let htmlString: string
  assert(hasProp(escapedString, '_escaped'))
  htmlString = escapedString._escaped
  assert(typeof htmlString === 'string')
  return htmlString
}

function html(
  templateStrings: TemplateStrings,
  ...templateVariables: (TemplateVariable | StreamTypePatch)[]
): TemplateWrapped {
  return createTemplate(templateStrings, templateVariables, 'html')
}
html.dangerouslySkipEscape = dangerouslySkipEscape
/** Where Vike injects the assets that belong to the beginning of the HTML, such as CSS (instead of after `<head>`), see https://vike.dev/html#assets */
html.assetsBegin = { _assetsPlaceholder: 'HTML_BEGIN' } as AssetsPlaceholder
/** Where Vike injects the assets that belong to the end of the HTML, such as scripts (instead of before `</body>`), see https://vike.dev/html#assets */
html.assetsEnd = { _assetsPlaceholder: 'HTML_END' } as AssetsPlaceholder

function escapeInject(
  templateStrings: TemplateStrings,
  ...templateVariables: (TemplateVariable | StreamTypePatch)[]
): TemplateWrapped {
  return createTemplate(templateStrings, templateVariables, 'escapeInject')
}

function createTemplate(
  templateStrings: TemplateStrings,
  templateVariables: (TemplateVariable | StreamTypePatch)[],
  tagName: 'html' | 'escapeInject',
): TemplateWrapped {
  assertUsage(
    templateStrings.length === templateVariables.length + 1 && templateStrings.every((str) => typeof str === 'string'),
    `You're using ${pc.cyan(tagName)} as a function, but ${pc.cyan(
      tagName,
    )} is a string template tag, see https://vike.dev/${tagName}`,
    { showStackTrace: true },
  )
  return {
    _template: {
      templateStrings,
      templateVariables: templateVariables as TemplateVariable[],
    },
  }
}

// `html.assetsBegin` and `html.assetsEnd`
type AssetsPlaceholder = { _assetsPlaceholder: 'HTML_BEGIN' | 'HTML_END' }
function isAssetsPlaceholder(something: unknown): something is AssetsPlaceholder {
  return hasProp(something, '_assetsPlaceholder')
}

type EscapedString = { _escaped: string }
function dangerouslySkipEscape(alreadyEscapedString: string): EscapedString {
  return _dangerouslySkipEscape(alreadyEscapedString)
}
function _dangerouslySkipEscape(arg: unknown): EscapedString {
  if (hasProp(arg, '_escaped')) {
    assert(isEscapedString(arg))
    return arg
  }
  assertUsage(
    !isPromise(arg),
    `[dangerouslySkipEscape(${pc.cyan('str')})] Argument ${pc.cyan(
      'str',
    )} is a promise. It should be a string instead (or a stream). Make sure to ${pc.cyan('await str')}.`,
    { showStackTrace: true },
  )
  if (typeof arg === 'string') {
    return { _escaped: arg }
  }
  assertWarning(
    false,
    `[dangerouslySkipEscape(${pc.cyan('str')})] Argument ${pc.cyan('str')} should be a string but we got ${pc.cyan(
      `typeof str === "${typeof arg}"`,
    )}.`,
    {
      onlyOnce: false,
      showStackTrace: true,
    },
  )
  return { _escaped: String(arg) }
}

// Currently, `HtmlPart` is never a function. But we may need string-returning-functions for advanced stream integrations such as RSC.
type HtmlPart = string | ((pageAssets: PageAsset[]) => string) | AssetsPlaceholder

function renderTemplate(
  templateContent: TemplateContent,
  pageContext: PageContextInjectAssets,
):
  | { htmlPartsAll: HtmlPart[] }
  | { htmlStream: StreamProviderAny; htmlPartsBegin: HtmlPart[]; htmlPartsEnd: HtmlPart[] } {
  const htmlPartsBegin: HtmlPart[] = []
  const htmlPartsEnd: HtmlPart[] = []
  let htmlStream: null | StreamProviderAny = null

  const addHtmlPart = (htmlPart: HtmlPart) => {
    if (htmlStream === null) {
      htmlPartsBegin.push(htmlPart)
    } else {
      htmlPartsEnd.push(htmlPart)
    }
  }

  const setStream = (stream: StreamProviderAny) => {
    const { hookName, hookFilePath } = pageContext._renderHook
    assertUsage(
      !htmlStream,
      `Injecting two streams in the HTML of the ${hookName}() hook defined by ${hookFilePath}. Inject only one stream instead.`,
    )
    htmlStream = stream
  }

  const { templateStrings, templateVariables } = templateContent
  for (let i = 0; i < templateVariables.length; i++) {
    addHtmlPart(templateStrings[i]!)
    let templateVar = templateVariables[i]

    // Process `dangerouslySkipEscape()`
    if (isEscapedString(templateVar)) {
      const htmlString = getEscapedString(templateVar)
      // User used `dangerouslySkipEscape()` so we assume the string to be safe
      addHtmlPart(htmlString)
      continue
    }

    // Process `html.assetsBegin` and `html.assetsEnd`
    if (isAssetsPlaceholder(templateVar)) {
      addHtmlPart(templateVar)
      continue
    }

    // Process `escapeInject` fragments
    if (isTemplateWrapped(templateVar)) {
      const templateContentInner = templateVar._template
      const result = renderTemplate(templateContentInner, pageContext)
      if (!('htmlStream' in result)) {
        result.htmlPartsAll.forEach(addHtmlPart)
      } else {
        result.htmlPartsBegin.forEach(addHtmlPart)
        setStream(result.htmlStream)
        result.htmlPartsEnd.forEach(addHtmlPart)
      }
      continue
    }

    if (isStream(templateVar)) {
      setStream(templateVar)
      continue
    }

    const getErrMsg = (msg: `${string}.` | `${string}?`) => {
      const { hookName, hookFilePath } = pageContext._renderHook
      const nth: string = (i === 0 && '1st') || (i === 1 && '2nd') || (i === 2 && '3rd') || `${i}-th`
      return [
        `The ${nth} HTML variable is ${msg}`,
        `The HTML was provided by the ${hookName}() hook at ${hookFilePath}.`,
      ]
        .filter(Boolean)
        .join(' ')
    }

    assertUsage(!isPromise(templateVar), getErrMsg(`a promise, did you forget to ${pc.cyan('await')} the promise?`))

    if (templateVar === undefined || templateVar === null) {
      const msgVal = pc.cyan(String(templateVar))
      const msgEmptyString = pc.cyan("''")
      const msg =
        `${msgVal} which will be converted to an empty string. Pass the empty string ${msgEmptyString} instead of ${msgVal} to remove this warning.` as const
      assertWarning(false, getErrMsg(msg), { onlyOnce: false })
      templateVar = ''
    }

    {
      const varType = typeof templateVar
      if (varType !== 'string') {
        const msgType = pc.cyan(`typeof htmlVariable === "${varType as string}"`)
        const msg = `${msgType} but a string or stream (https://vike.dev/streaming) is expected instead.` as const
        assertUsage(false, getErrMsg(msg))
      }
    }

    {
      const { _isProduction: isProduction } = pageContext._globalContext
      if (
        isHtml(templateVar) &&
        // We don't show this warning in production because it's expected that some users may (un)willingly do some XSS injection: we avoid flooding the production logs.
        !isProduction
      ) {
        const msgVal = pc.cyan(String(templateVar))
        const msg =
          `${msgVal} which seems to be HTML code. Did you forget to wrap the value with dangerouslySkipEscape()?` as const
        assertWarning(false, getErrMsg(msg), { onlyOnce: false })
      }
    }

    // Escape untrusted template variable
    addHtmlPart(escapeHtml(templateVar))
  }

  assert(templateStrings.length === templateVariables.length + 1)
  addHtmlPart(templateStrings[templateStrings.length - 1]!)

  if (htmlStream === null) {
    assert(htmlPartsEnd.length === 0)
    return {
      htmlPartsAll: htmlPartsBegin,
    }
  }

  return {
    htmlStream,
    htmlPartsBegin,
    htmlPartsEnd,
  }
}

function assertAssetsPlaceholders(
  render: ReturnType<typeof renderTemplate>,
  pageContext: PageContextInjectAssets,
): void {
  const { hookName, hookFilePath } = pageContext._renderHook
  const isStream = 'htmlStream' in render
  const htmlPartsBegin = isStream ? render.htmlPartsBegin : render.htmlPartsAll
  const htmlPartsEnd = isStream ? render.htmlPartsEnd : []
  const count = (htmlParts: HtmlPart[], position: AssetsPlaceholder['_assetsPlaceholder']) =>
    htmlParts.filter((p) => isAssetsPlaceholder(p) && p._assetsPlaceholder === position).length
  const errPrefix = `The HTML of the ${hookName}() hook defined by ${hookFilePath}`
  const assetsBegin = pc.code('html.assetsBegin')
  const assetsEnd = pc.code('html.assetsEnd')
  assertUsage(
    count(htmlPartsBegin, 'HTML_BEGIN') + count(htmlPartsEnd, 'HTML_BEGIN') <= 1,
    `${errPrefix} contains ${assetsBegin} twice`,
  )
  assertUsage(
    count(htmlPartsBegin, 'HTML_END') + count(htmlPartsEnd, 'HTML_END') <= 1,
    `${errPrefix} contains ${assetsEnd} twice`,
  )
  if (isStream) {
    // The assets at the beginning are sent with the beginning of the HTML, and the assets at the end once the stream ended
    assertUsage(count(htmlPartsEnd, 'HTML_BEGIN') === 0, `${errPrefix} should contain ${assetsBegin} before the stream`)
    assertUsage(count(htmlPartsBegin, 'HTML_END') === 0, `${errPrefix} should contain ${assetsEnd} after the stream`)
  }
}

async function getHtmlString(htmlRender: HtmlRender): Promise<string> {
  if (typeof htmlRender === 'string') {
    return htmlRender
  }
  if (isStream(htmlRender)) {
    return streamToString(htmlRender)
  }
  checkType<never>(htmlRender)
  assert(false)
}
