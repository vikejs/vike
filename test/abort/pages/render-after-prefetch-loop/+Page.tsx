export default Page

import React from 'react'

function Page() {
  return <p>Upon hydration, the guard() hook executes `throw render('/redirect-back')` which redirects back here.</p>
}
