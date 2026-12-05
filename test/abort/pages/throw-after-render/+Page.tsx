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
    if (location.search === '?throw-on-leave') {
      // The page throws once a navigation aborts it
      pageContext.abortSignal.addEventListener('abort', () => setShouldThrow(true))
    } else if (location.search === '?hand-over-on-leave') {
      // The page hands over an error, without its pageContext, and a redirect() once a navigation aborts it
      pageContext.abortSignal.addEventListener('abort', () => {
        handleErrorExternal(new Error('Thrown after render'))
        handleErrorExternal(redirect('/'))
      })
    } else if (location.search) {
      setTimeout(() => setShouldThrow(true), 100)
    }
  }, [])
  if (shouldThrow) throw getThrown()
  return (
    <>
      <h1>Throw after render</h1>
      <button id="throw" onClick={() => setShouldThrow(true)}>
        Throw
      </button>
      <button
        id="redirect-about"
        onClick={() => handleErrorExternal(redirect('/about'), { pageContext: pageContext as PageContextClient })}
      >
        Hand over redirect() with the pageContext of this page
      </button>
      <button
        id="two-values"
        onClick={() => {
          handleErrorExternal(new Error('First value'))
          handleErrorExternal(new Error('Second value'))
        }}
      >
        Hand over two values
      </button>
      <Counter />
    </>
  )
}

function getThrown() {
  if (location.search === '?render-url') return render('/does-not-exist')
  if (location.search === '?render-about') return render('/about')
  if (location.search === '?render-404') return render(404)
  return new Error('Thrown after render')
}
