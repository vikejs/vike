export { hasCloudflarePlugin }

import type { ResolvedConfig } from 'vite'
import '../assertEnvVite.js'

/** Whether the user added `@cloudflare/vite-plugin`: it runs `$ vike preview` and deploys the server build. */
function hasCloudflarePlugin(config: ResolvedConfig): boolean {
  return config.plugins.some((p) => p.name.startsWith('vite-plugin-cloudflare'))
}
