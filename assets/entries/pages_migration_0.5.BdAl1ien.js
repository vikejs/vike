import{o as r,a as d}from"../chunks/chunk-Chezp0Cp.js";import{j as e}from"../chunks/chunk-CZNssEif.js";import{L as s}from"../chunks/chunk-L8FT-Idj.js";/* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      *//* empty css                      */import{a as o}from"../chunks/chunk-Dm9aCWot.js";/* empty css                      *//* empty css                      *//* empty css                      */const t=[{pageSectionId:"1-the-old-design-page-js-files-is-removed",pageSectionLevel:2,pageSectionTitle:"1. The old design (`.page.js` files) is removed"},{pageSectionId:"2-async-routing-is-removed",pageSectionLevel:2,pageSectionTitle:"2. Async routing is removed"},{pageSectionId:"see-also",pageSectionLevel:2,pageSectionTitle:"See also"}];function l(i){const n={a:"a",blockquote:"blockquote",code:"code",figure:"figure",li:"li",ol:"ol",p:"p",pre:"pre",span:"span",ul:"ul",...o(),...i.components};return e.jsxs(e.Fragment,{children:[e.jsxs(n.p,{children:["Guide for migrating from ",e.jsx(n.code,{children:"0.4.x"})," to ",e.jsx(n.code,{children:"0.5.x"}),"."]}),`
`,e.jsx(n.p,{children:"Breaking changes:"}),`
`,e.jsxs(n.ol,{children:[`
`,e.jsxs(n.li,{children:[`
`,e.jsxs(s,{href:"#1-the-old-design-page-js-files-is-removed",children:["The old design (",e.jsx(n.code,{children:".page.js"})," files) is removed"]}),`
`]}),`
`,e.jsxs(n.li,{children:[`
`,e.jsx(s,{href:"#2-async-routing-is-removed",children:"Async routing is removed"}),`
`]}),`
`]}),`
`,e.jsxs(n.blockquote,{children:[`
`,e.jsxs(n.p,{children:["👉 The vast majority of users (",e.jsx(n.code,{children:">99%"}),") don't need to do anything — you're most likely already using:"]}),`
`,e.jsxs(n.ol,{children:[`
`,e.jsxs(n.li,{children:["The ",e.jsx(n.code,{children:"+"})," files design (not the ",e.jsxs(n.a,{href:"https://vite-plugin-ssr.com/.page.js",children:["old ",e.jsx(n.code,{children:"vite-plugin-ssr"})," design"]})," which didn't have any ",e.jsx(n.code,{children:"+"})," files)"]}),`
`,e.jsxs(n.li,{children:["Synchronous routes (i.e. synchronous ",e.jsx(s,{href:"/route-function",children:"Route Functions"}),", and synchronous ",e.jsx(s,{href:"/onBeforeRoute",children:e.jsx("code",{children:"+onBeforeRoute"})}),")"]}),`
`]}),`
`]}),`
`,e.jsxs("h2",{id:"1-the-old-design-page-js-files-is-removed",children:["1. The old design (",e.jsx("code",{children:".page.js"})," files) is removed"]}),`
`,e.jsxs(n.p,{children:["Vike's old design (",e.jsx(n.code,{children:".page.js"}),", ",e.jsx(n.code,{children:".page.client.js"}),", ",e.jsx(n.code,{children:".page.server.js"}),", and ",e.jsx(n.code,{children:".page.route.js"})," files) is removed."]}),`
`,e.jsxs(n.p,{children:["If you're still using it, then migrate to the V1 design (",e.jsx(n.code,{children:"+"})," files) before updating to ",e.jsx(n.code,{children:"0.5"}),", see ",e.jsx(s,{href:"/migration/v1-design"}),"."]}),`
`,e.jsx("h2",{id:"2-async-routing-is-removed",children:"2. Async routing is removed"}),`
`,e.jsxs(n.p,{children:["Routing is now fully synchronous, which means that asynchronous ",e.jsx(s,{href:"/route-function",children:"Route Functions"})," and asynchronous ",e.jsx(s,{href:"/onBeforeRoute",children:e.jsx("code",{children:"+onBeforeRoute"})})," hooks are forbidden:"]}),`
`,e.jsx(n.figure,{"data-rehype-pretty-code-figure":"",children:e.jsx(n.pre,{className:"has-diff",tabIndex:"0","data-language":"ts","data-theme":"github-light","ts-only":"true",children:e.jsxs(n.code,{"data-language":"ts","data-theme":"github-light",style:{display:"grid"},children:[e.jsx(n.span,{"data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// +route.ts"})}),`
`,e.jsx(n.span,{"data-line":"",children:" "}),`
`,e.jsx(n.span,{className:"diff remove","data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// ❌ This is forbidden"})}),`
`,e.jsxs(n.span,{className:"diff remove","data-line":"",children:[e.jsx(n.span,{style:{color:"#D73A49"},children:"export"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" default"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" async"}),e.jsx(n.span,{style:{color:"#24292E"},children:" () "}),e.jsx(n.span,{style:{color:"#D73A49"},children:"=>"}),e.jsx(n.span,{style:{color:"#24292E"},children:" { "}),e.jsx(n.span,{style:{color:"#6A737D"},children:"/* ... */"}),e.jsx(n.span,{style:{color:"#24292E"},children:" } "})]}),`
`,e.jsx(n.span,{"data-line":"",children:" "}),`
`,e.jsx(n.span,{className:"diff add","data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// ✅ This is allowed"})}),`
`,e.jsxs(n.span,{className:"diff add","data-line":"",children:[e.jsx(n.span,{style:{color:"#D73A49"},children:"export"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" default"}),e.jsx(n.span,{style:{color:"#24292E"},children:" () "}),e.jsx(n.span,{style:{color:"#D73A49"},children:"=>"}),e.jsx(n.span,{style:{color:"#24292E"},children:" { "}),e.jsx(n.span,{style:{color:"#6A737D"},children:"/* ... */"}),e.jsx(n.span,{style:{color:"#24292E"},children:" } "})]})]})})}),`
`,e.jsx(n.figure,{"data-rehype-pretty-code-figure":"",children:e.jsx(n.pre,{className:"has-diff",tabIndex:"0","data-language":"ts","data-theme":"github-light","ts-only":"true",children:e.jsxs(n.code,{"data-language":"ts","data-theme":"github-light",style:{display:"grid"},children:[e.jsx(n.span,{"data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// +onBeforeRoute.ts"})}),`
`,e.jsx(n.span,{"data-line":"",children:" "}),`
`,e.jsx(n.span,{className:"diff remove","data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// ❌ This is forbidden"})}),`
`,e.jsxs(n.span,{className:"diff remove","data-line":"",children:[e.jsx(n.span,{style:{color:"#D73A49"},children:"export"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" async"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" function"}),e.jsx(n.span,{style:{color:"#6F42C1"},children:" onBeforeRoute"}),e.jsx(n.span,{style:{color:"#24292E"},children:"() { "}),e.jsx(n.span,{style:{color:"#6A737D"},children:"/* ... */"}),e.jsx(n.span,{style:{color:"#24292E"},children:" } "})]}),`
`,e.jsx(n.span,{"data-line":"",children:" "}),`
`,e.jsx(n.span,{className:"diff add","data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// ✅ This is allowed"})}),`
`,e.jsx(n.span,{"data-line":"",children:e.jsx(n.span,{style:{color:"#6A737D"},children:"// @docpress-replace onBeforeRoute_ onBeforeRoute"})}),`
`,e.jsxs(n.span,{className:"diff add","data-line":"",children:[e.jsx(n.span,{style:{color:"#D73A49"},children:"export"}),e.jsx(n.span,{style:{color:"#D73A49"},children:" function"}),e.jsx(n.span,{style:{color:"#6F42C1"},children:" onBeforeRoute_"}),e.jsx(n.span,{style:{color:"#24292E"},children:"() { "}),e.jsx(n.span,{style:{color:"#6A737D"},children:"/* ... */"}),e.jsx(n.span,{style:{color:"#24292E"},children:" } "})]})]})})}),`
`,e.jsxs(n.p,{children:["You can use async ",e.jsx(s,{href:"/guard",children:e.jsx("code",{children:"+guard"})})," or ",e.jsx(s,{href:"/data",children:e.jsx("code",{children:"+data"})})," hooks instead, see:"]}),`
`,e.jsxs(n.ul,{children:[`
`,e.jsxs(n.li,{children:[`
`,e.jsx(s,{href:"/route-function#async"}),`
`]}),`
`,e.jsxs(n.li,{children:[`
`,e.jsx(s,{href:"/onBeforeRoute#async"}),`
`]}),`
`]}),`
`,e.jsxs(n.p,{children:["The ",e.jsx(n.code,{children:"+iKnowThePerformanceRisksOfAsyncRouteFunctions"})," setting is removed."]}),`
`,e.jsx("h2",{id:"see-also",children:"See also"}),`
`,e.jsxs(n.ul,{children:[`
`,e.jsxs(n.li,{children:[`
`,e.jsx(s,{href:"/migration/v1-design"}),`
`]}),`
`,e.jsxs(n.li,{children:[`
`,e.jsx(s,{href:"/migration"}),`
`]}),`
`]})]})}function a(i={}){const{wrapper:n}={...o(),...i.components};return n?e.jsx(n,{...i,children:e.jsx(l,{...i})}):l(i)}const c=Object.freeze(Object.defineProperty({__proto__:null,default:a,pageSectionsExport:t},Symbol.toStringTag,{value:"Module"})),R={hasServerOnlyHook:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:!1}},isClientRuntimeLoaded:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:!0}},onBeforeRenderEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},dataEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},guardEnv:{type:"computed",definedAtData:null,valueSerialized:{type:"js-serialized",value:null}},onRenderClient:{type:"standard",definedAtData:{filePathToShowToUser:"@brillout/docpress/renderer/onRenderClient",fileExportPathToShowToUser:[]},valueSerialized:{type:"pointer-import",value:d}},onCreatePageContext:{type:"cumulative",definedAtData:[{filePathToShowToUser:"@brillout/docpress/renderer/onCreatePageContext",fileExportPathToShowToUser:[]}],valueSerialized:[{type:"pointer-import",value:r}]},Page:{type:"standard",definedAtData:{filePathToShowToUser:"/pages/migration/0.5/+Page.mdx",fileExportPathToShowToUser:[]},valueSerialized:{type:"plus-file",exportValues:c}},hydrationCanBeAborted:{type:"standard",definedAtData:{filePathToShowToUser:"@brillout/docpress/config",fileExportPathToShowToUser:["default","hydrationCanBeAborted"]},valueSerialized:{type:"js-serialized",value:!0}}};export{R as configValuesSerialized};
