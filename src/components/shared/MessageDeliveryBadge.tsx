import { Check, CheckCheck } from 'lucide-react'
import { getDeliveryStatusInfo } from '@/lib/messageStatus'

interface MessageDeliveryBadgeProps {
  deliveredAt?: string | null
  isSeen?: boolean
  seenAt?: string | null
  compact?: boolean
}

export default function MessageDeliveryBadge({
  deliveredAt,
  isSeen,
  seenAt,
  compact = false,
}: MessageDeliveryBadgeProps) {
  const info = getDeliveryStatusInfo({ deliveredAt, isSeen, seenAt })

  return (
    <span
      title={info.detail}
      className={`inline-flex items-center gap-1 text-[10px] font-mono ${
        info.state === 'seen'
          ? 'text-cyan-300 font-semibold'
          : info.state === 'delivered'
            ? 'text-emerald-300/90'
            : 'text-slate-400'
      }`}
    >
      {info.state === 'sent' ? (
        <Check className="h-3 w-3 shrink-0" />
      ) : (
        <CheckCheck className="h-3 w-3 shrink-0" />
      )}
      <span>{compact && info.state === 'seen' ? 'Seen' : info.label}</span>
    </span>
  )
}
