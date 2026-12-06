export { navigate }
export { reload }
export { handleErrorExternal }
export { prefetch }
export { getPageContextClient }

import { assertWarning } from '../../utils/assert.js'
import type * as exportsClientSide from '../../client/runtime-client-routing/index.js'
import type * as exportsServerSide from './router.js'
import '../assertEnvServer.js'

// `never` to ensure package.json#exports["./client/router"].types points to type defined by the client-side code
const navigate: never = (() => warn('navigate')) as never
const reload: never = (() => warn('reload')) as never
const handleErrorExternal: never = (() => warn('handleErrorExternal')) as never
const prefetch: never = (() => warn('prefetch')) as never
const getPageContextClient: never = (() => {
  warn('getPageContextClient', 'always returns null')
  return null
}) as never

function warn(caller: string, reason = 'has no effect') {
  assertWarning(false, `Don't call ${caller}() on the server-side (it ${reason})`, {
    showStackTrace: true,
    onlyOnce: false,
  })
}

// Ensure server-side `vike/client/router` exports stay in sync with client-side exports
type AssertNever<T extends never> = T
// @ts-ignore unused test type
type _test = [
  AssertNever<Exclude<keyof typeof exportsClientSide, keyof typeof exportsServerSide | 'version'>>,
  AssertNever<Exclude<keyof typeof exportsServerSide, keyof typeof exportsClientSide>>,
]
