export { getOutDirs }
export { resolveOutDir }
export type { OutDirs }

import type { UserConfig, ResolvedConfig } from 'vite'
import path from 'node:path'
import pc from '@brillout/picocolors'
import { createDebug } from '../../../utils/debug.js'
import { pathJoin, toPosixPath } from '../../../utils/path.js'
import { assert, assertUsage } from '../../../utils/assert.js'
import { assertPosixPath } from '../../../utils/path.js'
import { isViteServerSide_viteEnvOptional, type ViteEnv } from './isViteServerSide.js'
import '../assertEnvVite.js'
const debug = createDebug('vike:outDir')

type OutDirs = {
  /** Absolute path to `outDir` */
  outDirRoot: string
  /** Absolute path to `${outDir}/client` */
  outDirClient: string
  /** Absolute path to `${outDir}/server` */
  outDirServer: string
}

function getOutDirs(configGlobal: ResolvedConfig, viteEnv: ViteEnv | undefined): OutDirs {
  debug('getOutDirs()', new Error().stack)

  const outDirsOverridden = getOutDirsOverridden(configGlobal)
  if (outDirsOverridden) return outDirsOverridden

  const outDir = getOutDirFromResolvedConfig(configGlobal, viteEnv)
  assertOutDirResolved(outDir, configGlobal, viteEnv)

  const outDirs = getOutDirsAll(outDir, configGlobal.root)
  assertNormalization(outDirs.outDirRoot)
  assertNormalization(outDirs.outDirClient)
  assertNormalization(outDirs.outDirServer)

  return outDirs
}

/** `@cloudflare/vite-plugin` 2.x overrides our `dist/{client,server}/` with `.cloudflare/output/v1/workers/<name>/{assets,bundle}/` */
function getOutDirsOverridden({ command, environments }: ResolvedConfig): OutDirs | undefined {
  if (command !== 'build') return
  const outDirClient = normalizeOutDir(environments.client!.build.outDir)
  const outDirServer = normalizeOutDir(environments.ssr!.build.outDir)
  if (outDirClient.endsWith('/client')) return
  return addTrailingSlashes({ outDirRoot: path.posix.dirname(outDirClient), outDirClient, outDirServer })
}

/** Appends `client/` or `server/` to `config.build.outDir` */
function resolveOutDir(config: UserConfig, isServerSide: boolean): string {
  debug('resolveOutDir()')
  const outDir = getOutDirFromViteUserConfig(config) || 'dist'
  debug('outDir', outDir)

  const { outDirClient, outDirServer } = getOutDirsAll(outDir)
  if (isServerSide) {
    debug('outDirServer', 'outDirServer')
    return outDirServer
  } else {
    debug('outDirClient', 'outDirClient')
    return outDirClient
  }
}

function determineOutDirs(outDirRoot: string) {
  assertPosixPath(outDirRoot)
  assert(isOutDirRoot(outDirRoot))
  const outDirClient = pathJoin(outDirRoot, 'client')
  const outDirServer = pathJoin(outDirRoot, 'server')
  assertIsNotOutDirRoot(outDirClient)
  assertIsNotOutDirRoot(outDirServer)
  return { outDirClient, outDirServer }
}

