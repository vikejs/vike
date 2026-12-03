export default Page

import React, { useEffect, useState } from 'react'
import { redirect, render } from 'vike/abort'
import { handleErrorExternal } from 'vike/client/router'
import { Counter } from '../index/Counter'
import { usePageContext } from '../../renderer/usePageContext'
import type { PageContextClient } from '../../renderer/types'

function Page() {
  const pageContext = usePageContext()
  const [shouldThrow, setShouldThrow] = useState(false)
  useEffect(() => {
    if (location.search === '?throw-on-leave' || location.search === '?abort-on-leave') {
      // The page throws once a navigation aborts it
      pageContext.abortSignal.addEventListener('abort', () => setShouldThrow(true))
    } else if (location.search === '?hand-over-on-leave' || location.search === '?redirect-on-leave') {
      // The page hands over an error from within the abort event
      const err = location.search === '?redirect-on-leave' ? redirect('/') : new Error('Thrown after render')
      pageContext.abortSignal.addEventListener('abort', () => handleErrorExternal(err))
    } else if (location.search === '?hand-over-once-replaced') {
      // The test hands over an error with the pageContext of this page once a navigation replaced it
      ;(window as any).handOver = () =>
        handleErrorExternal(new Error('Thrown after render'), { pageContext: pageContext as PageContextClient })
    } else if (location.search === '?throw-on-unmount') {
      return () => {
        // React unmounts the page once the next page renders (not when <React.StrictMode> re-runs the effect)
        if (pageContext.abortSignal.aborted) throw new Error('Thrown after render')
      }
    } else if (
      location.search &&
      // The +client.ts file hands over the values of `?two-values` and `?hand-over-during-hydration`
      location.search !== '?two-values' &&
      location.search !== '?hand-over-during-hydration'
    ) {
      setTimeout(() => setShouldThrow(true), 100)
    }
  }, [])
  if (shouldThrow) throw getThrown(pageContext.abortSignal)
  return (
    <>
      <h1>Throw after render</h1>
      <button id="throw" onClick={() => setShouldThrow(true)}>
        Throw
      </button>
      <button id="redirect-self" onClick={() => handleErrorExternal(redirect('/throw-after-render'))}>
        Hand over redirect() to this page
      </button>
      <button
        id="redirect-about"
        onClick={() => handleErrorExternal(redirect('/about'), { pageContext: pageContext as PageContextClient })}
      >
        Hand over redirect() with the pageContext of this page
      </button>
      <button
        id="value-after-error-page"
        onClick={async () => {
          await handleErrorExternal(new Error('First value'))
          // The error page is shown
          await handleErrorExternal(render(404))
          console.log('handleErrorExternal() settled')
        }}
      >
        Hand over a value once the error page is shown
      </button>
      <button
        id="redirect-after-error-page-failed"
        onClick={async () => {
          await handleErrorExternal(new Error('First value')) // The test makes rendering the error page fail
          await handleErrorExternal(redirect('/about'))
        }}
      >
        Hand over redirect() once the error page failed to render
      </button>
      <button
        id="abort-reason-after-error-page-failed"
        onClick={async () => {
          await handleErrorExternal(new Error('First value')) // The test makes rendering the error page fail
          await handleErrorExternal(pageContext.abortSignal.reason) // E.g. what fetch() rejects with when pageContext.abortSignal fires
          console.log('handleErrorExternal() settled')
        }}
      >
        Hand over pageContext.abortSignal.reason once the error page failed to render
      </button>
      <Counter />
    </>
  )
}

function getThrown(abortSignal: AbortSignal) {
  if (location.search === '?abort-on-leave') return abortSignal.reason // E.g. what fetch() rejects with when pageContext.abortSignal fires
  if (location.search === '?render-url') return render('/does-not-exist')
  if (location.search === '?render-about') return render('/about')
  if (location.search === '?redirect-html-only') return redirect('/html-only')
  return new Error('Thrown after render')
}
