// Public usage
export { getGlobalContext }
export { getGlobalContextSync }
export { setVirtualFileExportsGlobalEntry }

// Internal usage
export { getGlobalContextClientInternalShared }
export { getGlobalContextClientInternalSharedSync }
export { awaitOnCreateGlobalContextHooks }

import {
  createGlobalContextShared,
  getGlobalContextSyncErrMsg,
} from '../../shared-server-client/createGlobalContextShared.js'
import { getGlobalContextSerializedInHtml } from './getJsonSerializedInHtml.js'
import { assert, assertUsage } from '../../utils/assert.js'
import { checkType } from '../../utils/checkType.js'
import { genPromise } from '../../utils/genPromise.js'
import { getGlobalObject } from '../../utils/getGlobalObject.js'
import { objectAssign } from '../../utils/objectAssign.js'
import '../assertEnvClient.js'

type GlobalContextNotTyped = Record<string, unknown>
const globalObject = getGlobalObject<{
  virtualFileExportsGlobalEntry?: unknown
  globalContext?: GlobalContextNotTyped
  globalContextPromise?: Promise<GlobalContextNotTyped>
  globalContextInitialPromise: Promise<void>
  globalContextInitialPromiseResolve: () => void
}>(
  'getGlobalContextClientInternalShared.ts',
  (() => {
    const { promise: globalContextInitialPromise, resolve: globalContextInitialPromiseResolve } = genPromise()
    return {
      globalContextInitialPromise,
      globalContextInitialPromiseResolve,
    }
  })(),
)

async function getGlobalContextClientInternalShared() {
  // Get
  if (globalObject.globalContextPromise) {
    const globalContext = await globalObject.globalContextPromise
    return globalContext as never
  }

  // Create
  const globalContextPromise = createGlobalContextShared(
    globalObject.virtualFileExportsGlobalEntry,
    globalObject,
    () => {
      const globalContextAddendum = {
        /**
         * Whether the environment is the client-side:
         * - In the browser, the value is `true`.
         * - Upon SSR and pre-rendering, the value is `false`.
         *
         * https://vike.dev/globalContext#isClientSide
         */
        isClientSide: true as const,
        // https://vike.dev/globalContext#devMiddleware
        devMiddleware: null,
      }
      objectAssign(globalContextAddendum, getGlobalContextSerializedInHtml())
      return globalContextAddendum
    },
  )
  globalObject.globalContextPromise = globalContextPromise
  globalObject.globalContextInitialPromiseResolve()
  const globalContext = await globalContextPromise
  assert(globalObject.globalContext === globalContext)

  // Return
  return globalContext
}

// Sync: the +onCreateGlobalContext() hooks may still be running, see awaitOnCreateGlobalContextHooks()
function getGlobalContextClientInternalSharedSync() {
  const { globalContext } = globalObject
  // Set synchronously by setVirtualFileExportsGlobalEntry() which is called when the client runtime starts
  assert(globalContext)
  return globalContext as Awaited<ReturnType<typeof getGlobalContextClientInternalShared>>
}

// Wait until all client-side +onCreateGlobalContext() hooks are done (they can be async)
async function awaitOnCreateGlobalContextHooks() {
  try {
    await getGlobalContextClientInternalShared()
  } catch {
    // Already logged by the `await getGlobalContextClientInternalShared()` of setVirtualFileExportsGlobalEntry()
    // - The caller (renderPageClient() or hydrate() of Server Routing) continues with globalContext as is
  }
}

// Return type `never` because it's the type of the server-side getGlobalContext() that is publicly exposed
type TypeIsNotExported = never
async function getGlobalContext(): Promise<TypeIsNotExported> {
  await globalObject.globalContextInitialPromise
  const globalContext = await globalObject.globalContextPromise
  assert(globalContext)
  checkType<GlobalContextNotTyped>(globalContext)
  return globalContext as TypeIsNotExported
}
function getGlobalContextSync(): TypeIsNotExported {
  const { globalContext } = globalObject
  assertUsage(globalContext, getGlobalContextSyncErrMsg)
  checkType<GlobalContextNotTyped>(globalContext)
  return globalContext as TypeIsNotExported
}

async function setVirtualFileExportsGlobalEntry(virtualFileExportsGlobalEntry: unknown) {
  // HMR => virtualFileExportsGlobalEntry differ
  if (globalObject.virtualFileExportsGlobalEntry !== virtualFileExportsGlobalEntry) {
    delete globalObject.globalContextPromise
    globalObject.virtualFileExportsGlobalEntry = virtualFileExportsGlobalEntry
    // Eagerly call +onCreateGlobalContext() hooks
    try {
      await getGlobalContextClientInternalShared()
    } catch (err) {
      // createGlobalContextShared() rejected, e.g. because a +onCreateGlobalContext() hook threw an error
      // - We log the error here, once: awaitOnCreateGlobalContextHooks() swallows it
      console.error(err)
    }
  }
}
