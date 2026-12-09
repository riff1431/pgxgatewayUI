import { CreditCard, Coins, Smartphone } from 'lucide-react'
import type { BridgeProfileType } from '@/lib/adminApi'
import type { PublicGatewayOption } from '@/lib/checkoutApi'

interface GatewayOptionSelectorProps {
  options?: PublicGatewayOption[]
  selected: BridgeProfileType | ''
  onSelect: (id: BridgeProfileType) => void
}

export default function GatewayOptionSelector({
  options,
  selected,
  onSelect,
}: GatewayOptionSelectorProps) {
  if (!options || options.length < 2) {
    return null
  }

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-slate-300 block">
        Select Payment Method
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {options.map((opt) => {
          const isSelected = selected === opt.id
          const isCryptoExpress = opt.id === '1pay'
          const isCashApp = opt.id === 'payeasy'
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-cyan-500/15 border-cyan-400/80 text-white shadow-[0_0_12px_rgba(0,240,255,0.18)]'
                  : 'bg-[#060c24] border-slate-700/80 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold">
                  {isCashApp ? (
                    <Smartphone className={`h-3.5 w-3.5 ${isSelected ? 'text-[#00D632]' : 'text-emerald-400/80'}`} />
                  ) : isCryptoExpress ? (
                    <Coins className={`h-3.5 w-3.5 ${isSelected ? 'text-emerald-400' : 'text-slate-400'}`} />
                  ) : (
                    <CreditCard className={`h-3.5 w-3.5 ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`} />
                  )}
                  <span>{opt.label}</span>
                </span>
                <span
                  className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                    isSelected ? 'border-cyan-400 bg-cyan-400/20' : 'border-slate-600'
                  }`}
                >
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-cyan-300" />}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                {opt.description}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}
