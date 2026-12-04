/**
 * Parses a setup fee string/number safely without treating 0 as falsy.
 * Recognizes "$0", "0", "Free", "Waived", "None", "Included" as 0.
 */
export function resolveSetupFeeAmount(rawFee?: string | number | null, fallback = 999): number {
  if (rawFee === undefined || rawFee === null) return fallback
  if (typeof rawFee === 'number') {
    return !isNaN(rawFee) && rawFee >= 0 ? rawFee : fallback
  }
  const trimmed = String(rawFee).trim()
  if (!trimmed) return fallback
  if (/^(free|waived|none|included|\$?\s*0+(?:\.0+)?)$/i.test(trimmed)) {
    return 0
  }
  const cleaned = trimmed.replace(/[^0-9.]/g, '')
  if (!cleaned) return fallback
  const parsed = parseFloat(cleaned)
  return !isNaN(parsed) && parsed >= 0 ? parsed : fallback
}

export function isSetupAlreadyPaidOrWaived(
  setupStatus?: string | null,
  resolvedAmount?: number
): boolean {
  const normalized = String(setupStatus || '').trim().toLowerCase()
  const paidByStatus =
    Boolean(normalized) && !['pending_payment', 'payment_pending'].includes(normalized)
  return paidByStatus || resolvedAmount === 0
}
