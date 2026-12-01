export default Page

import React from 'react'
import { Counter } from './Counter'
import { usePageContext } from '../../renderer/usePageContext'

function Page() {
  const pageContext = usePageContext()
  return (
    <>
      <h1>Welcome</h1>
      <output id="isClientSideNavigation">{String(pageContext.isClientSideNavigation)}</output>
      This page is:
      <ul>
        <li>Rendered to HTML.</li>
        <li>
          Interactive. <Counter />
        </li>
      </ul>
    </>
  )
}
