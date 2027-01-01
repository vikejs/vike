import type { Config } from 'vike/types'

export default {
  prerender: { parallel: false },
  passToClient: ['locale'],
  meta: {
    Page: { env: { server: true } },
  },
} satisfies Config
