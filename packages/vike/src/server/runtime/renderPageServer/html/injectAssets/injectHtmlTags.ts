// Unit tests at ./injectHtmlTags.spec.ts

export { injectHtmlTags }
export { injectHtmlTagsUsingStream }
export { createHtmlHeadIfMissing }
export { joinHtmlTags }
export { assertPlaceholdersUsage }

// Only needed for unit tests
export { injectAtOpeningTag }
export { injectAtClosingTag }

import { assert, assertUsage } from '../../../../../utils/assert.js'
import { slice } from '../../../../../utils/slice.js'
import pc from '@brillout/picocolors'
import type { StreamFromReactStreamingPackage } from '../stream/react-streaming.js'
import type { HtmlTag } from './getHtmlTags.js'
import '../../../../assertEnvServer.js'

type Position = 'HTML_BEGIN' | 'HTML_END'
function injectHtmlTags(htmlString: string, htmlTags: HtmlTag[], position: Position): string {
  const htmlFragment = joinHtmlTags(htmlTags.filter((h) => h.position === position))
  if (htmlFragment) {
    htmlString = injectHtmlFragment(position, htmlFragment, htmlString)
  }
  return htmlString
}

// Is it worth it? Should we remove this? https://github.com/vikejs/vike/pull/1740#issuecomment-2230540892
function injectHtmlTagsUsingStream(
  htmlTags: HtmlTag[],
  streamFromReactStreamingPackage: StreamFromReactStreamingPackage,
): void {
  const htmlFragment = joinHtmlTags(htmlTags.filter((h) => h.position === 'HTML_STREAM'))
  if (htmlFragment) {
    assert(!streamFromReactStreamingPackage.hasStreamEnded())
    streamFromReactStreamingPackage.injectToStream(htmlFragment, { flush: true })
  }
}

function joinHtmlTags(htmlTags: HtmlTag[]): string {
  const htmlFragment = htmlTags.map((h) => resolveHtmlTag(h.htmlTag)).join('')
  return htmlFragment
}

function injectHtmlFragment(position: Position, htmlFragment: string, htmlString: string): string {
  if (position === 'HTML_BEGIN') {
    {
      const res = injectAtPlaceholder(htmlFragment, htmlString, position)
      if (res) return res
    }
    assert(tagOpeningExists('head', htmlString))
    htmlString = injectAtOpeningTag('head', htmlString, htmlFragment)
    return htmlString
  }
  if (position === 'HTML_END') {
    {
      const res = injectAtPlaceholder(htmlFragment, htmlString, position)
      if (res) return res
    }
    if (tagClosingExists('body', htmlString)) {
      return injectAtClosingTag('body', htmlString, htmlFragment)
    }
    if (tagClosingExists('html', htmlString)) {
      return injectAtClosingTag('html', htmlString, htmlFragment)
    }
    return htmlString + '\n' + htmlFragment
  }
  assert(false)
}

function resolveHtmlTag(htmlTag: HtmlTag['htmlTag']) {
  return typeof htmlTag !== 'string' ? htmlTag() : htmlTag
}

function injectAtOpeningTag(tag: 'head' | 'html' | '!doctype', htmlString: string, htmlFragment: string): string {
  const openingTag = getTagOpening(tag)
  const matches = htmlString.match(openingTag)
  assert(matches && matches.length >= 1)
  const tagInstance = matches[0]
  assert(tagInstance)
  const htmlParts = htmlString.split(tagInstance)
  assert(htmlParts.length >= 2)

  // Insert `htmlFragment` after first `tagInstance`
  const before = slice(htmlParts, 0, 1)[0]! + tagInstance
  const after = slice(htmlParts, 1, 0).join(tagInstance)

  htmlFragment = injectBreakLines(htmlFragment, before, after)

  return before + htmlFragment + after
}

function injectAtClosingTag(tag: 'body' | 'html', htmlString: string, htmlFragment: string): string {
  const tagClosing = getTagClosing(tag)
  const matches = htmlString.match(tagClosing)
  assert(matches && matches.length >= 1)
  const tagInstance = matches[0]
  assert(tagInstance)
  const htmlParts = htmlString.split(tagInstance)
  assert(htmlParts.length >= 2)

  // Insert `htmlFragment` before last `tagClosing`
  const before = slice(htmlParts, 0, -1).join(tagInstance)
  const after = tagInstance + slice(htmlParts, -1, 0)

  htmlFragment = injectBreakLines(htmlFragment, before, after)

  return before + htmlFragment + after
}

