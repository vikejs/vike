export { data }
export type Data = ReturnType<typeof data>

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function data() {
  return {
    // Resolved while the HTML stream is still running
    value: sleep(100).then(() => 'streamed value'),
  }
}
