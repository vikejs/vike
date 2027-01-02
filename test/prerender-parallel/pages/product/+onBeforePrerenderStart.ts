export { onBeforePrerenderStart }

function onBeforePrerenderStart() {
  return Array.from({ length: 10 }, (_, i) => `/product/${i}`)
}
