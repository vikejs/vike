export { hasOwnProperty }

// Unlike `obj.hasOwnProperty(key)` and `key in obj`, it only checks for user-provided props: it skips built-in props, for example:
// - `?hasOwnProperty=1`
// - `+constructor.js`
function hasOwnProperty(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
