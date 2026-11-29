export default Page

import React from 'react'

function Page() {
  return <p>I'm only shown until hydration since the guard() hook executes `throw render()` on the client-side.</p>
}
