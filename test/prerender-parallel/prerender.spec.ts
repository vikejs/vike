import { readFileSync } from 'node:fs'
import { setTimeout } from 'node:timers/promises'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'
import { build } from 'vike/api'
import { getGlobalContext } from 'vike'

// https://github.com/vikejs/vike/issues/3159
test('prerender.parallel === false => rendered pages are garbage collected', { timeout: 40 * 1000 }, async () => {
  setFlagsFromString('--expose-gc')
  const gc: () => void = runInNewContext('gc')

  const dataRefs: WeakRef<object>[] = []
  let aliveMax = 0
  ;(globalThis as any).onDataCreated = async (data: object) => {
    dataRefs.push(new WeakRef(data))
    // WeakRef targets are kept alive until the end of the current job
    await setTimeout(0)
    gc()
    aliveMax = Math.max(aliveMax, dataRefs.filter((ref) => ref.deref()).length)
  }

  await build({
    viteConfig: { logLevel: 'warn', root: __dirname, configFile: __dirname + '/vite.config.js' },
  })
  expect(dataRefs.length).toBe(20)
  // The page being rendered, and possibly the previous one
  expect(aliveMax).toBeLessThanOrEqual(2)

  // prerenderContext is still usable
  const { prerenderContext } = (await getGlobalContext()) as any
  expect(prerenderContext.pageContexts.length).toBe(22)
  expect(prerenderContext.output.length).toBe(22)
  const file = prerenderContext.output.find((f: any) => f.filePath.endsWith('/client/fr/product/7/index.html'))
  // The file content isn't kept in memory, it's read from the disk
  expect(Object.getOwnPropertyDescriptor(file, 'fileContent')!.get).toBeTypeOf('function')
  expect(file.fileContent).toContain('fr:7')
  file.fileContent = 'overwritten'
  expect(Object.getOwnPropertyDescriptor(file, 'fileContent')).toEqual({
    value: 'overwritten',
    writable: true,
    enumerable: true,
    configurable: true,
  })
  expect(readFileSync(file.filePath, 'utf8')).toContain('fr:7')
  const { pageContext } = file
  expect(pageContext.config.Page).toBe('product')
  expect(pageContext.pageId).toBe('/pages/product')
  expect(pageContext.routeParams).toEqual({ id: '7' })
  expect(pageContext.urlOriginal).toBe('/fr/product/7')
  expect(pageContext.urlPathname).toBe('/product/7')
  expect(prerenderContext.pageContexts.some((p: any) => p.urlOriginal === '/fr/product/7')).toBe(true)
})
