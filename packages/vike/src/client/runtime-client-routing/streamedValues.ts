// Streamed pageContext values https://vike.dev/passToClient#streaming, upon client-side navigation: the
// `.pageContext.json` response is decoded by ../shared/streamedValues.ts only if it's a JSON array (see
// server/runtime/renderPageServer/getPageContextJson.ts).

export { readPageContextJson }

import { parse } from '@brillout/json-serializer/parse'
import { readPageContextJsonStreamed } from '../shared/streamedValues.js'
import '../assertEnvClient.js'

async function readPageContextJson(response: Response, abortSignal?: AbortSignal): Promise<unknown> {
  const reader = response.clone().body!.getReader()
  let chunk = await reader.read()
  while (!chunk.done && !chunk.value.length) chunk = await reader.read()
  reader.cancel()
  // A pageContext always serializes as `{…}`, so an array (`[` is 91) means streamed values
  if (chunk.value?.[0] !== 91) return parse(await response.text())
  return readPageContextJsonStreamed(response, abortSignal)
}
