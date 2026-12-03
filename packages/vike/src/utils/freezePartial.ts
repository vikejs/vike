export { freezePartial }

// Unit tests at ./freezePartial.spec.ts

import pc from '@brillout/picocolors'
import { assertIsNotBrowser } from './assertIsNotBrowser.js'
import { hasOwnProperty } from './hasOwnProperty.js'
assertIsNotBrowser()

function freezePartial(obj: Record<string, unknown>, allowList: Record<string, (val: unknown) => boolean>) {
  Object.entries(obj).forEach(([key, val]) => {
    Object.defineProperty(obj, key, {
      get() {
        return val
      },
      set(newVal: unknown) {
        // Not `key in allowList`: it's also true for built-in props, e.g. for a property `toString` it would call `allowList.toString(newVal)` which returns a truthy string, thus allowing any value
        if (hasOwnProperty(allowList, key)) {
          const isAllowed = allowList[key]!(newVal)
          if (isAllowed) {
            val = newVal
            return
          } else {
            throw new Error(`Setting wrong value ${pc.cyan(JSON.stringify(newVal))} for property ${pc.cyan(key)}`)
          }
        }
        throw new Error(`You aren't allowed to mutate property ${pc.cyan(key)}`)
      },
      configurable: false,
      enumerable: true,
    })
  })
  Object.preventExtensions(obj)
}
