// TO-DO/soon/same-api: use public API internally?
// TO-DO/soon/flat-pageContext: rename definedAt => definedBy
export { resolveGlobalConfigPublic }
export { resolvePageContextConfig }
export { resolveGlobalContextConfig }
export type { PageContextConfig }
export type { PageConfigPublicWithRoute }
export type { GlobalConfigPublic }
export type { Source }
export type { Sources }
export type { From }
export type { ExportsAll }
export type { ConfigEntries }

import type {
  ConfigValues,
  DefinedAtData,
  PageConfigBuildTime,
  PageConfigGlobalBuildTime,
  PageConfigGlobalRuntime,
  PageConfigRuntime,
  PageConfigRuntimeLoaded,
} from '../../types/PageConfig.js'
import { type ConfigDefinedAtOptional, getConfigDefinedAtOptional, getDefinedAtString } from './getConfigDefinedAt.js'
import { getConfigValueFilePathToShowToUser } from './helpers.js'
import { assert } from '../../utils/assert.js'
import type { ConfigResolved } from '../../types/Config/ConfigResolved.js'
import type { Route } from '../../types/Config.js'

// TO-DO/next-major-release: remove
type ExportsAll = Record<
  string,
  {
    exportValue: unknown
    exportSource: string
    filePath: string | null
    /** @deprecated */
    _filePath: string | null
  }[]
>
/** All the config's values (including overridden ones) and where they come from.
 *
 * https://vike.dev/pageContext
 */
type ConfigEntries = Record<
  string,
  {
    configValue: unknown
    configDefinedAt: ConfigDefinedAtOptional
    configDefinedByFile: string | null
  }[]
>
type From = {
  configsStandard: Record<
    string, // configName
    SourceConfigsStandard
  >
  configsCumulative: Record<
    string, // configName
    SourceConfigsCumulative
  >
  configsComputed: Record<
    string, // configName
    SourceConfigsComputed
  >
}

type Source = Record<
  string, // configName
  SourceAny
>
type Sources = Record<
  string, // configName
  SourceAny[]
>
type SourceAny = SourceConfigsStandard | SourceConfigsCumulative | SourceConfigsComputed
/* TO-DO/eventually: https://github.com/vikejs/vike/issues/1268
  | SourceHooks
  | SourceRequest
  | SourceVike
// Defined by user hook
type SourceHooks = {
  type: 'hooks'
  value: unknown
  // Whether the value comes from previously aborted (e.g. `throw render()`) or failed render (e.g. hook throwing an error).
  // https://github.com/vikejs/vike/issues/1112
  isFromPreviousRender?: number
  definedAt: string
}
// Defined by renderPage(pageContextInit)
type SourceRequest = {
  type: 'request'
  value: unknown
  definedAt: 'renderPage()'
}
// Defined by Vike (Vike built-ins)
type SourceVike = {
  type: 'vike'
  value: unknown
  definedAt: 'Vike'
}
//*/

type SourceConfigsStandard = {
  type: 'configsStandard'
  value: unknown
  definedAt: string
}
type SourceConfigsCumulative = {
  type: 'configsCumulative'
  definedAt: string
  values: {
    value: unknown
    definedAt: string
  }[]
}
type SourceConfigsComputed = {
  type: 'configsComputed'
  definedAt: 'Vike'
  value: unknown
}

type PageContextConfig = {
  /** The page's configuration values.
   *
   * https://vike.dev/config
   * https://vike.dev/pageContext#config
   */
  config: ConfigResolved

  source: Source
  sources: Sources
  from: From

  // TO-DO/eventually: deprecate every prop below

  /** The page's configuration, including the configs origin and overridden configs.
   *
   * https://vike.dev/config
   */
  configEntries: ConfigEntries

  /** Custom Exports/Hooks.
   *
   * https://vike.dev/exports
   */
  exports: Record<string, unknown>

  /**
   * Same as `pageContext.exports` but cumulative.
   *
   * https://vike.dev/exports
   */
  exportsAll: ExportsAll
}

type WithRoute =
  | {
      route: Route
      isErrorPage?: undefined
    }
  | {
      route?: undefined
      isErrorPage: true
    }
