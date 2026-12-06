import { expect, it } from 'vitest'
import type * as clientRouter from '../../client/runtime-client-routing/index.js'
import * as serverRouter from './router.js'

// `satisfies` ensures the list is in sync with the client-side exports
const clientRouterExports = Object.keys({
  navigate: true,
  reload: true,
  prefetch: true,
  getPageContextClient: true,
  version: true,
} satisfies Record<keyof typeof clientRouter, true>)

it('server-side vike/client/router provides all client-side exports', () => {
  // `import { someExport } from 'vike/client/router'` throws a SyntaxError on the server-side if `someExport` is missing
  expect(Object.keys(serverRouter)).toEqual(expect.arrayContaining(clientRouterExports))
})
