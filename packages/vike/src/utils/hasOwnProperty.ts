export { hasOwnProperty }

// Unlike `obj.hasOwnProperty(key)` and `key in obj`, it only checks for user-provided props: it skips built-in props (e.g. needed for `?hasOwnProperty=1` or `+constructor.js`)
function hasOwnProperty(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
