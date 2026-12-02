export default onPageTransitionStart

async function onPageTransitionStart() {
  await (window as any).transitionHeld?.() // Set by a test, to hold a navigation once it's committed
}
