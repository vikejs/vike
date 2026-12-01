export default Page

import React from 'react'
import { navigate, prefetch, reload } from 'vike/client/router'
import { Counter } from '../index/Counter'

function Page() {
  return (
    <>
      <h1>Full reload</h1>
      <Counter />
      <button
        type="button"
        id="prefetch"
        onClick={() => prefetch('/about').then(() => ((window as any).prefetchDone = true))}
      >
        prefetch('/about')
      </button>
      <button type="button" id="reload" onClick={() => reload()}>
        reload()
      </button>
      <button type="button" id="navigate" onClick={() => navigate('/full-reload#other')}>
        navigate('/full-reload#other')
      </button>
    </>
  )
}
