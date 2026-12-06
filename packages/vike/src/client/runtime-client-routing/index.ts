// TO-DO/next-major-release: move
//   import { navigate, prefetch } from 'vike/client/router'
// to:
//   import { navigate, prefetch } from 'vike'
// Use package.json#exports to make the imports isomorphic.

export { navigate, reload } from './navigate.js'
export { prefetch } from './prefetch.js'
export { getPageContextClient } from './renderPageClient.js'

import { PROJECT_VERSION } from '../../utils/PROJECT_VERSION.js'
import type { PageContextBuiltInClientWithClientRouting } from '../../types/PageContext.js'
import '../assertEnvClient.js'

// TO-DO/next-major-release: remove
/** @deprecated
 * Replace:
 *   ```
 *   import { version } from 'vike/client/router'
 *   ```
 * With:
 *   ```
 *   import { version } from 'vike'
 *   ```
 */
const version = PROJECT_VERSION
export { version }

// TO-DO/next-major-release: remove
/** @deprecated
 * Replace:
 *   ```
 *   import type { PageContextBuiltInClient } from 'vite-plugin/client/router'
 *   ```
 * With:
 *   ```
 *   import type {
 *     PageContextBuiltInClientWithClientRouting as
 *     PageContextBuiltInClient
 *   } from 'vike/types'
 *   ```
 */
type PageContextBuiltInClient<Page = any> = PageContextBuiltInClientWithClientRouting<Page>
export type { PageContextBuiltInClient }
