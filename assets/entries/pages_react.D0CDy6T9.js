import{o,a as l}from"../chunks/chunk-Chezp0Cp.js";import{j as e,k as i}from"../chunks/chunk-CZNssEif.js";import{L as r}from"../chunks/chunk-L8FT-Idj.js";/* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      */import{a as s}from"../chunks/chunk-Dm9aCWot.js";import{U as c}from"../chunks/chunk-B2E4tndU.js";import{E as d}from"../chunks/chunk-DEozcgL5.js";import{C as p}from"../chunks/chunk-uvybxjz2.js";/* empty css                      */import"../chunks/chunk-CpWL8aQM.js";/* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      */import"../chunks/chunk-BpOaxO8P.js";import"../chunks/chunk-ttlX7mGz.js";const h=[{pageSectionId:"vike-react",pageSectionLevel:2,pageSectionTitle:"`vike-react`"},{pageSectionId:"custom-integration",pageSectionLevel:2,pageSectionTitle:"Custom integration"},{pageSectionId:"react-server-components",pageSectionLevel:2,pageSectionTitle:"React Server Components"},{pageSectionId:"see-also",pageSectionLevel:2,pageSectionTitle:"See also"}];function a(n){const t={a:"a",blockquote:"blockquote",code:"code",li:"li",p:"p",ul:"ul",...s(),...n.components};return e.jsxs(e.Fragment,{children:[e.jsx("h2",{id:"vike-react",children:e.jsx("code",{children:"vike-react"})}),`
`,e.jsxs(t.p,{children:["We recommend using ",e.jsx(r,{href:"/vike-react",children:e.jsx(t.code,{children:"vike-react"})})," which integrates ",e.jsx(t.a,{href:"https://react.dev",children:"React"})," in a full-fledged manner."]}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsx(c,{children:e.jsx(t.code,{children:"vike-react"})}),`
`]}),`
`,e.jsxs(t.p,{children:["You can also ",e.jsx(r,{href:"#custom-integration",children:"integrate React yourself"})," if you want full control over React integration."]}),`
`,e.jsx("h2",{id:"custom-integration",children:"Custom integration"}),`
`,e.jsxs(t.p,{children:["Instead of using ",e.jsx(r,{href:"/vike-react",children:e.jsx(t.code,{children:"vike-react"})}),", you can implement your own React integration for full control over React as well as React libraries."]}),`
`,e.jsx(p,{uiFramework:"react"}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsxs(t.p,{children:["You can use ",e.jsx(r,{href:"/new/core",children:"vike.dev/new/core"})," to scaffold a Vike app that uses a manual React integration."]}),`
`]}),`
`,e.jsx(t.p,{children:"Official examples:"}),`
`,e.jsxs(t.ul,{children:[`
`,e.jsxs(t.li,{children:[e.jsx(i,{path:"/packages/create-vike-core/boilerplate-react-ts"})," - Classic integration, using ",e.jsx(r,{href:"/client-routing",children:"Client Routing"}),"."]}),`
`,e.jsxs(t.li,{children:[e.jsx(i,{path:"/examples/react-minimal"})," - Minimal integration, using ",e.jsx(r,{href:"/server-routing",children:"Server Routing"}),"."]}),`
`,e.jsxs(t.li,{children:[e.jsxs(t.a,{href:"https://github.com/vikejs/vike-react/tree/main/packages/vike-react",children:[e.jsx(t.code,{children:"vike-react"})," source code"]})," - Full-fledged integration."]}),`
`,e.jsxs(t.li,{children:[e.jsx(i,{path:"/examples/render-modes"})," - Integration supporting all ",e.jsx(r,{href:"/render-modes",children:"render modes"})," (SSR, SPA, and HTML-only)."]}),`
`]}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsxs(t.p,{children:["For more official examples, see ",e.jsxs(t.a,{href:"https://github.com/vikejs/vike/tree/main/examples",children:["GitHub > ",e.jsx(t.code,{children:"vikejs/vike"})," > ",e.jsx(t.code,{children:"examples/"})]}),"."]}),`
`]}),`
`,e.jsx(t.p,{children:"Community examples:"}),`
`,e.jsxs(t.ul,{children:[`
`,e.jsxs(t.li,{children:[e.jsx(d,{timestamp:"2023.12",repo:"luisfuturist/vike-island-example"})," - ",e.jsx(t.a,{href:"https://jasonformat.com/islands-architecture/",children:"Islands Architecture"}),", mixed React and Vue."]}),`
`]}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsxs(t.p,{children:["For more community examples, see integration guides such as ",e.jsx(r,{href:"/tanstack-query",children:"Integration > TanStack Query"}),"."]}),`
`]}),`
`,e.jsx("h2",{id:"react-server-components",children:"React Server Components"}),`
`,e.jsxs(t.p,{children:[e.jsx(t.a,{href:"https://react.dev/blog/2023/03/22/react-labs-what-we-have-been-working-on-march-2023#react-server-components",children:"React Server Components (RSC)"})," is a new application architecture designed by the React team."]}),`
`,e.jsxs(t.p,{children:["Vike supports Server Components via ",e.jsx(t.a,{href:"https://github.com/vikejs/vike-react/tree/main/packages/vike-react-rsc#readme",children:e.jsx(t.code,{children:"vike-react-rsc"})})," (beta)."]}),`
`,e.jsxs(t.p,{children:["If you use ",e.jsx(t.code,{children:"vike-react"}),", use ",e.jsx(r,{href:"/RPC",children:"RPC"})," instead of ",e.jsx(t.a,{href:"https://react.dev/reference/rsc/server-functions",children:"Server Functions (aka Server Actions)"}),"."]}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsxs(t.p,{children:[e.jsx(t.a,{href:"https://telefunc.com",children:"Telefunc"})," is an RPC implementation with minimal boilerplate similar to Server Functions."]}),`
`]}),`
`,e.jsxs(t.blockquote,{children:[`
`,e.jsxs(t.p,{children:["Vike fully supports ",e.jsx(r,{href:"/streaming#progressive-rendering",children:"Progressive Rendering"})," (HTML streaming) which can be used also without Server Components."]}),`
`]}),`
`,e.jsx("h2",{id:"see-also",children:"See also"}),`
`,e.jsxs(t.ul,{children:[`
`,e.jsxs(t.li,{children:[`
`,e.jsx(r,{href:"/vike-react"}),`
`]}),`
`,e.jsxs(t.li,{children:[`
`,e.jsx(r,{href:"/vue"}),`
`]}),`
`,e.jsxs(t.li,{children:[`
`,e.jsx(r,{href:"/solid"}),`
`]}),`
`]})]})}function u(n={}){const{wrapper:t}={...s(),...n.components};return t?e.jsx(t,{...n,children:e.jsx(a,{...n})}):a(n)}const m=Object.freeze(Object.defineProperty({__proto__:null,default:u,pageSectionsExport:h},Symbol.toStringTag,{value:"Module"})),F={hasServerOnlyHook:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:!1}},isClientRuntimeLoaded:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:!0}},onBeforeRenderEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},dataEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},guardEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},onRenderClient:{type:"standard",definedAtData:{filePathToShowToUser:"@brillout/docpress/renderer/onRenderClient",fileExportPathToShowToUser:[]},valueSerialized:{type:"pointer-import",value:l}},onCreatePageContext:{type:"cumulative",definedAtData:[{filePathToShowToUser:"@brillout/docpress/renderer/onCreatePageContext",fileExportPathToShowToUser:[]}],valueSerialized:[{type:"pointer-import",value:o}]},Page:{type:"standard",definedAtData:{filePathToShowToUser:"/pages/react/+Page.mdx",fileExportPathToShowToUser:[]},valueSerialized:{type:"plus-file",exportValues:m}},hydrationCanBeAborted:{type:"standard",definedAtData:{filePathToShowToUser:"@brillout/docpress/config",fileExportPathToShowToUser:["default","hydrationCanBeAborted"]},valueSerialized:{type:"js-serialized",value:!0}}};export{F as configValuesSerialized};
