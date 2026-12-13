// Unit tests at ./injectHtmlTags.spec.ts

export { injectHtmlTags }
export { injectHtmlTagsAtEnd }
export { injectHtmlTagsUsingStream }
export { createHtmlHeadIfMissing }
export { joinHtmlTags }
export { splitAtHtmlEnd }

// Only needed for unit tests
export { injectAtOpeningTag }
export { formatAtHtmlEnd }

import { assert, assertUsage } from '../../../../../utils/assert.js'
import { slice } from '../../../../../utils/slice.js'
import type { HtmlInjector } from '../htmlInjector.js'
import type { HtmlTag } from './getHtmlTags.js'
import '../../../../assertEnvServer.js'

type Position = 'HTML_BEGIN' | 'HTML_END'
function injectHtmlTags(htmlString: string, htmlTags: HtmlTag[]): string {
  const htmlFragment = joinHtmlTags(htmlTags.filter((h) => h.position === 'HTML_BEGIN'))
  {
    const res = injectAtPlaceholder(htmlFragment, htmlString, 'HTML_BEGIN')
    if (res !== null) return res
  }
  if (htmlFragment) {
    assert(tagOpeningExists('head', htmlString))
    htmlString = injectAtOpeningTag('head', htmlString, htmlFragment)
  }
  return htmlString
}

// At the template's placeholder, else written by the injector: in call order with the HTML injected with
// `pageContext.injectToStream()`
function injectHtmlTagsAtEnd(htmlString: string, htmlTags: HtmlTag[], injector: HtmlInjector): string {
  const tags = htmlTags.filter((h) => h.position === 'HTML_END')
  if (placeholders.HTML_END.some((placeholder) => htmlString.includes(placeholder))) {
    const res = injectAtPlaceholder(joinHtmlTags(tags), htmlString, 'HTML_END')
    assert(res !== null)
    return res
  }
  if (tags.length > 0) injector.inject(() => formatAtHtmlEnd(joinHtmlTags(tags), htmlString))
  return htmlString
}

function injectHtmlTagsUsingStream(htmlTags: HtmlTag[], injector: HtmlInjector): void {
  const tags = htmlTags.filter((h) => h.position === 'HTML_STREAM')
  if (tags.length === 0) return
  injector.inject(() => joinHtmlTags(tags), { duringStream: true })
}

function joinHtmlTags(htmlTags: HtmlTag[]): string {
  const htmlFragment = htmlTags.map((h) => resolveHtmlTag(h.htmlTag)).join('')
  return htmlFragment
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

// What's written before `</body>` (else `</html>`, else at the end), with the line breaks of the HTML around it
function formatAtHtmlEnd(htmlFragment: string, htmlString: string): string {
  const parts = splitAtHtmlEnd(htmlString)
  if (!parts) return '\n' + htmlFragment
  return injectBreakLines(htmlFragment, ...parts)
}

// Where Vike injects at the end of the HTML: before `</body>`, else before `</html>`. Before the last closing tag written
// as the first one is (e.g. not `<!-- </BODY> -->` after `</body>`).
function splitAtHtmlEnd(htmlString: string): null | [string, string] {
  const tagInstance = (htmlString.match(getTagClosing('body')) ?? htmlString.match(getTagClosing('html')))?.[0]
  if (!tagInstance) return null
  const i = htmlString.lastIndexOf(tagInstance)
  return [htmlString.slice(0, i), htmlString.slice(i)]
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
const placeholders: Record<Position, string[]> = {
  HTML_BEGIN: [
    '__VIKE_ASSETS_BEGIN__',
    // Former name, used by BurdaForward https://github.com/vikejs/vike/discussions/2528#discussioncomment-13637156
    '__VITE_PLUGIN_SSR__ASSETS_FIRST__',
  ],
  HTML_END: [
    '__VIKE_ASSETS_END__',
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
