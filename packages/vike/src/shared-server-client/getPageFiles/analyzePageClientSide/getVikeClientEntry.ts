export { getVikeClientEntry }

function getVikeClientEntry(isClientRouting: boolean) {
  return isClientRouting
    ? '@@vike/dist/client/runtime-client-routing/entry.js'
    : '@@vike/dist/client/runtime-server-routing/entry.js'
}
