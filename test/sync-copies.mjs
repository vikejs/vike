// Replaces each copy with its adapter's example, as of the adapter release the copy depends on

import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import semver from 'semver'

const copies = [
  { dir: 'vike-react', repo: 'vike-react', example: 'full' },
  { dir: 'vike-react-redux', repo: 'vike-react', example: 'redux' },
  { dir: 'vike-react-zustand', repo: 'vike-react', example: 'zustand' },
  { dir: 'vike-vue', repo: 'vike-vue', example: 'full' },
  { dir: 'vike-vue-pinia', repo: 'vike-vue', example: 'vue-pinia' },
  { dir: 'vike-solid', repo: 'vike-solid', example: 'full' },
]

const root = path.join(import.meta.dirname, '..')
const vikeVersion = readJson(path.join(root, 'packages/vike/package.json')).version
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vike-sync-copies-'))

try {
  for (const copy of copies) sync(copy)
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
run('pnpm install')
run(`pnpm exec biome check --write --unsafe ${copies.map(({ dir }) => `test/${dir}`).join(' ')}`)

function sync({ dir, repo, example }) {
  const copyDir = path.join(root, 'test', dir)
  const { dependencies, devDependencies } = readJson(path.join(copyDir, 'package.json'))
  const copyRanges = { ...dependencies, ...devDependencies }
  // The adapter's tag, not the extension's: extensions are released less often, so their tags have older examples
  const tag = `${repo}@${semver.minVersion(copyRanges[repo])}`

  const checkout = path.join(tmp, tag)
  if (!fs.existsSync(checkout)) {
    run(
      `git -c advice.detachedHead=false clone --quiet --depth 1 --branch ${tag} https://github.com/vikejs/${repo} "${checkout}"`,
    )
  }
  fs.rmSync(copyDir, { recursive: true })
  fs.cpSync(path.join(checkout, 'examples', example), copyDir, { recursive: true })

  const pkgPath = path.join(copyDir, 'package.json')
  const pkg = readJson(pkgPath)
  for (const ranges of [pkg.dependencies, pkg.devDependencies]) {
    for (const [name, range] of Object.entries(ranges ?? {})) {
      ranges[name] = pickRange(name, range, copyRanges[name])
    }
  }
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  fs.writeFileSync(path.join(copyDir, '.test-e2e.json'), '{ "ci": { "job": "Extensions" } }\n')
  fs.writeFileSync(
    path.join(copyDir, 'README.md'),
    `Copy of https://github.com/vikejs/${repo}/tree/${tag}/examples/${example}\n\n> [!WARNING]\n> DON'T MODIFY THIS DIRECTORY without also modifying it upstream at https://github.com/vikejs/${repo}/tree/main/examples/${example} — the copies should remain synced.\n\nTo update, run \`pnpm run test:sync-copies\`.\n`,
  )
}

function pickRange(name, range, copyRange) {
  // Pinned so that pnpm links the workspace's `vike`
  if (name === 'vike') return vikeVersion
  if (!copyRange) return range
  if (range.startsWith('workspace:')) return copyRange
  // Keeps the bumps made here since the adapter's release
  return semver.gt(semver.minVersion(range), semver.minVersion(copyRange)) ? range : copyRange
}

function run(command) {
  execSync(command, { cwd: root, stdio: 'inherit' })
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}
