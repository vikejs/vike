export { hasCloudflarePlugin }

import type { ResolvedConfig } from 'vite'
import '../assertEnvVite.js'

/** Whether the user added `@cloudflare/vite-plugin` */
function hasCloudflarePlugin(config: ResolvedConfig): boolean {
  // It returns several Vite plugins: `vite-plugin-cloudflare`, `vite-plugin-cloudflare:dev`, ...
  return config.plugins.some((p) => p.name.startsWith('vite-plugin-cloudflare'))
}
