export { BetaWarning }
export { ExperimentalWarning }

import React from 'react'
import { Warning, parseMarkdownMini } from '@brillout/docpress'

type Props = {
  what?: React.ReactNode
  plural?: true
  children?: React.ReactNode
}

function BetaWarning(props: Props) {
  return (
    <StabilityWarning
      {...props}
      singular="a beta feature"
      pluralLabel="beta features"
      detail="breaking changes may occur in any (minor) version update."
    />
  )
}

function ExperimentalWarning(props: Props) {
  return (
    <StabilityWarning
      {...props}
      singular="an experimental feature"
      pluralLabel="experimental features"
      detail={`${props.plural ? 'they' : 'it'} can be removed at any time (even in a minor version update).`}
    />
  )
}

function StabilityWarning({
  what,
  plural,
  children,
  singular,
  pluralLabel,
  detail,
}: Props & {
  singular: string
  pluralLabel: string
  detail: string
}) {
  return (
    <Warning>
      <p>
        {what ? (
          <>
            {typeof what === 'string' ? parseMarkdownMini(what) : what}{' '}
            {plural ? `are ${pluralLabel}` : `is ${singular}`}
          </>
        ) : plural ? (
          `These are ${pluralLabel}`
        ) : (
          `It's ${singular}`
        )}
        : {detail}
      </p>
      {children && <> {children}</>}
    </Warning>
  )
}
