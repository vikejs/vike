export { crawlPlusFiles }
export { isPlusFile }
export { getPlusFileValueConfigName }

import { assert, assertUsage } from '../../../../utils/assert.js'
import { assertFilePathAbsoluteFilesystem } from '../../../../utils/isFilePathAbsoluteFilesystem.js'
import { assertPosixPath } from '../../../../utils/path.js'
import path from 'node:path'
import { isTemporaryBuildFile } from './transpileAndExecuteFile.js'
import '../../assertEnvVite.js'
import { crawlFiles } from '../../../../utils/crawlFiles.js'
import { scriptFileExtensionList } from '../../../../utils/isScriptFile.js'
import { assertIsNotProductionRuntime } from '../../../../utils/assertSetup.js'
import pc from '@brillout/picocolors'
assertIsNotProductionRuntime()

async function crawlPlusFiles(userRootDir: string): Promise<{ filePathAbsoluteUserRootDir: string }[]> {
  assertPosixPath(userRootDir)
  assertFilePathAbsoluteFilesystem(userRootDir)

  let [files] = await Promise.all([
    crawlFiles({
      filePattern: '**/+*',
      fileExtension: scriptFileExtensionList,
      cwd: userRootDir,
      dot: false,
      // Fallback to tinyglobby for users that dynamically generate plus files (and `.gitignore`s them)
      crawler: { git: true, glob: true },
    }),
    assertNoOldDesignFiles(userRootDir),
  ])

  // Filter build files
  files = files.filter((filePath) => !isTemporaryBuildFile(filePath))

  // Normalize
  const plusFiles = files.map((filePath) => {
    // Both `$ git-ls files` and tinyglobby return posix paths
    assertPosixPath(filePath)
    assert(!filePath.startsWith(userRootDir))
    const filePathAbsoluteUserRootDir = path.posix.join('/', filePath)
    assert(isPlusFile(filePathAbsoluteUserRootDir))
    return { filePathAbsoluteUserRootDir }
  })

  return plusFiles
}

// The 0.4 design (`.page.js` files) was removed in favor of the V1 design (`+` files)
async function assertNoOldDesignFiles(userRootDir: string): Promise<void> {
  const files = await crawlFiles({
    filePattern: '**/*',
    fileExtension: ['page', 'page.client', 'page.server', 'page.route'].flatMap((suffix) =>
      scriptFileExtensionList.map((ext) => `${suffix}.${ext}`),
    ),
    cwd: userRootDir,
    dot: false,
    // We don't use tinyglobby (unless Git isn't usable): we don't want to crawl the entire directory tree upon every config load
    crawler: { git: true, glob: false },
  })
  if (files.length === 0) return
  assertUsage(
    false,
    [
      `Vike's 0.4 design (${pc.cyan('.page.js')} files) has been removed: migrate to the V1 design (${pc.cyan('+')} files), see ${pc.underline('https://vike.dev/migration/v1-design')}`,
      'The following files use the 0.4 design:',
      ...files.map((filePath) => `  ${path.posix.join('/', filePath)}`),
    ].join('\n'),
  )
}

function isPlusFile(filePath: string): boolean {
  assertPosixPath(filePath)
  if (isTemporaryBuildFile(filePath)) return false
  const fileName = filePath.split('/').pop()!
  return fileName.startsWith('+')
}

function getPlusFileValueConfigName(filePath: string): string | null {
  if (!isPlusFile(filePath)) return null
  const fileName = path.posix.basename(filePath)
  // assertNoUnexpectedPlusSign(filePath, fileName)
  const basename = fileName.split('.')[0]!
  assert(basename.startsWith('+'))
  const configName = basename.slice(1)
  assertUsage(configName !== '', `${filePath} Invalid filename ${fileName}`)
  return configName
}

/* https://github.com/vikejs/vike/issues/1407
function assertNoUnexpectedPlusSign(filePath: string, fileName: string) {
  const dirs = path.posix.dirname(filePath).split('/')
  dirs.forEach((dir, i) => {
    const dirPath = dirs.slice(0, i + 1).join('/')
    assertUsage(
      !dir.includes('+'),
      `Character '+' is a reserved character: remove '+' from the directory name ${dirPath}/`
    )
  })
  assertUsage(
    !fileName.slice(1).includes('+'),
    `Character '+' is only allowed at the beginning of filenames: make sure ${filePath} doesn't contain any '+' in its filename other than its first letter`
  )
}
*/
