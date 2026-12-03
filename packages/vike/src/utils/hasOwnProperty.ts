export { hasOwnProperty }

// Unlike `obj.hasOwnProperty(key)`, it doesn't break when `obj` has an own key `hasOwnProperty` (e.g. a URL search parameter `?hasOwnProperty=1`).
// Unlike `key in obj`, it ignores inherited keys such as `constructor` and `toString`.
function hasOwnProperty<Obj extends object>(obj: Obj, key: PropertyKey): key is keyof Obj {
  return Object.prototype.hasOwnProperty.call(obj, key)
}
