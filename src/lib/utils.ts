export { cn } from "cn"

/**
 * Identify SGX white-label tenant/merchant so SGX-specific offer rules apply
 * without affecting PGX direct merchants or other resellers.
 */
export function isSgxTenant(params: {
  resellerId?: string | null
  refId?: string | null
  siteName?: string | null
  includeHostname?: boolean
}): boolean {
  const rId = String(params.resellerId || '').toLowerCase()
  const ref = String(params.refId || '').toUpperCase()
  const site = String(params.siteName || '').toLowerCase()
  const hostMatch =
    params.includeHostname &&
    typeof window !== 'undefined' &&
    window.location.hostname.toLowerCase().includes('sgx')

  return (
    rId === 'reseller_sgx_payments' ||
    rId.includes('sgx') ||
    ref.startsWith('SGX-') ||
    site.includes('sgx') ||
    Boolean(hostMatch)
  )
}

