export default Page

import React from 'react'
import { Counter } from '../index/Counter'

// Its Route Function calls `throw abort()` during hydration, see ./+route.ts
function Page() {
  return (
    <>
      <h1>Abort hydration</h1>
      <Counter />
    </>
  )
}
