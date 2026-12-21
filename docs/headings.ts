export { headings }
export { headingsDetached }
export { categories }
export type { HeadingsURL }

import {
  iconScroll,
  iconCompass,
  iconGear,
  iconSeedling,
  iconGlobe,
  iconPlug,
  iconMegaphone,
} from '@brillout/docpress' with { type: 'vike:pointer' }
import type {
  HeadingDefinition,
  Config,
  HeadingDetachedDefinition as HeadingDetachedDefinition_,
} from '@brillout/docpress'
type HeadingDetachedDefinition = Omit<HeadingDetachedDefinition_, 'category'> & {
  category: CategoryNames | 'Miscellaneous'
}

type ExtractHeadingUrl<C> = C extends { url: infer N extends string } ? N : C extends string ? C : never
type HeadingsURL = ExtractHeadingUrl<(typeof headings)[number]> | ExtractHeadingUrl<(typeof headingsDetached)[number]>
type ExtractCategoryName<C> = C extends { name: infer N extends string } ? N : C extends string ? C : never
type CategoryNames = ExtractCategoryName<(typeof categories)[number]>

const categories = [
  'Guides',
  'API',
  'Glossary',
  'Deploy',
  'Extensions',
  'Integration',
  'Overview',
  'Get Started',
  'Guides (tools)',
  'Guides (more)',
  'Warnings & Errors',
  'Blog',
  'Migration',
  { name: 'Work-in-progress', hide: true },
  { name: 'Deprecated', hide: true },
] as const satisfies Config['categories']