// We explicitly define the return type to avoid the cyclic type dependency: Route => PageContext => PageContextConfig => GlobalConfigPublic => typeof resolveGlobalConfigPublic() => typeof resolveGlobalConfigPage()
type PageConfigPublicWithRoute = ConfigPublic & WithRoute
function resolveGlobalConfigPublicPage(
  pageConfigGlobalValues: ConfigValues,
  pageConfig: PageConfigRuntime | PageConfigBuildTime,
  pageConfigValues: ConfigValues,
): [string, PageConfigPublicWithRoute] {
  const pageConfigPublic_ = resolvePageConfigPublic({ pageConfigGlobalValues, pageConfigValues })
  const pageConfigPublic = getPublicCopy(pageConfigPublic_)
  const page = (() => {
    if (!pageConfig.isErrorPage) {
      const route = pageConfigPublic.config.route ?? pageConfig.routeFilesystem.routeString
      return {
        ...pageConfigPublic,
        route,
      }
    } else {
      return {
        ...pageConfigPublic,
        isErrorPage: true as const,
      }
    }
  })()
  return [pageConfig.pageId, page]
}

type ConfigPublic = ReturnType<typeof getPublicCopy>
function getPublicCopy(configInternal: ReturnType<typeof resolveConfigPublic_V1Design>) {
  const configPublic = {
    config: configInternal.config,
    // TO-DO/soon/flat-pageContext: expose publicly?
    _source: configInternal.source,
    _sources: configInternal.sources,
    _from: configInternal.from,
  }
  return configPublic
}
function resolvePageConfigPublic({
  pageConfigGlobalValues,
  pageConfigValues,
}: { pageConfigGlobalValues: ConfigValues; pageConfigValues: ConfigValues }) {
  const configValues = { ...pageConfigGlobalValues, ...pageConfigValues }
  return resolveConfigPublic_V1Design({ configValues })
}

function resolvePageContextConfig(
  pageConfig: PageConfigRuntimeLoaded | null,
  pageConfigGlobal: PageConfigGlobalRuntime,
): PageContextConfig {
  const config: Record<string, unknown> = {}
  const configEntries: ConfigEntries = {} // TO-DO/next-major-release: remove
  const exportsAll: ExportsAll = {} // TO-DO/next-major-release: remove

  let source: Source
  let sources: Sources
  let from: From
  if (pageConfig) {
    const res = resolvePageConfigPublic({
      pageConfigGlobalValues: pageConfigGlobal.configValues,
      pageConfigValues: pageConfig.configValues,
    })
    source = res.source
    sources = res.sources
    from = res.from
    Object.assign(config, res.config)
    Object.assign(configEntries, res.configEntries)
    Object.assign(exportsAll, res.exportsAll)
  } else {
    source = {}
    sources = {}
    from = {
      configsStandard: {},
      configsCumulative: {},
      configsComputed: {},
    }
  }

  const exports: Record<string, unknown> = {}
  Object.entries(exportsAll).forEach(([exportName, values]) => {
    values.forEach(({ exportValue }) => {
      exports[exportName] = exports[exportName] ?? exportValue
    })
  })

  assert(!('default' in exports))
  assert(!('default' in exportsAll))

  const pageContextAddendum = {
    config: config as any as ConfigResolved,
    from,
    source,
    sources,

    // TO-DO/soon/flat-pageContext: deprecate every prop below
    configEntries,
    exports,
    exportsAll,
  }

  return pageContextAddendum
}

function resolveGlobalContextConfig(pageConfigs: PageConfigRuntime[], pageConfigGlobal: PageConfigGlobalRuntime) {
  const globalContextAddendum = resolveGlobalConfigPublic(pageConfigs, pageConfigGlobal, (c) => c.configValues)
  return globalContextAddendum
}

type GlobalConfigPublic = Omit<ReturnType<typeof resolveGlobalConfigPublic>, '_globalConfigPublic'>
function resolveGlobalConfigPublic<
  PageConfig extends PageConfigRuntime | PageConfigBuildTime,
  PageConfigGlobal extends PageConfigGlobalRuntime | PageConfigGlobalBuildTime,
