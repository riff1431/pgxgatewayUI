export type MessageDeliveryState = 'sent' | 'delivered' | 'seen'

export interface DeliveryStatusInfo {
  state: MessageDeliveryState
  label: string
  detail: string
}

/**
 * Formats an ISO timestamp with full date + time (e.g., "Dec 2, 2026 · 1:42 PM").
 */
export function formatMessageDateTime(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const datePart = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const timePart = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} · ${timePart}`
}

/**
 * Computes consistent Sent / Delivered / Seen status for outgoing messages.
 */
export function getDeliveryStatusInfo(params: {
  deliveredAt?: string | null
  isSeen?: boolean
  seenAt?: string | null
}): DeliveryStatusInfo {
  const seenStamp = params.seenAt ? formatMessageDateTime(params.seenAt) : ''
  if (params.isSeen || Boolean(params.seenAt)) {
    return {
      state: 'seen',
      label: seenStamp ? `Seen · ${seenStamp}` : 'Seen',
      detail: seenStamp ? `Seen at ${seenStamp}` : 'Seen by recipient',
    }
  }

  const delivStamp = params.deliveredAt ? formatMessageDateTime(params.deliveredAt) : ''
  if (delivStamp) {
    return {
      state: 'delivered',
      label: 'Delivered',
      detail: `Delivered at ${delivStamp}`,
    }
  }

  return {
    state: 'sent',
    label: 'Sent',
    detail: 'Sent to server',
  }
}
