export { retrievePageAssetsProd }

import { assert } from '../../../../utils/assert.js'
import type { AssetsManifest } from '../../../../types/AssetsManifest.js'
import { getManifestEntry } from './getManifestEntry.js'
import type { ClientDependency } from '../../../../shared-server-client/getPageFiles/analyzePageClientSide/ClientDependency.js'
import '../../../assertEnvServer.js'

function retrievePageAssetsProd(
  assetsManifest: AssetsManifest,
  clientDependencies: ClientDependency[],
  clientEntries: string[],
) {
  const clientEntriesSrc = clientEntries.map((clientEntry) => getClientEntrySrcProd(clientEntry, assetsManifest))
  const assetUrls = getAssetsUrl(clientDependencies, assetsManifest)
  return { clientEntriesSrc, assetUrls }
}
function getClientEntrySrcProd(clientEntry: string, assetsManifest: AssetsManifest): string {
  const { manifestEntry } = getManifestEntry(clientEntry, assetsManifest)
  assert(manifestEntry.isEntry || manifestEntry.isDynamicEntry || clientEntry.endsWith('.css'), { clientEntry })
  let { file } = manifestEntry
  assert(!file.startsWith('/'))
  return '/' + file
}

function getAssetsUrl(clientDependencies: ClientDependency[], assetsManifest: AssetsManifest): string[] {
  let assetUrls = new Set<string>()
  assert(assetsManifest)
  const visistedAssets = new Set<string>()
  clientDependencies.forEach(({ id, onlyAssets, eagerlyImported }) => {
    if (eagerlyImported) return // Eagerly imported assets aren't imported with import() and therefore don't create a new Rollup entry and aren't listed in the manifest file

    const { manifestKey } = getManifestEntry(id, assetsManifest)
    collectAssets(manifestKey, assetUrls, visistedAssets, assetsManifest, onlyAssets)
  })

  collectSingleStyle(assetUrls, assetsManifest)

  return Array.from(assetUrls)
}

function collectAssets(
  manifestKey: string,
  assetUrls: Set<string>,
  visistedAssets: Set<string>,
  assetsManifest: AssetsManifest,
  onlyCollectStaticAssets: boolean,
): void {
  if (visistedAssets.has(manifestKey)) return
  visistedAssets.add(manifestKey)

  const manifestEntry = assetsManifest[manifestKey]
  assert(manifestEntry, { manifestKey })
  const { file } = manifestEntry
  if (!onlyCollectStaticAssets) {
    assetUrls.add(`/${file}`)
  }

  const { imports = [], assets = [], css = [] } = manifestEntry

  for (const manifestKey of imports) {
    const importManifestEntry = assetsManifest[manifestKey]
    assert(importManifestEntry)
    collectAssets(manifestKey, assetUrls, visistedAssets, assetsManifest, onlyCollectStaticAssets)
  }

  for (const cssAsset of css) {
    assetUrls.add(`/${cssAsset}`)
  }
  for (const asset of assets) {
    assetUrls.add(`/${asset}`)
  }
}

// Support `config.build.cssCodeSplit: false`, see https://github.com/vikejs/vike/issues/644
function collectSingleStyle(assetUrls: Set<string>, assetsManifest: AssetsManifest) {
  const style = assetsManifest['style.css']
  if (style && Object.values(assetsManifest).filter((asset) => asset.file.endsWith('.css')).length === 1) {
    assetUrls.add(`/${style.file}`)
  }
}