>(
  pageConfigs: PageConfig[],
  pageConfigGlobal: PageConfigGlobal,
  getConfigValues: (config: PageConfig | PageConfigGlobal, isGlobalConfig?: true) => ConfigValues,
) {
  // global
  const pageConfigGlobalValues = getConfigValues(pageConfigGlobal, true)
  const globalConfigPublicBase_ = resolveConfigPublic_V1Design({ configValues: pageConfigGlobalValues })
  const globalConfigPublicBase = getPublicCopy(globalConfigPublicBase_)

  // pages
  const pages = Object.fromEntries(
    pageConfigs.map((pageConfig) => {
      const pageConfigValues = getConfigValues(pageConfig)
      return resolveGlobalConfigPublicPage(pageConfigGlobalValues, pageConfig, pageConfigValues)
    }),
  )

  const globalConfigPublic = {
    ...globalConfigPublicBase,
    pages,
  }
  return {
    ...globalConfigPublic,
    _globalConfigPublic: globalConfigPublic,
  }
}

// V1 design
function resolveConfigPublic_V1Design(pageConfig: { configValues: ConfigValues }) {
  const config: Record<string, unknown> = {}
  const configEntries: ConfigEntries = {}
  const exportsAll: ExportsAll = {}
  const source: Source = {}
  const sources: Sources = {}
  const from: From = {
    configsStandard: {},
    configsCumulative: {},
    configsComputed: {},
  }

  const addSrc = (src: SourceAny, configName: string) => {
    source[configName] = src
    sources[configName] ??= []
    sources[configName]!.push(src)
  }

  const addLegacy = (configName: string, value: unknown, definedAtData: DefinedAtData) => {
    const configValueFilePathToShowToUser = getConfigValueFilePathToShowToUser(definedAtData)
    const configDefinedAt = getConfigDefinedAtOptional('Config', configName, definedAtData)

    configEntries[configName] = configEntries[configName] ?? []
    configEntries[configName]!.push({
      configValue: value,
      configDefinedAt,
      configDefinedByFile: configValueFilePathToShowToUser,
    })

    // TO-DO/next-major-release: remove
    const exportName = configName
    exportsAll[exportName] = exportsAll[exportName] ?? []
    exportsAll[exportName]!.push({
      exportValue: value,
      exportSource: configDefinedAt,
      filePath: configValueFilePathToShowToUser,
      _filePath: configValueFilePathToShowToUser,
    })
  }

  Object.entries(pageConfig.configValues).forEach(([configName, configValue]) => {
    const { value } = configValue

    config[configName] = config[configName] ?? value

    if (configValue.type === 'standard') {
      const src: SourceConfigsStandard = {
        type: 'configsStandard',
        value: configValue.value,
        definedAt: getDefinedAtString(configValue.definedAtData, configName),
      }
      addSrc(src, configName)
      from.configsStandard[configName] = src
      addLegacy(configName, value, configValue.definedAtData)
    }
    if (configValue.type === 'cumulative') {
      const src: SourceConfigsCumulative = {
        type: 'configsCumulative',
        definedAt: getDefinedAtString(configValue.definedAtData, configName),
        values: configValue.value.map((value, i) => {
          const definedAtFile = configValue.definedAtData[i]
          assert(definedAtFile)
          const definedAt = getDefinedAtString(definedAtFile, configName)
          addLegacy(configName, value, definedAtFile)
          return {
            value,
            definedAt,
          }
        }),
      }
      addSrc(src, configName)
      from.configsCumulative[configName] = src
    }
    if (configValue.type === 'computed') {
      const src: SourceConfigsComputed = {
        type: 'configsComputed',
        definedAt: 'Vike', // Vike currently doesn't support user-land computed configs => computed configs are always defined by Vike => there isn't any file path to show.
        value: configValue.value,
      }
      addSrc(src, configName)
      from.configsComputed[configName] = src
      addLegacy(configName, value, configValue.definedAtData)
    }
  })

  return {
    config: config as any as ConfigResolved,
    configEntries,
    exportsAll,
    source,
    sources,
    from,
  }
}
