export { BetaWarning }
export { ExperimentalWarning }

import React from 'react'
import { Warning, parseMarkdownMini } from '@brillout/docpress'

type Props = {
  what?: React.ReactNode
  plural?: true
  children?: React.ReactNode
}

function BetaWarning({ what, plural, children }: Props) {
  return (
    <Warning>
      <p>
        {what ? (
          <>
            {typeof what === 'string' ? parseMarkdownMini(what) : what}{' '}
            {plural ? 'are beta features' : 'is a beta feature'}
          </>
        ) : plural ? (
          'These are beta features'
        ) : (
          "It's a beta feature"
        )}
        : breaking changes may occur at any time (even in a minor version update).
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}

function ExperimentalWarning({ what, plural, children }: Props) {
  return (
    <Warning>
      <p>
        {what ? (
          <>
            {typeof what === 'string' ? parseMarkdownMini(what) : what}{' '}
            {plural ? 'are experimental features' : 'is an experimental feature'}
          </>
        ) : plural ? (
          'These are experimental features'
        ) : (
          "It's an experimental feature"
        )}
        : {plural ? 'they' : 'it'} can be removed at any time (even in a minor version update).
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}
