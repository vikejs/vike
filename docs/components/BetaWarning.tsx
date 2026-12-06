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
  return (
    <Warning>
      <p>{getIntro(what, plural, 'beta')}: breaking changes may occur at any time (even in a patch update).</p>
      {children && <> {children}</>}
    </Warning>
  )
}

function ExperimentalWarning({ what, plural, children }: Props) {
  return (
    <Warning>
      <p>
        {getIntro(what, plural, 'experimental')}: {plural ? 'they' : 'it'} can be removed at any time (even in a patch
        update).
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}

function getIntro(what: React.ReactNode, plural: true | undefined, kind: 'beta' | 'experimental') {
  const subject = what ? (
    <>
      {what} {plural ? 'are' : 'is'}
    </>
  ) : plural ? (
    'These are'
  ) : (
    "It's"
  )
  const article = kind === 'beta' ? 'a' : 'an'
  const label = plural ? `${kind} features` : `${article} ${kind} feature`
  return (
    <>
      {subject} {label}
    </>
  )
}
