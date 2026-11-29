export default Page

import React from 'react'

function Page() {
  return <p>I'm only shown until hydration since the guard() hook executes `throw redirect()` on the client-side.</p>
}