function getOutDirsAll(outDir: string, root?: string) {
  let outDirRoot: string
  {
    if (isOutDirRoot(outDir)) {
      outDirRoot = outDir
    } else {
      assert(outDir.endsWith('/server') || outDir.endsWith('/client'))
      assert('/client'.length === '/server'.length)
      outDirRoot = outDir.slice(0, -1 * '/client'.length)
    }
  }
  debug('outDirRoot', outDirRoot)
  let outDirs: OutDirs
  if (root) {
    outDirs = getOutDirsAllFromRootNormalized(outDirRoot, root)
  } else {
    outDirs = getOutDirsAllFromRoot(outDirRoot)
  }
  debug('outDirs', outDirs)

  return outDirs
}
function getOutDirsAllFromRoot(outDirRoot: string) {
  let { outDirClient, outDirServer } = determineOutDirs(outDirRoot)
  return { outDirRoot, outDirClient, outDirServer }
}
function getOutDirsAllFromRootNormalized(outDirRoot: string, root: string): OutDirs {
  if (root && !outDirIsAbsolutePath(outDirRoot)) {
    assertPosixPath(outDirRoot)
    assertPosixPath(root)
    outDirRoot = pathJoin(root, outDirRoot)
  }

  return addTrailingSlashes({ outDirRoot, ...determineOutDirs(outDirRoot) })
}
function addTrailingSlashes({ outDirRoot, outDirClient, outDirServer }: OutDirs): OutDirs {
  if (!outDirRoot.endsWith('/')) outDirRoot = outDirRoot + '/'
  if (!outDirClient.endsWith('/')) outDirClient = outDirClient + '/'
  if (!outDirServer.endsWith('/')) outDirServer = outDirServer + '/'

  assertNormalization(outDirRoot)
  assertNormalization(outDirClient)
  assertNormalization(outDirServer)

  return { outDirRoot, outDirClient, outDirServer }
}
function assertNormalization(outDirAny: string) {
  assertPosixPath(outDirAny)
  assert(outDirIsAbsolutePath(outDirAny), outDirAny)
  assert(outDirAny.endsWith('/'), outDirAny)
  assert(!outDirAny.endsWith('//'), outDirAny)
}

function isOutDirRoot(outDirRot: string) {
  const p = outDirRot.split('/').filter(Boolean)
  const lastDir = p[p.length - 1]
  return lastDir !== 'client' && lastDir !== 'server'
}
function assertIsNotOutDirRoot(outDir: string) {
  assert(outDir.endsWith('/client') || outDir.endsWith('/server'))
}

/** Assert that `outDir` ends with the correct directory `/server` or `/client` */
function assertOutDirResolved(outDir: string, configGlobal: UserConfig | ResolvedConfig, viteEnv: ViteEnv | undefined) {
  assertPosixPath(outDir)
  if (isOutDirRoot(outDir)) return
  assert(outDir.endsWith('/client') || outDir.endsWith('/server')) // we normalized outDir

  assert('/client'.length === '/server'.length)
  const outDirCorrected = outDir.slice(0, -1 * '/client'.length)
  const wrongUsage = `You've set Vite's config.build.outDir to ${pc.cyan(outDir)} but you should set it to ${pc.cyan(
    outDirCorrected,
  )} instead.`

  const isServerSide = isViteServerSide_viteEnvOptional(configGlobal, viteEnv)
  if (isServerSide) {
    assertUsage(outDir.endsWith('/server'), wrongUsage)
  } else {
    assertUsage(outDir.endsWith('/client'), wrongUsage)
  }
}

function getOutDirFromViteUserConfig(config: UserConfig | ResolvedConfig): string | undefined {
  let outDir = config.build?.outDir
  if (outDir === undefined) return undefined
  outDir = normalizeOutDir(outDir)
  return outDir
}
function getOutDirFromResolvedConfig(config: ResolvedConfig, viteEnv: ViteEnv | undefined): string {
  let outDir = viteEnv?.config.build?.outDir ?? config.build.outDir
  assert(outDir)
  outDir = normalizeOutDir(outDir)
  return outDir
}
function normalizeOutDir(outDir: string): string {
  outDir = toPosixPath(outDir)
  outDir = outDir.replace(/\/+$/, '') // remove trailing slashes
  return outDir
}

function outDirIsAbsolutePath(outDir: string) {
  // There doesn't seem to be a better alternative to determine whether `outDir` is an absolute path
  //  - Very unlikely that `outDir`'s first dir matches the filesystem's first dir
  //    - Although more likely to happen with Docker
  return getFirstDir(outDir) === getFirstDir(process.cwd())
}
function getFirstDir(p: string) {
  const firstDir = p.split(/\/|\\/).filter(Boolean)[0]
  return firstDir
}
