export { parseVirtualFileExportsGlobalEntry }
export { parseGlobalEntryPageConfigs }
export type { EnvironmentEntry }

// TO-DO/next-major-release: remove all assertions.

import { assert } from '../../utils/assert.js'
import { hasProp } from '../../utils/hasProp.js'
import { isArray } from '../../utils/isArray.js'
import { isObject } from '../../utils/isObject.js'
import { objectMap } from '../../utils/objectMap.js'
import type { PageConfigRuntime, PageConfigGlobalRuntime } from '../../types/PageConfig.js'
import { parsePageConfigsSerialized } from '../page-configs/serialize/parsePageConfigsSerialized.js'
import type {
  PageConfigGlobalRuntimeSerialized,
  PageConfigRuntimeSerialized,
} from '../page-configs/serialize/PageConfigSerialized.js'
import { assertVirtualFileExports } from '../assertVirtualFileExports.js'

function parseVirtualFileExportsGlobalEntry(virtualFileExportsGlobalEntry: unknown): {
  pageConfigs: PageConfigRuntime[]
  pageConfigGlobal: PageConfigGlobalRuntime
  environmentEntries: Record<string, null | EnvironmentEntry>
} {
  assertVirtualFileExports(
    virtualFileExportsGlobalEntry,
    (moduleExports: any) => 'pageConfigsSerialized' in moduleExports,
  )

  const { pageConfigs, pageConfigGlobal } = parseGlobalEntryPageConfigs(virtualFileExportsGlobalEntry)

  // The global entries of the additional environments (e.g. `rsc`)
  // - `null` in development: they're imported with the environment's module runner
  const environmentEntries = hasProp(virtualFileExportsGlobalEntry, 'environmentEntries', 'object')
    ? objectMap(virtualFileExportsGlobalEntry.environmentEntries, (environmentEntry) =>
        environmentEntry === null ? null : parseGlobalEntryPageConfigs(environmentEntry),
      )
    : {}

  return { pageConfigs, pageConfigGlobal, environmentEntries }
}

type EnvironmentEntry = ReturnType<typeof parseGlobalEntryPageConfigs>
function parseGlobalEntryPageConfigs(virtualFileExportsGlobalEntry: unknown) {
  assert(hasProp(virtualFileExportsGlobalEntry, 'pageConfigsSerialized'))
  assert(hasProp(virtualFileExportsGlobalEntry, 'pageConfigGlobalSerialized'))
  const { pageConfigsSerialized, pageConfigGlobalSerialized } = virtualFileExportsGlobalEntry
  assertPageConfigsSerialized(pageConfigsSerialized)
  assertPageConfigGlobalSerialized(pageConfigGlobalSerialized)
  return parsePageConfigsSerialized(pageConfigsSerialized, pageConfigGlobalSerialized)
}

function assertPageConfigsSerialized(
  pageConfigsSerialized: unknown,
): asserts pageConfigsSerialized is PageConfigRuntimeSerialized[] {
  assert(isArray(pageConfigsSerialized))
  pageConfigsSerialized.forEach((pageConfigSerialized) => {
    assert(isObject(pageConfigSerialized))
    assert(hasProp(pageConfigSerialized, 'pageId', 'string'))
    assert(hasProp(pageConfigSerialized, 'routeFilesystem'))
    assert(hasProp(pageConfigSerialized, 'configValuesSerialized'))
  })
}

function assertPageConfigGlobalSerialized(
  pageConfigGlobalSerialized: unknown,
): asserts pageConfigGlobalSerialized is PageConfigGlobalRuntimeSerialized {
  assert(hasProp(pageConfigGlobalSerialized, 'configValuesSerialized'))
}
