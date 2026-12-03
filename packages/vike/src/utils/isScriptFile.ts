export { isScriptFile }
export { isPlainScriptFile }
export { isPlainJavaScriptFile }
export { scriptFileExtensionList }

// We can't use a RegExp: the list is used to create glob patterns, see crawlFiles()
// We need this to be an allowlist: a pattern such as `*([a-zA-Z0-9]` doesn't work.
//  - Because of ReScript: `.res` are ReScript source files which need to be ignored. (The ReScript compiler generates `.js` files alongside `.res` files.)

// prettier-ignore
// biome-ignore format:
const extJs = [
  'js',
  'cjs',
  'mjs',
] as const
// prettier-ignore
// biome-ignore format:
const extTs = [
  'ts',
  'cts',
  'mts',
] as const
const extJsOrTs = [...extJs, ...extTs] as const

// prettier-ignore
// biome-ignore format:
const extJsx = [
  'jsx',
  'cjsx',
  'mjsx',
] as const
// prettier-ignore
// biome-ignore format:
const extTsx = [
  'tsx',
  'ctsx',
  'mtsx'
] as const
const extJsxOrTsx = [...extJsx, ...extTsx] as const

// prettier-ignore
// biome-ignore format:
const extTemplates = [
  'vue',
  'svelte',
  'marko',
  'md',
  'mdx'
] as const

const scriptFileExtensionList = [...extJsOrTs, ...extJsxOrTsx, ...extTemplates] as const

function isScriptFile(filePath: string): boolean {
  return scriptFileExtensionList.some((ext) => filePath.endsWith('.' + ext))
}

function isPlainScriptFile(filePath: string) {
  return extJsOrTs.some((ext) => filePath.endsWith('.' + ext))
}

function isPlainJavaScriptFile(filePath: string) {
  return extJs.some((ext) => filePath.endsWith('.' + ext))
}
