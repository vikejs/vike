export { testHook }

// test.ts observes each hook call and can hold it, see installTestHook()
function testHook(
  hookName: string,
  pageContext: { urlPathname: string; abortSignal?: AbortSignal; previousPageContext?: { urlPathname: string } | null },
): unknown {
  return (window as any).testHook?.(
    hookName,
    pageContext.urlPathname,
    pageContext.abortSignal,
    pageContext.previousPageContext?.urlPathname,
  )
}