const headings = [
  {
    level: 1,
    title: 'Overview',
    description: 'What Vike is, why it exists, and how it is funded and extended.',
    titleIcon: iconCompass,
    color: '#e1a524',
  },
  {
    level: 2,
    title: 'Introduction',
    titleDocument: 'Vike',
    url: '/',
  },
  {
    level: 2,
    title: 'Why Vike',
    url: '/why',
  },
  {
    level: 2,
    title: 'FAQ',
    url: '/faq',
  },
  {
    level: 2,
    title: 'Open Source Pricing',
    url: '/pricing',
    pageDesign: {
      hideMenuLeft: true,
    },
  },
  {
    level: 2,
    title: 'Extensions',
    url: '/extensions',
    sectionTitles: ['i18n'],
  },
  //*
  {
    level: 2,
    title: 'Next.js Comparison',
    url: '/nextjs',
  },
  //*/
  {
    level: 2,
    title: 'Team',
    url: '/team',
  },
  {
    level: 1,
    title: 'Get Started',
    description: 'Create a new Vike app, or add Vike to an existing Vite app.',
    titleIcon: iconSeedling,
    color: '#74d717',
  },
  /*
  {
    level: 2,
    title: 'Getting started with Vike',
    url: '/start'
  },
  */
  {
    level: 2,
    title: 'Scaffold new Vike app',
    pageDesign: {
      hideTitle: true,
      hideMenuLeft: true,
      contentMaxWidth: 1200,
      topNavSticky: false,
    },
    url: '/new',
  },
  {
    level: 2,
    title: 'Add SSR/SSG to existing Vite app',
    url: '/add',
    pageDesign: {
      hideMenuLeft: true,
    },
  },
  {
    level: 1,
    title: 'Guides',
    description: 'Data fetching, pre-rendering, routing, i18n, and more.',
    titleIcon: iconScroll,
    color: '#ffd511',
  },
  {
    level: 4,
    title: 'Basics',
  },
  {
    level: 2,
    title: 'Data Fetching',
    url: '/data-fetching',
    sectionTitles: ['Pre-rendering (SSG)'],
  },
  {
    level: 2,
    title: 'Pre-rendering (SSG)',
    url: '/pre-rendering',
    sectionTitles: ['SSG vs SSR', 'Should I pre-render?'],
  },
  {
    level: 2,
    title: 'SSR vs SPA',
    url: '/SSR-vs-SPA',
  },
  {
    level: 2,
    title: '`<head>` tags',
    url: '/head-tags',
    sectionTitles: ['SPA'],
  },
  {
    level: 2,
    title: 'Common Issues',
    url: '/common-issues',
  },
  {
    level: 4,
    title: 'Routing',
  },
  {
    level: 2,
    title: 'Routing',
    url: '/routing',
    sectionTitles: ['Filesystem Routing', '`src/`'],
  },
  {
    level: 2,
    title: 'Base URL',
    url: '/base-url',
  },
  {
    level: 2,
    title: 'Active Links',
    url: '/active-links',
  },
  {
    level: 4,
    title: 'More',
  },
  {
    level: 2,
    title: 'Static Directory (`public/`)',
    url: '/static-directory',
  },
  {
    level: 2,
    title: 'File Environment (`.server.js`, `.client.js`, ...)',
    titleInNav: '`.server.js` / `.client.js` / ...',
    url: '/file-env',
    sectionTitles: ['`.ssr.js`'],
  },
  {
    level: 2,
    title: 'Environment Variables',
    url: '/env',
  },
  {
    level: 2,
    title: 'HTTP Headers',
    url: '/headers',
  },
  {
    level: 2,
    title: 'Internationalization (i18n)',
    url: '/i18n',
  },
  {
    level: 2,
    title: 'Paths Aliases',
    url: '/path-aliases',
  },
  {
    level: 2,
    title: 'Preloading',
    url: '/preloading',
  },
  {
    level: 2,
    title: 'API Routes',
    url: '/api-routes',
  },
  {
    level: 1,
    title: 'Deploy',
    description: 'Self-host, or deploy to Cloudflare, Netlify, Vercel, AWS, or a static host.',
    titleIcon: iconGlobe,
    color: '#2d81f1',
  },
  {
    level: 4,
    title: 'Self-host',
  },
  {
    level: 2,
    title: 'Self-host',
    url: '/self-host',
  },
  {
    level: 2,
    title: 'Docker',
    url: '/docker',
  },
  {
    level: 4,
    title: 'Managed',
  },
  {
    level: 2,
    title: 'Cloudflare',
    url: '/cloudflare',
    sectionTitles: ['Cloudflare APIs'],
  },
  {
    level: 2,
    title: 'Netlify',
    url: '/netlify',
  },
  {
    level: 2,
    title: 'Vercel',
    url: '/vercel',
  },
  {
    level: 2,
    title: 'AWS',
    url: '/aws',
  },
  {
    level: 2,
    title: 'EdgeOne Pages',
    url: '/edgeone-pages',
  },
  {
    level: 2,
    title: 'Managed Hosts',
    titleInNav: '... more',
    url: '/managed-hosts',
  },
  {
    level: 4,
    title: 'Static hosts',
  },
  {
    level: 2,
    title: 'GitHub Pages',
    url: '/github-pages',
  },
  {
    level: 2,
    title: 'Cloudflare Pages',
    url: '/cloudflare-pages',
  },
  {
    level: 2,
    title: 'Static Hosts',
    titleInNav: '... more',
    url: '/static-hosts',
  },
  {
    level: 1,
    title: 'Integration',
    description: 'Authentication, servers, error tracking, CSS-in-JS, state management, and more.',
    titleIcon: iconPlug,
    color: '#616161',
  },
  {
    level: 2,
    title: 'Authentication',
    url: '/auth',
    sectionTitles: ['SSG', '`pageContext.user`'],
  },
  {
    level: 2,
    title: '`+server`',
    titleInNav: 'Server',
    url: '/server',
    sectionTitles: ['`+server: true`', '`+server.js` => `+serverEntry.js`', 'HMR'],
  },
  {
    level: 2,
    title: 'Error Tracking',
    url: '/error-tracking',
  },
  {
    level: 2,
    title: 'CSS-in-JS',
    url: '/css-in-js',
  },
  {
    level: 2,
    title: 'Markdown',
    url: '/markdown',
    sectionTitles: ['With a custom setting (eager)'],
  },
  {
    level: 2,
    title: 'Store (State Management)',
    url: '/store',
  },
  {
    level: 2,
    title: 'GraphQL',
    url: '/graphql',
  },
  {
    level: 2,
    titleInNav: '... more',
    title: 'Integration (more)',
    url: '/integration',
    sectionTitles: ['Non-JavaScript backend'],
  },
  {
    level: 1,
    title: 'API',
    description: 'Config files, settings, hooks, components, and utilities.',
    titleIcon: iconGear,
    color: '#80c1db',
    menuModalFullWidth: true,
  },
  {
    level: 4,
    title: 'Basics',
  },
  {
    level: 2,
    title: '`pageContext`',
    url: '/pageContext',
    sectionTitles: ['`renderPage()`'],
  },
  {
    level: 2,
    title: '`globalContext`',
    url: '/globalContext',
  },
  {
    level: 2,
    title: '`+Page`',
    url: '/Page',
  },
  {
    level: 2,
    title: '`+route`',
    url: '/route',
  },
  {
    level: 2,
    title: '`+Head`',
    url: '/Head',
    sectionTitles: ['Only HTML', 'How to inject raw HTML?'],
  },
  {
    level: 2,
    title: '`+Layout`',
    url: '/Layout',
  },
  {
    level: 2,
    title: '`+Wrapper`',
    url: '/Wrapper',
  },
  {
    level: 2,
    title: 'Config Files',
    url: '/config',
    sectionTitles: ['`+` files', '`.clear.js`', '`.default.js`'],
  },
  {
    level: 2,
    title: 'CLI',
    url: '/cli',
  },
  {
    level: 2,
    title: 'JavaScript API',
    url: '/api',
    sectionTitles: ['`prerender()`'],
  },
  {
    level: 2,
    title: 'Error Page',
    url: '/error-page',
  },
  {
    level: 2,
    title: '`+client.js`',
    url: '/client',
  },
  {
    level: 4,
    title: 'Routing',
  },
  {
    level: 2,
    title: 'Filesystem Routing',
    url: '/filesystem-routing',
  },
  {
    level: 2,
    title: 'Route String',
    url: '/route-string',
  },
  {
    level: 2,
    title: 'Route Function',
    url: '/route-function',
  },
  {
    level: 2,
    title: 'Routing Precedence',
    url: '/routing-precedence',
  },
  {
    level: 4,
    title: 'Hooks',
  },
  {
    level: 2,
    title: '`+data()` hook',
    titleInNav: '`+data()`',
    url: '/data',
    sectionTitles: ['`.client.js`', '`.shared.js`', 'Without `vike-{react,vue,solid}`'],
  },
  {
    level: 2,
    title: '`+guard()` hook',
    titleInNav: '`+guard()`',
    url: '/guard',
  },
  {
    level: 2,
    title: '`+onBeforeRender()` hook',
    titleInNav: '`+onBeforeRender()`',
    url: '/onBeforeRender',
    sectionTitles: ['`onBeforeRender()` + `meta`'],
  },
  {
    level: 2,
    title: '`+onHydrationEnd()` hook',
    titleInNav: '`+onHydrationEnd()`',
    url: '/onHydrationEnd',
  },
  {
    level: 2,
    title: '`+onError()` hook',
    titleInNav: '`+onError()`',
    url: '/onError',
  },
  {
    level: 2,
    title: '`+onHookCall()` hook',
    titleInNav: '`+onHookCall()`',
    url: '/onHookCall',
  },
  {
    level: 2,
    title: '`+onPageTransitionStart()` hook',
    titleInNav: '`+onPageTransitionStart()`',
    url: '/onPageTransitionStart',
  },
  {
    level: 2,
    title: '`+onCreatePageContext()` hook',
    titleInNav: '`+onCreatePageContext()`',
    url: '/onCreatePageContext',
    sectionTitles: ['Use case: store'],
  },
  {
    level: 2,
    title: '`+onCreateGlobalContext()` hook',
    titleInNav: '`+onCreateGlobalContext()`',
    url: '/onCreateGlobalContext',
    sectionTitles: ['Use case: store'],
  },
  {
    level: 2,
    title: '`+onBeforePrerenderStart()` hook',
    titleInNav: '`+onBeforePrerenderStart()`',
    url: '/onBeforePrerenderStart',
  },
  {
    level: 2,
    title: '`+onPrerenderStart()` hook',
    titleInNav: '`+onPrerenderStart()`',
    url: '/onPrerenderStart',
  },
  {
    level: 2,
    title: 'Hooks',
    titleInNav: '... more',
    url: '/hooks',
  },
  {
    level: 4,
    title: 'Utils (server- & client-side)',
  },
  {
    level: 2,
    title: '`useData()`',
    url: '/useData',
    sectionTitles: ['Without `vike-{react,vue,solid}`'],
  },
  {
    level: 2,
    title: '`usePageContext()`',
    url: '/usePageContext',
  },
  {
    level: 2,
    title: '`useConfig()`',
    url: '/useConfig',
    sectionTitles: ['UI components'],
  },
  {
    level: 2,
    title: '`useHydrated()`',
    url: '/useHydrated',
  },
  {
    level: 2,
    title: '`getGlobalContext()`',
    url: '/getGlobalContext',
  },
  {
    level: 2,
    title: '`throw redirect()`',
    url: '/redirect',
  },
  {
    level: 2,
    title: '`throw render()`',
    url: '/render',
  },
  {
    level: 2,
    title: '`<ClientOnly>`',
    url: '/ClientOnly',
  },
  {
    level: 2,
    title: '`modifyUrl()`',
    url: '/modifyUrl',
  },
  {
    level: 4,
    title: 'Utils (client-side)',
  },
  {
    level: 2,
    title: '`navigate()`',
    url: '/navigate',
  },
  {
    level: 2,
    title: '`reload()`',
    url: '/reload',
  },
  {
    level: 2,
    title: '`prefetch()`',
    url: '/prefetch',
  },
  {
    level: 4,
    title: 'Utils (server-side)',
  },
  {
    level: 2,
    title: '`vike(app)`',
    url: '/vike(app)',
  },
  {
    level: 2,
    title: '`escapeInject`',
    url: '/escapeInject',
  },
  {
    level: 2,
    title: '`injectFilter()`',
    url: '/injectFilter',
  },
  {
    level: 4,
    title: 'Settings',
  },
  {
    level: 2,
    title: '`+title`',
    url: '/title',
  },
  {
    level: 2,
    title: '`+description`',
    url: '/description',
  },
  {
    level: 2,
    title: '`+image`',
    url: '/image',
  },
  {
    level: 2,
    title: '`+viewport`',
    url: '/viewport',
  },
  {
    level: 2,
    title: '`+htmlAttributes`',
    url: '/htmlAttributes',
  },
  {
    level: 2,
    title: '`+bodyAttributes`',
    url: '/bodyAttributes',
  },
  {
    level: 2,
    title: '`+rootAttributes`',
    url: '/rootAttributes',
  },
  {
    level: 2,
    title: '`+serverEntry`',
    url: '/serverEntry',
    sectionTitles: ['With(out) `+server.js`', 'Example: Bun', 'Example: WebSockets'],
  },
  {
    level: 2,
    title: '`+ssr`',
    url: '/ssr',
  },
  {
    level: 2,
    title: '`+stream`',
    url: '/stream',
  },
  {
    level: 2,
    title: '`+prerender`',
    url: '/prerender',
    sectionTitles: ['`disableAutoRun`', '`redirects`', '`keepDistServer`'],
  },
  {
    level: 2,
    title: '`+precompress`',
    url: '/precompress',
  },
  {
    level: 2,
    title: '`+redirects`',
    url: '/redirects',
  },
  {
    level: 2,
    title: '`+keepScrollPosition`',
    url: '/keepScrollPosition',
  },
  {
    level: 2,
    title: '`+prefetchStaticAssets`',
    url: '/prefetchStaticAssets',
  },
  {
    level: 2,
    title: '`+hooksTimeout`',
    url: '/hooksTimeout',
  },
  {
    level: 2,
    title: '`+passToClient`',
    url: '/passToClient',
  },
  {
    level: 2,
    title: '`+headersResponse`',
    url: '/headersResponse',
  },
  {
    level: 2,
    title: '`+csp`',
    url: '/csp',
  },
  {
    level: 2,
    title: '`+middleware`',
    url: '/middleware',
  },
  {
    level: 2,
    title: '`+meta`',
    url: '/meta',
    sectionTitles: [
      'Example: `+dataEndpointUrl`',
      'Example: `+sql`',
      'Example: `+title` and `+description`',
      'Example: `+Layout`',
      'Example: modify `+data` env',
    ],
  },
  {
    level: 2,
    title: 'Settings',
    titleInNav: '... more',
    url: '/settings',
    sectionTitles: ['HTML shell'],
  },
  {
    level: 1,
    title: 'Blog',
    description: 'Announcements and monthly releases.',
    titleIcon: iconMegaphone,
    color: '#ff4343',
    menuModalFullWidth: true,
  },
  {
    level: 2,
    title: 'Introducing Universal Deploy (`+server`)',
    url: '/blog/universal-deploy',
  },
  {
    level: 2,
    title: 'Introducing Photon',
    url: '/blog/photon',
    sectionTitles: ['Why Photon?'],
  },
  {
    level: 2,
    title: 'Introducing `globalContext`',
    url: '/blog/globalContext',
  },
  {
    level: 2,
    title: 'Introducing `vike-server`',
    url: '/blog/vike-server',
  },
  {
    level: 2,
    title: 'Why Vite 6 is a groundbreaking release',
    url: '/blog/vite-6',
  },
  {
    level: 2,
    title: 'August Releases',
    url: '/releases/2024-08',
  },
  {
    level: 2,
    title: 'July Releases',
    url: '/releases/2024-07',
  },
  {
    level: 2,
    title: 'June Releases',
    url: '/releases/2024-06',
  },
] as const satisfies HeadingDefinition[]

