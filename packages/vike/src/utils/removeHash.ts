export { removeHash }

function removeHash(url: string) {
  return url.split('#')[0]!
}
