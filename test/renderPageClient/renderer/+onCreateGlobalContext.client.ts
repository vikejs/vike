export { onCreateGlobalContext }

// test.ts can hold the creation of the client-side globalContext, which keeps the first render before its +onCreatePageContext
async function onCreateGlobalContext() {
  if (sessionStorage.getItem('holdGlobalContext') !== '1') return
  sessionStorage.removeItem('holdGlobalContext')
  await new Promise<void>((resolve) => ((window as any).releaseGlobalContext = resolve))
  ;(window as any).test.events.push('onCreateGlobalContext end')
}
