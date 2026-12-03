export { getExportNames }
export { getImportStatements }

import { init, parse } from 'es-module-lexer'
import '../assertEnvVite.js'

type ParseResult = ReturnType<typeof parse>
type ImportStatement = ParseResult[0][0]

async function getExportNames(src: string): Promise<{ exportNames: string[] }> {
  const parseResult = await parseEsModule(src)
  const [, exports] = parseResult
  const exportNames = exports.map((e) => e.n)
  return { exportNames }
}

async function getImportStatements(src: string): Promise<ImportStatement[]> {
  const parseResult = await parseEsModule(src)
  const imports = parseResult[0].slice()
  return imports
}

async function parseEsModule(src: string) {
  await init
  return parse(src)
}
