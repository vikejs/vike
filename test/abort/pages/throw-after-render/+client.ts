import { handleErrorExternal } from 'vike/client/router'

if (location.search === '?two-values') {
  Promise.all([handleErrorExternal(new Error('First value')), handleErrorExternal(new Error('Second value'))]).then(
    () => console.log('handleErrorExternal() settled'),
  )
}
