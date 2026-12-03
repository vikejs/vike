import { handleErrorExternal } from 'vike/client/router'
import { redirect } from 'vike/abort'

if (location.search === '?two-values') {
  Promise.all([handleErrorExternal(new Error('First value')), handleErrorExternal(new Error('Second value'))]).then(
    () => console.log('handleErrorExternal() settled'),
  )
}

if (location.search === '?hand-over-during-hydration') {
  ;(window as any).handOver = () => handleErrorExternal(new Error('Thrown after render'))
  ;(window as any).handOverRedirect = () => handleErrorExternal(redirect('/about'))
}
