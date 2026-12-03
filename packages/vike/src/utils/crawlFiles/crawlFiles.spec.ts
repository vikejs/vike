import { expect, describe, it, assert } from 'vitest'
import path from 'node:path'
import fs from 'node:fs'
// process.env.DEBUG = 'vike:crawl'
const { crawlFiles } = await import('../crawlFiles.js')
const { crawlPlusFiles } = await import('../../node/vite/shared/resolveVikeConfigInternal/crawlPlusFiles.js')
import { scriptFileExtensionList } from '../isScriptFile.js'
import { toPosixPath } from '../path.js'
import { fileURLToPath } from 'node:url'
const __dirname_ = path.dirname(fileURLToPath(import.meta.url))
const cwd = path.join(__dirname_, './test-file-structure')

// Same as crawlPlusFiles()
const plusFiles = { filePattern: '**/+*' as const, fileExtension: scriptFileExtensionList }
// Any other kind of file, e.g. the skills directories of AI agents
const skillFiles = { filePattern: '**/skills/*/SKILL' as const, fileExtension: ['md', 'txt'] }

describe('crawlFiles()', () => {
  it('works', async ({ onTestFinished }) => {
    const { clean } = createFiles([
      'pages/about/+bla.mdx',
      'pages/git-ignored/+bla.mdx',
      'pages/about/+ignored.telefunc.ts',
      'pages/about/+ignored.generated.js',
      'pages/about/+ignored.spec.ts',
      'pages/about/+ignored.test.ts',
      'pages/ejected/+ignored.js',
      'pages/node_modules/+ignored.js',
      'pages/manually/+ignored.js',
      'pages/manually-2/+ignored.js',
    ])
    onTestFinished(() => clean())

    process.env.VIKE_CRAWL = "{ignore:['**/manually/**','**/manually-2/**']}"
    const filesWithGit = await crawl({ ...plusFiles, crawler: { git: true, glob: true } })
    expect(filesWithGit).toMatchInlineSnapshot(`
      [
        "+config.js",
        "pages/+config.js",
        "pages/about/+bla.mdx",
      ]
    `)
    assert(!JSON.stringify(filesWithGit).includes('ignored'))

    process.env.VIKE_CRAWL = "{git:false,ignore:'**/manually/**'}"
    const filesWithGlob = await crawl({ ...plusFiles, crawler: { git: true, glob: true } })
    expect(filesWithGlob).toMatchInlineSnapshot(`
      [
        "+config.js",
        "pages/+config.js",
        "pages/about/+bla.mdx",
        "pages/git-ignored/+bla.mdx",
        "pages/manually-2/+ignored.js",
      ]
    `)
  })

  // The pattern is applied to the results of `$ git ls-files` as well, thus both crawling methods return the same files
  it('crawls any pattern, with Git as well as with tinyglobby', async ({ onTestFinished }) => {
    const { clean } = createFiles([
      'skills/some-skill/SKILL.md',
      'skills/other-skill/SKILL.txt',
      '.dot-dir/skills/some-skill/SKILL.md',
      'some-dir/.other-dot-dir/skills/some-skill/SKILL.md',
      // Matches the pathspec we pass to `$ git ls-files` (whose wildcards also match `/`) but not the pattern
      'skills/some-skill/nested/SKILL.md',
      // Doesn't match the pattern
      'not-skills/some-skill/SKILL.md',
      'skills/some-skill/SKILL.json',
    ])
    onTestFinished(() => clean())

    delete process.env.VIKE_CRAWL
    const filesWithGit = await crawl({ ...skillFiles, dot: true })
    expect(filesWithGit).toMatchInlineSnapshot(`
      [
        ".dot-dir/skills/some-skill/SKILL.md",
        "skills/other-skill/SKILL.txt",
        "skills/some-skill/SKILL.md",
        "some-dir/.other-dot-dir/skills/some-skill/SKILL.md",
      ]
    `)

    process.env.VIKE_CRAWL = '{git:false}'
    const filesWithGlob = await crawl({ ...skillFiles, dot: true })
    expect(filesWithGlob).toEqual(filesWithGit)

    // Dotfiles and dot directories are skipped by default
    delete process.env.VIKE_CRAWL
    const filesWithGitNoDot = await crawl(skillFiles)
    expect(filesWithGitNoDot).toMatchInlineSnapshot(`
      [
        "skills/other-skill/SKILL.txt",
        "skills/some-skill/SKILL.md",
      ]
    `)

    process.env.VIKE_CRAWL = '{git:false}'
    const filesWithGlobNoDot = await crawl(skillFiles)
    expect(filesWithGlobNoDot).toEqual(filesWithGitNoDot)
  })
})