const headingsDetached = [
  {
    title: 'Docs',
    url: '/docs',
    category: 'Miscellaneous',
    pageDesign: {
      hideTitle: true,
      contentMaxWidth: 1120,
    },
  },
  ...api(),
  ...guides(),
  ...extensions(),
  ...tools(),
  ...migrations(),
  ...misc(),
  ...warningsAndErrors(),
  ...blogDetached(),
  ...getStarted(),
  ...deprecated(),
  ...workInProgress(),
] satisfies HeadingDetachedDefinition[]

function tools() {
  return (
    [
      {
        title: 'Vue Query',
        url: '/vue-query',
      },
      {
        title: 'Vuex',
        url: '/vuex',
      },
      {
        title: 'PullState',
        url: '/pullstate',
      },
      {
        title: 'Panda CSS',
        url: '/panda-css',
      },
      {
        title: 'PM2',
        url: '/PM2',
      },
      {
        title: 'Koa',
        url: '/koa',
      },
      {
        title: 'hapi',
        url: '/hapi',
      },
      {
        title: 'Hattip',
        url: '/hattip',
      },
      {
        title: 'vue-i18n',
        url: '/vue-i18n',
      },
      {
        title: 'Windows Subsystem for Linux (WSL)',
        url: '/wsl',
      },
      {
        title: 'Redux',
        url: '/redux',
      },
      {
        title: 'Pinia',
        url: '/pinia',
      },
      {
        title: 'Effector',
        url: '/effector',
      },
      {
        title: 'Auth.js',
        url: '/Auth.js',
      },
      {
        title: 'Tailwind CSS',
        url: '/tailwind-css',
      },
      {
        title: 'daisyUI',
        url: '/daisyui',
      },
      {
        title: 'Compiled',
        url: '/compiled',
      },
      {
        title: 'Vuetify',
        url: '/vuetify',
      },
      {
        title: 'styled-components',
        url: '/styled-components',
      },
      {
        title: '`styled-jsx`',
        url: '/styled-jsx',
      },
      {
        title: 'MUI',
        url: '/mui',
      },
      {
        title: 'PrimeReact',
        url: '/primereact',
      },
      {
        title: 'NextUI',
        url: '/nextui',
      },
      {
        title: 'Bootstrap',
        url: '/bootstrap',
      },
      {
        title: 'Grommet',
        url: '/grommet',
      },
      {
        title: 'Mantine',
        url: '/mantine',
      },
      {
        title: 'Ant Design',
        url: '/antd',
      },
      {
        title: 'Sass / Less / Stylus',
        url: '/sass',
      },
      {
        title: 'Naive UI',
        url: '/naive-ui',
      },
      {
        title: 'Element Plus',
        url: '/element-plus',
      },
      {
        title: 'Chakra UI',
        url: '/chakra',
      },
      {
        title: 'React',
        url: '/react',
        sectionTitles: ['React Server Components'],
      },
      {
        title: 'Vue',
        url: '/vue',
      },
      {
        title: 'Svelte',
        url: '/svelte',
      },
      {
        title: 'Preact',
        url: '/preact',
      },
      {
        title: 'Solid',
        url: '/solid',
      },
      {
        title: 'Angular',
        url: '/angular',
      },
      {
        title: 'VanJS',
        url: '/vanjs',
      },
      {
        title: 'Express.js',
        url: '/express',
      },
      {
        title: 'Hono',
        url: '/hono',
      },
      {
        title: 'Deno',
        url: '/deno',
      },
      {
        title: 'Fastify',
        url: '/fastify',
      },
      {
        title: 'Nitro',
        url: '/nitro',
      },
      {
        title: 'H3',
        url: '/h3',
      },
      {
        title: 'Ruby on Rails',
        url: '/ruby-on-rails',
      },
      {
        title: 'Firebase',
        url: '/firebase',
      },
      {
        title: 'Nginx',
        url: '/nginx',
      },
      {
        title: 'MDXEditor',
        url: '/MDXEditor',
      },
      {
        title: 'Tauri',
        url: '/tauri',
      },
      {
        title: 'Telefunc (RPC)',
        url: '/telefunc',
      },
      {
        title: 'tRPC',
        url: '/tRPC',
      },
      {
        title: 'TanStack Query',
        url: '/tanstack-query',
      },
      {
        title: 'Apollo (GraphQL)',
        url: '/apollo-graphql',
      },
      {
        title: 'Relay (GraphQL)',
        url: '/relay',
      },
      {
        title: 'urql (GraphQL)',
        url: '/urql',
      },
      {
        title: 'gRPC',
        url: '/grpc',
      },
      {
        title: 'Socket.IO',
        url: '/socket-io',
      },
      {
        title: 'Tool guides & examples',
        url: '/tools',
        sectionTitles: ['CSS-in-JS', 'Internationalization (i18n)'],
      },
      {
        title: 'React Router',
        url: '/react-router',
      },
      {
        title: 'Vue Router',
        url: '/vue-router',
      },
      {
        title: 'TanStack Router',
        url: '/tanstack-router',
      },
      {
        title: 'Vitest',
        url: '/vitest',
      },
      {
        title: 'Storybook',
        url: '/storybook',
      },
      {
        title: 'Lingui',
        url: '/lingui',
      },
      {
        title: 'Payload CMS',
        url: '/payload',
      },
      {
        title: 'Prisma',
        url: '/prisma',
      },
      {
        title: 'AI',
        url: '/ai',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Guides (tools)' as const })) satisfies HeadingDetachedDefinition[]
}

function extensions() {
  return (
    [
      {
        title: '`vike-react`',
        url: '/vike-react',
      },
      {
        title: '`vike-vue`',
        url: '/vike-vue',
      },
      {
        title: '`vike-solid`',
        url: '/vike-solid',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Extensions' as const })) satisfies HeadingDetachedDefinition[]
}

function warningsAndErrors() {
  return (
    [
      {
        title: "❌ Don't define global configs locally",
        url: '/warning/global-config',
      },
      {
        title: "❌ Don't load multiple versions",
        url: '/warning/version-mismatch',
      },
      // Right category? Move it to guide?
      {
        title: '`process.env.NODE_ENV`',
        url: '/NODE_ENV',
      },
      {
        title: '❌ Wrong setup',
        url: '/warning/setup',
      },
      {
        title: "❌ `renderPage()` doesn't run `+middleware`",
        url: '/error/setup-middlewares',
      },
      {
        title: '❌ Runtime code defined in config file',
        url: '/error/runtime-in-config',
      },
      {
        title: '❌ No side exports',
        url: '/no-side-exports',
      },
      {
        title: '⚠️ Using Vike internals',
        url: '/warning/internals',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Warnings & Errors' as const })) satisfies HeadingDetachedDefinition[]
}

function misc() {
  return (
    [
      {
        title: 'Consulting',
        url: '/consulting',
      },
      {
        title: 'UI Frameworks',
        url: '/ui-frameworks',
        category: 'Glossary',
      },
      {
        title: 'Banner',
        url: '/banner',
      },
      {
        title: 'Banner — Cover',
        url: '/banner/cover',
      },
      {
        title: 'Banner — Minimal',
        url: '/banner/minimal',
      },
      {
        title: 'Banner — Vikings',
        url: '/banner/vikings',
      },
      {
        title: 'Banner — Slides',
        url: '/banner/slides',
      },
      {
        title: 'RPC',
        url: '/RPC',
      },
      {
        title: 'SPA',
        url: '/spa',
        category: 'Glossary',
      },
      {
        title: 'Use Cases',
        url: '/use-cases',
        category: 'Overview',
      },
      // TO-DO/soon/osp: move to API
      {
        title: '`+license`',
        url: '/license',
      },
      // TO-DO/soon/osp: move to Overview, or new section Pricing?
      {
        level: 2,
        title: 'Free access',
        url: '/free',
      },
      {
        title: 'Glossary',
        url: '/glossary',
      },
      {
        title: 'Purchase complete',
        url: '/license/success',
        pageDesign: {
          hideTitle: true,
        },
      },
      {
        title: 'Languages',
        url: '/languages',
      },
      {
        title: 'Lazy Transpiling',
        url: '/lazy-transpiling',
        category: 'Glossary',
      },
      {
        title: 'Press Kit',
        url: '/press',
      },
      {
        title: 'Versioning',
        url: '/versioning',
      },
      /*
      {
        title: 'Next.js Comparison',
        url: '/nextjs',
      },
      //*/
    ] as const
  ).map((h) => ({ category: 'Miscellaneous' as const, ...h })) satisfies HeadingDetachedDefinition[]
}

function guides() {
  return (
    [
      {
        title: 'What is SSR and SPA?',
        url: '/what-is-SSR-and-SPA',
        sectionTitles: ['SPA is a misnomer'],
      },
      {
        title: 'Multiple `renderer/`',
        url: '/multiple-renderer',
      },
      {
        title: 'Manipulating `pageContext`',
        url: '/pageContext-manipulation',
      },
      { title: 'What is Hydration?', url: '/hydration' },
      {
        title: 'Client Routing',
        url: '/client-routing',
      },
      {
        title: 'Server Routing',
        url: '/server-routing',
      },
      {
        title: 'Build Your Own Framework',
        url: '/build-your-own-framework',
      },
      {
        title: 'Debug',
        url: '/debug',
      },
      {
        title: 'HTML Streaming',
        url: '/streaming',
      },
      {
        title: '`<head>` tags without `vike-{react,vue,solid}`',
        url: '/head-manual',
      },
      {
        title: 'Eject',
        url: '/eject',
      },
      {
        title: 'Hydration Mismatch',
        url: '/hydration-mismatch',
      },
      {
        title: 'Hints',
        url: '/hints',
      },
      {
        title: 'Broken npm package',
        url: '/broken-npm-package',
      },
      {
        title: 'Deployment synchronization',
        url: '/deploy-sync',
      },
      {
        title: 'Client runtimes conflict',
        url: '/client-runtimes-conflict',
      },
      {
        title: 'Client runtime loaded twice',
        url: '/client-runtime-duplicated',
      },
      {
        title: 'URL Normalization',
        url: '/url-normalization',
      },
      {
        title: 'Abort',
        url: '/abort',
        sectionTitles: ['`throw redirect()` VS `throw render()` VS `navigate()`'],
      },
      {
        title: 'Image Optimizing',
        url: '/img',
      },
      {
        title: 'Server Routing VS Client Routing',
        url: '/server-routing-vs-client-routing',
      },
      {
        title: '`pageContext.json` requests',
        url: '/pageContext.json',
        sectionTitles: ['Avoid `pageContext.json` requests'],
      },
      {
        title: 'Vike extension VS custom integration',
        url: '/extension-vs-custom',
      },
      {
        title: 'Render Modes (SPA, SSR, SSG, HTML-only)',
        url: '/render-modes',
        sectionTitles: ['HTML-only', 'SPA', 'SSR'],
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Guides (more)' as const })) satisfies HeadingDetachedDefinition[]
}

function blogDetached() {
  return (
    [
      {
        title: 'Releases',
        url: '/releases',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Blog' as const })) satisfies HeadingDetachedDefinition[]
}

function getStarted() {
  return (
    [
      {
        title: 'Scaffold new Vike app without extension',
        url: '/new/core',
        pageDesign: {
          hideMenuLeft: true as const,
        },
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Get Started' as const })) satisfies HeadingDetachedDefinition[]
}

function api() {
  return (
    [
      {
        title: '`<Loading>`',
        url: '/Loading',
      },
      {
        title: '`favicon`',
        url: '/favicon',
      },
      {
        title: 'File Structure',
        url: '/file-structure',
      },
      {
        title: '`createDevMiddleware()`',
        url: '/createDevMiddleware',
      },
      {
        title: '`+onRenderHtml()` hook',
        url: '/onRenderHtml',
      },
      {
        title: '`+onRenderClient()` hook',
        url: '/onRenderClient',
      },
      {
        title: '`+onBeforeRoute()` hook',
        url: '/onBeforeRoute',
      },
      {
        title: '`+onData()` hook',
        url: '/onData',
      },
      {
        title: '`hydrationCanBeAborted`',
        url: '/hydrationCanBeAborted',
      },
      {
        title: '`extends`',
        url: '/extends',
      },
      {
        title: '`lang`',
        url: '/lang',
      },
      {
        title: '`+onCreateApp()` hook',
        url: '/onCreateApp',
      },
      {
        title: '`+vue`',
        url: '/vue-setting',
      },
      {
        title: '`+react`',
        url: '/react-setting',
      },
      {
        title: '`+host`',
        url: '/host',
      },
      {
        title: '`+port`',
        url: '/port',
      },
      {
        title: '`+root`',
        url: '/root',
      },
      {
        title: '`+mode`',
        url: '/mode',
      },
      {
        title: '`+force`',
        url: '/force',
      },
      {
        title: '`getPageContext()`',
        url: '/getPageContext',
      },
      {
        title: '`getPageContextClient()`',
        url: '/getPageContextClient',
      },
      {
        title: '`getVikeConfig()`',
        url: '/getVikeConfig',
      },
      {
        title: '`reactStrictMode`',
        url: '/reactStrictMode',
      },
      {
        title: '`+onPageTransitionEnd()` hook',
        url: '/onPageTransitionEnd',
      },
      {
        title: '`+onBeforeRenderClient()` hook',
        url: '/onBeforeRenderClient',
      },
      {
        title: '`+onAfterRenderClient()` hook',
        url: '/onAfterRenderClient',
      },
      {
        title: '`+onBeforeRenderHtml()` hook',
        url: '/onBeforeRenderHtml',
      },
      {
        title: '`+onAfterRenderHtml()` hook',
        url: '/onAfterRenderHtml',
      },
      {
        title: '`+clientRouting`',
        url: '/clientRouting',
      },
      {
        title: '`clientHooks`',
        url: '/clientHooks',
      },
      {
        title: '`require`',
        url: '/require',
      },
      {
        title: '`renderPage()`',
        url: '/renderPage',
        sectionTitles: ['`renderPage()` vs `vike(app)`', 'Without `+serverEntry.js`'],
      },
      {
        title: '`filesystemRoutingRoot`',
        url: '/filesystemRoutingRoot',
      },
      {
        title: '`headHtmlBegin`',
        url: '/headHtmlBegin',
      },
      {
        title: '`headHtmlEnd`',
        url: '/headHtmlEnd',
      },
      {
        title: '`bodyHtmlBegin`',
        url: '/bodyHtmlBegin',
      },
      {
        title: '`bodyHtmlEnd`',
        url: '/bodyHtmlEnd',
      },
      {
        title: '`injectScriptsAt`',
        url: '/injectScriptsAt',
      },
      { title: '`injectAssets()`', url: '/injectAssets' },
      {
        title: 'Vite plugin',
        url: '/vite-plugin',
      },
      {
        title: '`clientOnly()`',
        url: '/clientOnly-helper',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'API' as const })) satisfies HeadingDetachedDefinition[]
}

function workInProgress() {
  return (
    [
      {
        title: 'Getting started with Vike',
        url: '/start',
      },
      {
        title: 'Tour',
        url: '/tour',
      },
      {
        title: 'Vue Tour',
        url: '/vue-tour',
      },
      {
        title: 'React Tour',
        url: '/react-tour',
      },
      { title: 'TypeScript', url: '/typescript' },
    ] as const
  ).map((h) => ({ ...h, category: 'Work-in-progress' as const })) satisfies HeadingDetachedDefinition[]
}

function deprecated() {
  return (
    [
      {
        title: '`+photon`',
        url: '/photon',
      },
      {
        title: '`createPageRenderer()`',
        url: '/createPageRenderer',
      },
      {
        title: 'Multiple `+onBeforeRender()` hooks',
        url: '/onBeforeRender-multiple',
      },
      { title: '`dist/server/importBuild.js`', url: '/importBuild.js' },
      { title: '`importBuild.cjs`', url: '/importBuild.cjs' },
      {
        title: '`disableAutoFullBuild`',
        url: '/disableAutoFullBuild',
      },
      {
        title: 'Custom Exports/Hooks',
        url: '/exports',
      },
      {
        title: '`includeAssetsImportedByServer`',
        url: '/includeAssetsImportedByServer',
      },
      {
        title: '`throw RenderErrorPage()`',
        url: '/RenderErrorPage',
      },
      {
        title: '`doNotPrerender`',
        url: '/doNotPrerender',
      },
      {
        title: '`render()` hook (server-side)',
        url: '/render-hook',
      },
      {
        title: '`render()` hook (client-side)',
        url: '/render-client',
      },
      {
        title: '`.page.js`',
        url: '/.page.js',
      },
      {
        title: '`.page.server.js`',
        url: '/.page.server.js',
      },
      {
        title: '`.page.client.js`',
        url: '/.page.client.js',
      },
      {
        title: '`Page` (server-side)',
        url: '/Page-server',
      },
      {
        title: '`Page` (client-side)',
        url: '/Page-client',
      },
      {
        title: '`.page.route.js`',
        url: '/.page.route.js',
      },
      {
        title: '`vike-server`',
        url: '/vike-server',
      },
      {
        title: '`vike-photon`',
        url: '/vike-photon',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Deprecated' as const })) satisfies HeadingDetachedDefinition[]
}

function migrations() {
  return (
    [
      {
        title: 'Hook Types',
        url: '/migration/hook-types',
      },
      {
        title: 'Migrate Vike settings',
        url: '/migration/settings',
      },
      {
        title: 'Migration `0.4.23`',
        url: '/migration/0.4.23',
      },
      {
        title: 'Migration `0.5`',
        url: '/migration/0.5',
      },
      {
        title: 'Migration `0.4`',
        url: '/migration/0.4',
      },
      {
        title: 'Migration from `0.4.x` to `1.0.0`',
        url: '/migration/v1',
      },
      {
        title: 'V1 Design Migration',
        url: '/migration/v1-design',
        sectionTitles: ['Custom hooks/exports'],
      },
      {
        title: 'Why the V1 design?',
        url: '/why-the-v1-design',
      },
      {
        title: 'Migrations',
        url: '/migration',
      },
      {
        title: 'CLI Migration',
        url: '/migration/cli',
      },
      {
        title: 'Migration `0.4.134`',
        url: '/migration/0.4.134',
      },
      {
        title: 'Migrate `vike-cloudflare`',
        url: '/migration/vike-cloudflare',
      },
      {
        title: 'Migration to `vike-photon`',
        url: '/migration/vike-photon',
      },
      {
        title: 'Migration to `+server`',
        url: '/migration/server',
      },
      {
        title: 'Migrate `vike/fetch`',
        url: '/migration/vike-fetch',
      },
    ] as const
  ).map((h) => ({ ...h, category: 'Migration' as const })) satisfies HeadingDetachedDefinition[]
}
