// ALWAYS READ THIS before using these components: make sure the JSDocs always match the docs website.
// - <BetaWarning> => `@beta Breaking changes may occur at any time (even in a patch update).`
// - <ExperimentalWarning> => `@experimental It can be removed at any time (even in a patch update).`

export { BetaWarning }
export { ExperimentalWarning }

import React from 'react'
import { Warning } from '@brillout/docpress'

type Props = {
  what?: React.ReactNode
  plural?: true
  children?: React.ReactNode
}

function BetaWarning({ what, plural, children }: Props) {
  const subject = what ? (
    <>
      {what} {plural ? 'are' : 'is'}
    </>
  ) : plural ? (
    'These are'
  ) : (
    "It's"
  )
  return (
    <Warning>
      <p>
        {subject} {plural ? 'beta features' : 'a beta feature'}: breaking changes may occur at any time (even in a patch
        update).
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}

function ExperimentalWarning({ what, plural, children }: Props) {
  const subject = what ? (
    <>
      {what} {plural ? 'are' : 'is'}
    </>
  ) : plural ? (
    'These are'
  ) : (
    "It's"
  )
  return (
    <Warning>
      <p>
        {subject} {plural ? 'experimental features' : 'an experimental feature'}: {plural ? 'they' : 'it'} can be
        removed at any time (even in a patch update).
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}
