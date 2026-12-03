export { hasOwnProperty }

// Unlike `obj.hasOwnProperty(key)` and `key in obj`, it isn't fooled by user-provided keys such as `hasOwnProperty` or `constructor` (e.g. `?hasOwnProperty=1` or `+constructor.js`)
function hasOwnProperty(obj: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
