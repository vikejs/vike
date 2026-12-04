export default Page

import React from 'react'
import { Counter } from '../index/Counter'

// `throw abort()` is ignored upon SSR and hydration, see /renderer/+onBeforeRoute.ts
function Page() {
  return (
    <>
      <h1>Abort ignored</h1>
      <Counter />
    </>
  )
}
