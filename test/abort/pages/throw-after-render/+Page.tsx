export default Page

import React, { useEffect, useState } from 'react'
import { redirect } from 'vike/abort'
import { handleErrorExternal, navigate } from 'vike/client/router'
import { Counter } from '../index/Counter'
import { usePageContext } from '../../renderer/usePageContext'
import type { PageContextClient } from '../../renderer/types'

let actionStartedAt: number // When the action started, like a call to the server

function Page() {
  const pageContext = usePageContext()
  const [shouldThrow, setShouldThrow] = useState(false)
  useEffect(() => {
    if (location.search) setTimeout(() => setShouldThrow(true), 100)
  }, [])
  if (shouldThrow) throw new Error('Thrown after render')
  return (
    <>
      <h1>Throw after render</h1>
      <button
        id="navigate-and-redirect"
        onClick={() => {
          navigate('/about')
          handleErrorExternal(redirect('/'), { pageContext: pageContext as PageContextClient })
        }}
      >
        Navigate, then hand over redirect() with the pageContext of this page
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
