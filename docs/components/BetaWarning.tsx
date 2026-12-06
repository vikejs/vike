export { BetaWarning }

import React from 'react'
import { Warning, parseMarkdownMini } from '@brillout/docpress'

function BetaWarning({
  what,
  plural,
  children,
}: {
  what?: React.ReactNode
  plural?: true
  children?: React.ReactNode
}) {
  return (
    <Warning>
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
      : breaking changes may occur in any (minor) version update.
      {children && <> {children}</>}
    </Warning>
  )
}
