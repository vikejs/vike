export { data }

// A server-only hook => the client-side fetches the page's .pageContext.json
function data() {
  return { someData: 1 }
}
