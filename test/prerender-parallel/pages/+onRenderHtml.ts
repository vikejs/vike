export { onRenderHtml }

import { dangerouslySkipEscape, escapeInject } from 'vike/server'
import type { PageContextServer } from 'vike/types'

function onRenderHtml(pageContext: PageContextServer) {
  const { locale, data } = pageContext as PageContextServer & { locale: string; data?: { id: string } }
  const text = `${locale}:${data?.id ?? 'index'}`
  return escapeInject`<!DOCTYPE html><html><body>${dangerouslySkipEscape(text)}</body></html>`
}
