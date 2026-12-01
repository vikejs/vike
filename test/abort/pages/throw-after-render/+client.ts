import { handleExternalError } from 'vike/client/router'

if (location.search === '?two-values') {
  Promise.all([handleExternalError(new Error('First value')), handleExternalError(new Error('Second value'))]).then(
    () => console.log('handleExternalError() settled'),
  )
}