function injectBreakLines(htmlFragment: string, before: string, after: string) {
  assert(htmlFragment.trim() === htmlFragment)

  const currentLineBefore = before.split('\n').slice(-1)[0]!
  let paddingParent: string = currentLineBefore.match(/\s*$/)![0]!
  let isBlankLine = !!paddingParent
  if (!paddingParent) {
    paddingParent = currentLineBefore!.match(/^\s*/)![0]!
  }
  if (!paddingParent) return htmlFragment

  const whitespaceExtra = paddingParent ? '  ' : ''
  const whitespace = `${paddingParent}${whitespaceExtra}`
  const padding = `\n${whitespace}`

  // Match whole tags, and whole raw text elements (their content isn't markup): injecting a line break inside `<script>document.write('<div>')</script>` or inside an attribute value would corrupt it. https://github.com/vikejs/vike/issues/3457
  const tagRE = /<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1>|<[^\/][^>]*>/gi
  htmlFragment = htmlFragment.replace(tagRE, (match) => `${padding}${match}`)
  if (isBlankLine) {
    assert(htmlFragment.startsWith(padding), { htmlFragment })
    htmlFragment = whitespaceExtra + htmlFragment.slice(padding.length)
  }

  const currentLineAfter = after.split('\n')[0]!
  if (currentLineAfter.trim().length > 0) {
    htmlFragment += '\n' + paddingParent
  }

  return htmlFragment
}

function createHtmlHeadIfMissing(htmlString: string): string {
  const assertion = () => assert(tagOpeningExists('head', htmlString) && tagClosingExists('head', htmlString))

  if (tagOpeningExists('head', htmlString) && tagClosingExists('head', htmlString)) {
    assertion()
    return htmlString
  }

  const htmlFragment = '<head></head>'

  if (tagOpeningExists('html', htmlString)) {
    htmlString = injectAtOpeningTag('html', htmlString, htmlFragment)
    assertion()
    return htmlString
  }

  if (tagOpeningExists('!doctype', htmlString)) {
    htmlString = injectAtOpeningTag('!doctype', htmlString, htmlFragment)
    assertion()
    return htmlString
  }

  htmlString = htmlFragment + '\n' + htmlString
  assertion()
  return htmlString
}

type Tag = 'html' | 'head' | 'body' | '!doctype'
// Pay attention to performance when searching for tags
// Use the most effective way to test or match tag existence
// Use tag existence checking with caution as it is costly operation
function tagOpeningExists(tag: Tag, htmlString: string) {
  const tagOpeningRE = getTagOpening(tag)
  return tagOpeningRE.test(htmlString)
}
function tagClosingExists(tag: Tag, htmlString: string) {
  const tagClosingRE = getTagClosing(tag)
  return tagClosingRE.test(htmlString)
}
function getTagOpening(tag: Tag) {
  const tagOpening = new RegExp(`<${tag}(>| [^>]*>)`, 'i')
  return tagOpening
}
function getTagClosing(tag: Tag) {
  const tagClosing = new RegExp(`</${tag}>`, 'i')
  return tagClosing
}

// TO-DO/eventually: https://github.com/vikejs/vike/issues/695
const placeholderBegin = '__VIKE_ASSETS_BEGIN__'
const placeholderEnd = '__VIKE_ASSETS_END__'
const placeholders: Record<Position, string[]> = {
  HTML_BEGIN: [
    placeholderBegin,
    // Former name, used by BurdaForward https://github.com/vikejs/vike/discussions/2528#discussioncomment-13637156
    '__VITE_PLUGIN_SSR__ASSETS_FIRST__',
  ],
  HTML_END: [
    placeholderEnd,
    // Former name
    '__VITE_PLUGIN__SSR_ASSETS_LAST__',
  ],
}
function injectAtPlaceholder(htmlFragment: string, htmlString: string, position: Position): null | string {
  let res: null | string = null
  for (const placeholder of placeholders[position]) {
    const parts = htmlString.split(placeholder)
    if (parts.length === 1) continue
    assertUsage(parts.length === 2 && res === null, "You're inserting assets twice into your HTML", {
      showStackTrace: true,
    })
    res = parts.join(htmlFragment)
  }
  return res
}

// The former names don't need to be used together
function assertPlaceholdersUsage(htmlBegin: string, htmlEnd: string): void {
  const isUsedBegin = htmlBegin.includes(placeholderBegin)
  const isUsedEnd = htmlEnd.includes(placeholderEnd)
  const [used, missing] = isUsedBegin ? [placeholderBegin, placeholderEnd] : [placeholderEnd, placeholderBegin]
  assertUsage(
    isUsedBegin === isUsedEnd,
    `Your HTML contains ${pc.code(used)} but not ${pc.code(missing)}: use both or none`,
    { showStackTrace: true },
  )
}
