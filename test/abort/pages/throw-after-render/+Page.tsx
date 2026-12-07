export default Page

import React, { useEffect, useState } from 'react'
import { redirect, render } from 'vike/abort'
import { handleErrorExternal, navigate } from 'vike/client/router'
import { Counter } from '../index/Counter'
import { usePageContext } from '../../renderer/usePageContext'
import type { PageContextClient } from '../../renderer/types'

let actionStartedAt: number // When the action started, like a call to the server

function Page() {
  const pageContext = usePageContext()
  const [shouldThrow, setShouldThrow] = useState(false)
  useEffect(() => {
    if (location.search === '?abort-signal-error') {
      // Like `fetch(url, { signal: pageContext.abortSignal })`: it rejects once the error page of the error below replaces the page, and the page hands over that rejection
      new Promise((_, reject) => {
        pageContext.abortSignal.addEventListener('abort', () => reject(pageContext.abortSignal.reason))
      }).catch((err) => handleErrorExternal(err, { pageContext: pageContext as PageContextClient }))
      setTimeout(() => setShouldThrow(true), 100)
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
        id="navigate-and-redirect"
        onClick={() => {
          navigate('/about')
          handleErrorExternal(redirect('/'), { pageContext: pageContext as PageContextClient })
        }}
      >
        Navigate, then hand over redirect() with the pageContext of this page
      </button>
      <button
        id="two-redirects"
        onClick={() => {
          handleErrorExternal(redirect('/'), { pageContext: pageContext as PageContextClient })
          // In between, the value of an action that started before this page rendered
          handleErrorExternal(new Error('Value of an older action'), { userActionTimestamp: 0 })
          handleErrorExternal(redirect('/about'), { pageContext: pageContext as PageContextClient })
        }}
      >
        Hand over two redirect() with the pageContext of this page
      </button>
      <button id="action-start" onClick={() => (actionStartedAt = performance.now())}>
        Start an action
      </button>
      <button
        id="action-redirect"
        onClick={() =>
          handleErrorExternal(redirect('/'), {
            pageContext: pageContext as PageContextClient,
            userActionTimestamp: actionStartedAt,
          })
        }
      >
        The action hands over redirect()
      </button>
      <Counter />
    </>
  )
}

function getThrown() {
  if (location.search === '?render-url') return render('/does-not-exist')
  return new Error('Thrown after render')
}
