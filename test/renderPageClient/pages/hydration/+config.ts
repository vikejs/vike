import type { Config } from 'vike/types'

// A navigation that starts while this page is hydrating waits for the hydration to end
export default {
  hydrationCanBeAborted: false,
} satisfies Config