describe('crawlPlusFiles()', () => {
  it('rejects the files of the removed 0.4 design', async ({ onTestFinished }) => {
    const { clean } = createFiles([
      'renderer/_default.page.server.ts',
      'renderer/_default.page.client.jsx',
      'pages/index.page.vue',
      'pages/about/index.page.route.js',
      'pages/git-ignored/index.page.js',
      // Not a 0.4 design file
      'pages/about/index.pages.js',
      'pages/about/index.page.spec.ts',
      'pages/about/index.page.css',
    ])
    onTestFinished(() => clean())

    const userRootDir = toPosixPath(cwd)
    delete process.env.VIKE_CRAWL
    await expect(crawlPlusFiles(userRootDir)).rejects.toThrowErrorMatchingInlineSnapshot(`
      [Error: [vike][Wrong Usage] Vike's 0.4 design (.page.js files) has been removed: migrate to the V1 design (+ files), see https://vike.dev/migration/v1-design
      The following files use the 0.4 design:
        /pages/about/index.page.route.js
        /pages/index.page.vue
        /renderer/_default.page.client.jsx
        /renderer/_default.page.server.ts]
    `)

    // The list of files is the same when not using Git, except for the files ignored by Git
    process.env.VIKE_CRAWL = '{git:false}'
    await expect(crawlPlusFiles(userRootDir)).rejects.toThrowErrorMatchingInlineSnapshot(`
      [Error: [vike][Wrong Usage] Vike's 0.4 design (.page.js files) has been removed: migrate to the V1 design (+ files), see https://vike.dev/migration/v1-design
      The following files use the 0.4 design:
        /pages/about/index.page.route.js
        /pages/git-ignored/index.page.js
        /pages/index.page.vue
        /renderer/_default.page.client.jsx
        /renderer/_default.page.server.ts]
    `)
    delete process.env.VIKE_CRAWL
  })
})

async function crawl(options: {
  filePattern: Parameters<typeof crawlFiles>[0]['filePattern']
  fileExtension: readonly string[]
  dot?: boolean
  crawler?: { git: boolean; glob: boolean }
}) {
  const files = await crawlFiles({ cwd, dot: false, crawler: { git: true, glob: false }, ...options })
  return files.slice().sort()
}

function createFiles(files: string[]) {
  const filePaths = files.map((file) => path.join(cwd, file))

  // Create empty files
  filePaths.forEach((filePath) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, '')
  })

  return {
    clean: () => {
      filePaths.forEach((filePath) => {
        assert(fs.existsSync(filePath))
        fs.unlinkSync(filePath) // Remove filePath
      })
      removeEmptyDirectories(cwd)
    },
  }
}

function removeEmptyDirectories(dirPath: string): void {
  // Read the directory contents
  const files = fs.readdirSync(dirPath)

  // Iterate through the files and subdirectories
  for (const file of files) {
    const fullPath = path.join(dirPath, file)

    // Check if it's a directory
    if (fs.statSync(fullPath).isDirectory()) {
      // Recursively clean up the subdirectory
      removeEmptyDirectories(fullPath)
    }
  }

  // Re-check the directory; remove it if it's now empty
  if (fs.readdirSync(dirPath).length === 0) {
    fs.rmdirSync(dirPath)
  }
}
