export { navigate }
export { reload }
export { prefetch }
export { getPageContextClient }
export { version }

import { assertWarning } from '../../utils/assert.js'
import { PROJECT_VERSION } from '../../utils/PROJECT_VERSION.js'
import type * as clientRouter from '../../client/runtime-client-routing/index.js'
import type * as serverRouter from './router.js'
import '../assertEnvServer.js'

// `never` to ensure package.json#exports["./client/router"].types points to type defined by the client-side code
const navigate: never = (() => warnNoEffect('navigate')) as never
const reload: never = (() => warnNoEffect('reload')) as never
const prefetch: never = (() => warnNoEffect('prefetch')) as never
const getPageContextClient: never = (() => {
  warn('Calling getPageContextClient() on the server-side always returns null')
  return null
}) as never
const version: never = PROJECT_VERSION as never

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
  // Missing server-side export (importing it on the server would throw a SyntaxError)
  AssertNever<Exclude<keyof typeof clientRouter, keyof typeof serverRouter>>,
  // Stale server-side export (no longer exported on the client-side)
  AssertNever<Exclude<keyof typeof serverRouter, keyof typeof clientRouter>>,
]
