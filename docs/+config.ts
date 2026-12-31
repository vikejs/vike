export { config }

import docpress from '@gemstack/docpress/config'
import type { Config } from 'vike/types'

const config = {
  extends: docpress,
} satisfies Config
