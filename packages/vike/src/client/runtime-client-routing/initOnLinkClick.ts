export { initOnLinkClick }

import { isLinkIgnored, isHrefCurrentUrl, isLinkSkipped } from './isLinkSkipped.js'
import { renderPageClient } from './renderPageClient.js'
import { scrollToHashOrTop, type ScrollTarget } from './setScrollPosition.js'
import { assert } from '../../utils/assert.js'
import '../assertEnvClient.js'

function initOnLinkClick() {
  document.addEventListener('click', onLinkClick)
}
async function onLinkClick(ev: MouseEvent) {
  if (ev.defaultPrevented || !isNormalLeftClick(ev)) return

  const linkTag = findLinkTag(ev.target as HTMLElement)
  if (!linkTag) return

  const href = linkTag.getAttribute('href')
  if (href === null) return

  if (isLinkIgnored(linkTag)) return

  // Workaround for Firefox bug: clicking on a hash link that doesn't change the current URL causes Firefox to erroneously set `window.history.state = null` without firing any signal that we can detect.
  // - https://github.com/vikejs/vike/issues/1962
  // - https://github.com/sveltejs/kit/issues/8725
  const hashIndex = href.indexOf('#')
  if (hashIndex !== -1 && isHrefCurrentUrl(href)) {
    // Prevent Firefox from setting `window.history.state` to `null`
    ev.preventDefault()
    // Replicate the browser's native behavior
    scrollToHashOrTop(href.slice(hashIndex + 1))
    return
  }

  if (isLinkSkipped(linkTag)) return

  let scrollTarget: ScrollTarget
  {
    const v = linkTag.getAttribute('keep-scroll-position')
    if (v !== null) scrollTarget = { preserveScroll: v === 'false' ? false : true }
  }
  let isSync = true
  let isLinkInterceptionSkipped = false
  const renderPromise = renderPageClient({
    isClientSideNavigation: true,
    isTriggeredByUserAction: true,
    scrollTarget,
    urlOriginal: href,
    skipLinkInterception: () => {
      // Whether to call ev.preventDefault() can only be decided synchronously
      assert(isSync)
      isLinkInterceptionSkipped = true
    },
  })
  isSync = false
  if (!isLinkInterceptionSkipped) ev.preventDefault()
  await renderPromise
}

function isNormalLeftClick(ev: MouseEvent): boolean {
  return ev.button === 0 && !ev.ctrlKey && !ev.shiftKey && !ev.altKey && !ev.metaKey
}

function findLinkTag(target: HTMLElement): null | HTMLElement {
  while (target.tagName !== 'A') {
    const { parentNode } = target
    if (!parentNode) {
      return null
    }
    target = parentNode as HTMLElement
  }
  return target
}
