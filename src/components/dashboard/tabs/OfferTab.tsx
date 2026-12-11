import { useState } from 'react'
import {
  CheckCircle2,
  ShieldCheck,
  Tag,
  ArrowRight,
  Check,
  FileCheck,
  Clock,
  CreditCard,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useBranding } from '@/context/BrandingContext'
import { useTranslation } from '@/context/LanguageContext'
import { isSetupAlreadyPaidOrWaived, resolveSetupFeeAmount } from '@/lib/setupFee'
import { isSgxTenant } from '@/lib/utils'
import SetupPaymentModal from '../SetupPaymentModal'

export default function OfferTab() {
  const { offer, applicationStatus, acceptOffer, merchant } = useAuth()
  const { branding } = useBranding()
  const { t } = useTranslation()
  const [submitting, setSubmitting] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)

  const isSgx = isSgxTenant({
    resellerId: merchant?.resellerId,
    refId: merchant?.refId,
    siteName: branding?.siteName,
    includeHostname: true,
  })

  const isAvailable = Boolean(offer?.isAvailable && offer.rate)
  const isAccepted = Boolean(offer?.accepted)
  const isApproved = applicationStatus === 'approved'
  const isArxo = merchant?.resellerId === 'ARXO' || merchant?.resellerId === 'arxopay' || merchant?.refId?.startsWith('ARXO-')
  const tier = merchant?.tier || (offer?.rate?.includes('15') || offer?.setupFee?.includes('2500') ? 2 : 1)
  const defaultSetupFee = isArxo ? (tier === 2 ? '$2,500' : '$1,499') : '$999'
  const defaultMonthlyFee = isArxo ? '$499 / mo' : '$99 / mo'
  const defaultMonthlyFeeFull = isArxo ? '$499 / month' : '$99 / month'
  const setupFeeNum = isArxo ? (tier === 2 ? 2500 : 1499) : 999
  const resolvedSetupFee = resolveSetupFeeAmount(offer?.setupFee, setupFeeNum)
  const setupWaivedOrPaid = isSetupAlreadyPaidOrWaived(merchant?.setupStatus, resolvedSetupFee)

  const rateParts = offer?.rate ? offer.rate.split('+') : []
  const baseRate = rateParts[0]?.trim() || ''
  const perTxFee = rateParts[1]?.trim() ? `+ ${rateParts[1].trim()}` : ''

  const handleAcceptTerms = async () => {
    setSubmitting(true)
    try {
      await acceptOffer()
      if (!isArxo && !setupWaivedOrPaid) {
        setShowPaymentModal(true)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/80 shadow-[0_0_20px_rgba(0,240,255,0.3)] backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-400/60 flex items-center justify-center text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.4)] shrink-0">
            <Tag className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[11px] font-black tracking-widest text-cyan-400 uppercase">
              {t('dashboard.offerTab.scheduleBadge')}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <span>{t('dashboard.offerTab.title')}</span>
              {isApproved && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                  <Check className="h-3 w-3 stroke-[3]" /> {t('dashboard.statusCard.approved')}
                </span>
              )}
            </h2>
          </div>
        </div>

        <div className="sm:self-center">
          {isAvailable ? (
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-400/80 shadow-[0_0_10px_rgba(16,185,129,0.3)]">
              <ShieldCheck className="h-3.5 w-3.5" /> {t('dashboard.offerCard.offerAvailable')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-400/80 shadow-[0_0_10px_rgba(245,158,11,0.3)]">
              <Clock className="h-3.5 w-3.5 animate-pulse" /> {t('dashboard.offerCard.awaitingOffer')}
            </span>
          )}
        </div>
      </div>

      {/* If offer not sent: Display 24-hr reminder banner */}
      {!isAvailable && (
        <div className="p-5 rounded-3xl bg-[#060b20]/90 border border-amber-500/40 shadow-[0_0_25px_rgba(245,158,11,0.2)] backdrop-blur-xl flex flex-col sm:flex-row items-center gap-4 text-amber-200">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0">
            <Clock className="h-6 w-6" />
          </div>
          <div className="space-y-1 text-center sm:text-start flex-1">
            <h3 className="text-base sm:text-lg font-bold text-white">{t('dashboard.offerTab.notSentTitle')}</h3>
            <p className="text-sm font-semibold text-amber-200/95 leading-relaxed">
              {t('dashboard.offerTab.reminder')}
            </p>
            <p className="text-xs text-slate-400">
              {t('dashboard.offerTab.notSentDesc')}
            </p>
          </div>
        </div>
      )}

      {/* Core Commercial Metric Cards (Volume hidden for SGX white-label) */}
      <div className={`grid grid-cols-2 ${isSgx ? 'lg:grid-cols-5' : 'lg:grid-cols-6'} gap-2.5 sm:gap-4`}>
        {/* Rate */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-cyan-400/60 shadow-[0_0_15px_rgba(0,240,255,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.mdrLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-white' : 'text-slate-600'}`}>
              {isAvailable ? baseRate : '—'}
            </div>
            <div className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? 'text-cyan-300' : 'text-slate-600'}`}>
              {isAvailable ? perTxFee : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-slate-500 border-t border-cyan-500/20 pt-1.5">
            {isAvailable ? 'Visa / MC / Amex' : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>

        {/* Volume (hidden for SGX white-label) */}
        {!isSgx && (
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-cyan-400/60 shadow-[0_0_15px_rgba(0,240,255,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.volumeLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-white' : 'text-slate-600'}`}>
              {isAvailable ? (offer.volume || '$250k') : '—'}
            </div>
            <div className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? 'text-cyan-300' : 'text-slate-600'}`}>
              {isAvailable ? t('dashboard.offerCard.volume') : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-slate-500 border-t border-cyan-500/20 pt-1.5">
            {isAvailable ? t('dashboard.offerTab.volumeLabel') : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>
        )}

        {/* Settlement */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-cyan-400/60 shadow-[0_0_15px_rgba(0,240,255,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.settlementLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-white' : 'text-slate-600'}`}>
              {isAvailable ? (offer.settlement?.split('(')[0]?.trim() || t('dashboard.offerCard.daily')) : '—'}
            </div>
            <div dir="ltr" className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? 'text-cyan-300' : 'text-slate-600'}`}>
              {isAvailable ? (offer.settlement?.includes('(') ? offer.settlement.slice(offer.settlement.indexOf('(')) : '(T+2)') : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-slate-500 border-t border-cyan-500/20 pt-1.5">
            {isAvailable ? 'SWIFT / USDT' : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>

        {/* Reserve */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-cyan-400/60 shadow-[0_0_15px_rgba(0,240,255,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-slate-400 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.reserveLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-white' : 'text-slate-600'}`}>
              {isAvailable ? (offer.reserve?.split('(')[0]?.trim() || '5%') : '—'}
            </div>
            <div dir="ltr" className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? 'text-cyan-300' : 'text-slate-600'}`}>
              {isAvailable ? (offer.reserve?.includes('(') ? offer.reserve.slice(offer.reserve.indexOf('(')) : '(90 Days)') : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-slate-500 border-t border-cyan-500/20 pt-1.5">
            {isAvailable ? t('dashboard.offerCard.reserve') : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>

        {/* Set Up Fee */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-amber-400/70 shadow-[0_0_15px_rgba(251,191,36,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-amber-300 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.setupLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-amber-300' : 'text-slate-600'}`}>
              {isAvailable ? (isArxo ? 'Included' : (offer.setupFee || defaultSetupFee)) : '—'}
            </div>
            <div className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? (isArxo ? 'text-emerald-400' : 'text-amber-200/90') : 'text-slate-600'}`}>
              {isAvailable ? (isArxo ? t('dashboard.offerTab.coveredByArxopay') : t('dashboard.offerTab.setupLabel')) : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-amber-300/70 border-t border-amber-500/20 pt-1.5">
            {isAvailable ? (isArxo ? t('dashboard.layout.partnerPlanBadge') : t('dashboard.offerTab.setupLabel')) : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>

        {/* Monthly Maintenance Fee */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-purple-400/70 shadow-[0_0_15px_rgba(217,70,239,0.25)] flex flex-col justify-between backdrop-blur-xl">
          <div className="text-purple-300 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
            {t('dashboard.offerTab.monthlyLabel')}
          </div>
          <div className="my-2.5">
            <div dir="ltr" className={`text-lg sm:text-2xl font-black ${isAvailable ? 'text-purple-300' : 'text-slate-600'}`}>
              {isAvailable ? (isArxo ? 'Included' : (offer.monthlyFee || defaultMonthlyFee)) : '—'}
            </div>
            <div className={`text-[11px] font-semibold mt-0.5 truncate ${isAvailable ? (isArxo ? 'text-emerald-400' : 'text-purple-200/90') : 'text-slate-600'}`}>
              {isAvailable ? (isArxo ? t('dashboard.offerTab.coveredByArxopay') : t('dashboard.offerTab.monthlyLabel')) : t('dashboard.offerTab.pendingReview')}
            </div>
          </div>
          <div className="text-[10px] text-purple-300/70 border-t border-purple-500/20 pt-1.5">
            {isAvailable ? (isArxo ? t('dashboard.layout.partnerPlanBadge') : t('dashboard.offerTab.billingCycle')) : t('dashboard.offerTab.underwritingReview')}
          </div>
        </div>
      </div>

      {/* Recurring Monthly Maintenance Subscription Card (Non-Arxopay Direct Merchants) */}
      {isAccepted && !isArxo && (
        <div className="p-5 rounded-3xl bg-[#060b20]/90 border-[1.5px] border-purple-400/80 shadow-[0_0_20px_rgba(217,70,239,0.3)] backdrop-blur-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-500/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-400/50 flex items-center justify-center text-purple-300 shrink-0">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-purple-400">
                  {t('dashboard.offerTab.recurringTitle')}
                </div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>{t('dashboard.offerTab.recurringEngine')}</span>
                  <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    merchant?.subscription?.status === 'active'
                      ? 'text-emerald-300 bg-emerald-500/10 border-emerald-400/60'
                      : merchant?.subscription?.status === 'past_due'
                      ? 'text-amber-300 bg-amber-500/10 border-amber-400/60'
                      : 'text-purple-300 bg-purple-500/10 border-purple-400/50'
                  }`}>
                    {merchant?.subscription?.status === 'active'
                      ? `● ${t('dashboard.offerTab.statusActive')}`
                      : merchant?.subscription?.status === 'past_due'
                      ? `● ${t('dashboard.offerTab.statusPastDue')}`
                      : `● ${t('dashboard.offerTab.statusScheduled')}`}
                  </span>
                </h3>
              </div>
            </div>

            <div className="text-end sm:self-center">
              <div className="text-xs text-slate-400">{t('dashboard.offerTab.recurringRate')}</div>
              <div className="text-lg font-black text-white" dir="ltr">
                {offer.monthlyFee || defaultMonthlyFeeFull}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#091332] border border-purple-500/25">
              <div className="text-slate-400 text-[10px] font-bold uppercase">{t('dashboard.offerTab.nextRenewal')}</div>
              <div className="text-sm font-bold text-white mt-1">
                {merchant?.subscription?.nextBillingDate
                  ? new Date(merchant.subscription.nextBillingDate).toLocaleDateString()
                  : '30 Days Post-Setup'}
              </div>
              <div className="text-[10px] text-purple-300/80 mt-0.5">{t('dashboard.offerTab.billingCycle')}</div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#091332] border border-purple-500/25">
              <div className="text-slate-400 text-[10px] font-bold uppercase">{t('dashboard.offerTab.autoDebit')}</div>
              <div className="text-sm font-bold text-cyan-300 mt-1 flex items-center gap-1.5">
                <CreditCard className="h-4 w-4" />
                <span>{t('dashboard.offerTab.autoDebitChannelDefault')}</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#091332] border border-purple-500/25">
              <div className="text-slate-400 text-[10px] font-bold uppercase">{t('dashboard.offerTab.slaLabel')}</div>
              <div className="text-sm font-bold text-emerald-400 mt-1 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                <span>{t('dashboard.offerTab.slaValue')}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t('dashboard.offerTab.slaDesc')}</div>
            </div>
          </div>
        </div>
      )}

      {/* Included Platform Capabilities Grid */}
      <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/80 shadow-[0_0_20px_rgba(0,240,255,0.3)] p-6 backdrop-blur-xl space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-cyan-500/20">
          <ShieldCheck className="h-5 w-5 text-cyan-400" />
          <h3 className="text-base font-bold text-white tracking-tight">
            {t('dashboard.offerTab.capabilitiesTitle')}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { title: t('dashboard.offerTab.cap1Title'), desc: t('dashboard.offerTab.cap1Desc') },
            { title: t('dashboard.offerTab.cap2Title'), desc: t('dashboard.offerTab.cap2Desc') },
            { title: t('dashboard.offerTab.cap3Title'), desc: t('dashboard.offerTab.cap3Desc') },
            { title: t('dashboard.offerTab.cap4Title'), desc: t('dashboard.offerTab.cap4Desc') },
            { title: t('dashboard.offerTab.cap5Title'), desc: t('dashboard.offerTab.cap5Desc') },
            { title: t('dashboard.offerTab.cap6Title'), desc: t('dashboard.offerTab.cap6Desc') },
          ].map((item) => (
            <div key={item.title} className="p-3.5 rounded-xl bg-[#091332] border border-cyan-500/25 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">{item.title}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Action Button */}
        <div className="pt-3 border-t border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <FileCheck className="h-4 w-4 text-cyan-400" />
            <span>{t('dashboard.offerTab.agreementNote')}</span>
          </div>

          {isAvailable ? (
            isAccepted ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="px-5 py-2.5 rounded-full bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-bold text-xs flex items-center gap-2">
                  <Check className="h-4 w-4 stroke-[3]" />
                  <span>{t('dashboard.offerTab.termsConfirmed')}</span>
                </div>
                {!isArxo ? (
                  setupWaivedOrPaid ? (
                    <div className="px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-400/40 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,240,255,0.15)]">
                      <ShieldCheck className="h-4 w-4 text-cyan-400" />
                      <span>{resolvedSetupFee === 0 ? 'Setup Fee Waived ($0)' : 'Setup Fee Confirmed'}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowPaymentModal(true)}
                      className="px-6 py-2.5 rounded-full text-xs font-bold bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 shadow-[0_0_20px_rgba(0,240,255,0.4)] flex items-center gap-2 cursor-pointer transition-all"
                    >
                      <CreditCard className="h-4 w-4" />
                      <span>{t('dashboard.offerTab.paySetupBtn', { amount: offer.setupFee || defaultSetupFee })}</span>
                    </button>
                  )
                ) : (
                  <div className="px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-400/40 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,240,255,0.15)]">
                    <ShieldCheck className="h-4 w-4 text-cyan-400" />
                    <span>{t('dashboard.offerTab.partnerHandled')}</span>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleAcceptTerms}
                className="px-8 py-2.5 rounded-full text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(217,70,239,0.6)] bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 text-white hover:shadow-[0_0_25px_rgba(217,70,239,0.85)]"
              >
                <span>{submitting ? t('dashboard.offerTab.acceptingBtn') : t('dashboard.offerTab.acceptTermsBtn')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )
          ) : (
            <button
              type="button"
              disabled
              className="px-6 py-2.5 rounded-full text-xs font-semibold bg-slate-900 border border-slate-700/60 text-slate-400 flex items-center gap-2 cursor-not-allowed opacity-75"
            >
              <Clock className="h-3.5 w-3.5 text-amber-400/80" />
              <span>{t('dashboard.offerTab.awaitingOfferBtn')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Setup Payment & Payment Method Selector Modal (Only for direct clients, never Arxopay or waived $0) */}
      {!isArxo && !setupWaivedOrPaid && (
        <SetupPaymentModal
          isOpen={showPaymentModal}
          onClose={() => setShowPaymentModal(false)}
          amount={resolvedSetupFee}
          merchantRefId={merchant?.refId}
          merchantLegalName={merchant?.legalName || merchant?.fullName}
          merchantEmail={merchant?.businessEmail}
          websiteDomain={merchant?.websiteDomain || merchant?.website}
        />
      )}
    </div>
  )
}
