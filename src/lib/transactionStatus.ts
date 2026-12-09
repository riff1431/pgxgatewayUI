export type FailureStatusKind = 'blocked' | 'incomplete' | 'declined'

export interface FailureStatusInfo {
  kind: FailureStatusKind
  label: 'Blocked' | 'Incomplete' | 'Declined'
  reason?: string
}

export interface TransactionStatusInput {
  status: string
  metadata?: {
    failureReason?: unknown
    declineCode?: unknown
    [key: string]: unknown
  }
}

/**
 * Classifies a failed transaction into Declined, Blocked, or Incomplete using
 * the stored Stripe decline code and failure reason metadata.
 */
export function classifyFailedTransaction(txn: TransactionStatusInput): FailureStatusInfo {
  const code = typeof txn.metadata?.declineCode === 'string' ? txn.metadata.declineCode.trim() : ''
  const reason = typeof txn.metadata?.failureReason === 'string' ? txn.metadata.failureReason.trim() : ''
  const combined = `${code} ${reason}`.toLowerCase()

  if (
    /(fraud|radar|block|highest_risk|elevated_risk|risk_level|manual_review|security_violation)/.test(combined)
  ) {
    return {
      kind: 'blocked',
      label: 'Blocked',
      reason: reason || 'Payment blocked by risk filter',
    }
  }

  if (
    !/(expired_card|card has expired)/.test(combined) &&
    /(expired|incomplete|abandon|authentication_incomplete|requires_action|not completed|canceled|cancelled)/.test(
      combined
    )
  ) {
    return {
      kind: 'incomplete',
      label: 'Incomplete',
      reason: reason || 'Checkout incomplete / expired without payment',
    }
  }

  return {
    kind: 'declined',
    label: 'Declined',
    reason: reason || (code ? code.replace(/_/g, ' ') : undefined),
  }
}
