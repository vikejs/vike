export { data }

function data() {
  throw new Error('Testing +data error upon hydration.')
}
