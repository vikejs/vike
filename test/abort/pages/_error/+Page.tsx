export default Page

import React, { useEffect, useState } from 'react'
import { redirect } from 'vike/abort'
import { handleErrorExternal } from 'vike/client/router'
import { usePageContext } from '../../renderer/usePageContext'
import { assert } from '../../utils/assert'
import { Counter } from '../index/Counter'
import type { PageContextClient } from '../../renderer/types'

function Page() {
  const pageContext = usePageContext()
  const [shouldThrow, setShouldThrow] = useState(false)
  useEffect(() => {
    // The error page throws after it rendered
    if (location.search === '?error-page-throws') setTimeout(() => setShouldThrow(true), 100)
  }, [])
  if (shouldThrow) throw new Error('Thrown by the error page')
  assert(Array.isArray(pageContext.pageContextsAborted))
  assert(pageContext.isErrorPage === true)

  // throw render()
  if (pageContext.abortReason) {
    const { length } = pageContext.pageContextsAborted
    if (pageContext.isHydration) {
      // The aborted pageContext isn't available since it was created on the server-side, see https://vike.dev/pageContext#pageContextsAborted
      assert(length === 0)
    } else {
      assert(length > 0)
    }
  }

  let { is404, abortReason, abortStatusCode, errorDescription } = pageContext
  if (!abortReason) {
    abortReason = errorDescription ?? (is404 ? 'Page not found.' : 'Something went wrong.')
  }
  return (
    <Center>
      <div>
        <h1>{abortStatusCode}</h1>
        <p style={{ fontSize: '1.3em' }}>{abortReason}</p>
        <p id="data">{JSON.stringify(pageContext.data)}</p>
        <Counter />
        <button
          id="redirect"
          onClick={() => handleErrorExternal(redirect('/'), { pageContext: pageContext as PageContextClient })}
        >
          Hand over redirect()
        </button>
      </div>
    </Center>
  )
}

function Center({ style, ...props }: any) {
  return (
    <div
      style={{
        height: 'calc(100vh - 100px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        ...style,
      }}
      {...props}
    ></div>
  )
}
