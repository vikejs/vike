export { navigate }
export { reload }
export { prefetch }
export { getPageContextClient }

import { assertWarning } from '../../utils/assert.js'
import type * as exportsClientSide from '../../client/runtime-client-routing/index.js'
import type * as exportsServerSide from './router.js'
import '../assertEnvServer.js'

// `never` to ensure package.json#exports["./client/router"].types points to type defined by the client-side code
const navigate: never = (() => warnNoEffect('navigate')) as never
const reload: never = (() => warnNoEffect('reload')) as never
const prefetch: never = (() => warnNoEffect('prefetch')) as never
const getPageContextClient: never = (() => {
  warn('Calling getPageContextClient() on the server-side always returns null')
  return null
}) as never

function warnNoEffect(caller: string) {
  warn(`Calling ${caller}() on the server-side has no effect`)
}
function warn(msg: string) {
  assertWarning(false, msg, {
    showStackTrace: true,
    onlyOnce: false,
  })
}

// Ensure server-side `vike/client/router` exports stay in sync with client-side exports
type AssertNever<T extends never> = T
// @ts-ignore unused type test
type _test = [
  AssertNever<Exclude<keyof typeof exportsClientSide, keyof typeof exportsServerSide | 'version'>>,
  AssertNever<Exclude<keyof typeof exportsServerSide, keyof typeof exportsClientSide>>,
]
