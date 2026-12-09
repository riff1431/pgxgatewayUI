import type { PaymentDueMerchantGroup, PaymentDueTrancheItem } from '@/lib/adminApi'

export interface PayoutStatementPdfOptions {
  merchant: PaymentDueMerchantGroup
  scopeTitle: string
  scopeTag: 'overdue' | 'today' | 'combined' | 'scheduled'
  brandName?: string
  statementDate?: string
}

function formatMoney(val: number): string {
  return `$${Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export interface BridgeBreakdownRow {
  bridgeCode: string
  bridgeLabel: string
  itemCount: number
  dueTotal: number
  grossTotal: number
}

export function resolveItemBridgeInfo(item: PaymentDueTrancheItem): { code: string; label: string } {
  if (item.bridgeLabel && item.bridgeCode) {
    return { code: item.bridgeCode, label: item.bridgeLabel }
  }
  if (item.transactionId?.startsWith('TXN_PGX_')) {
    return { code: 'legacy_stripe', label: 'Original Stripe (Direct)' }
  }
  return { code: 'legacy_ecom_1', label: 'Early E-Com / Bridge #1' }
}

export function summarizeDueByBridge(items: PaymentDueTrancheItem[]): BridgeBreakdownRow[] {
  const map = new Map<string, BridgeBreakdownRow>()
  for (const item of items) {
    const { code, label } = resolveItemBridgeInfo(item)
    const cur = map.get(code) || {
      bridgeCode: code,
      bridgeLabel: label,
      itemCount: 0,
      dueTotal: 0,
      grossTotal: 0,
    }
    cur.itemCount += 1
    cur.dueTotal = Math.round((cur.dueTotal + Number(item.remainingDueAmount || 0)) * 100) / 100
    if (item.kind === 'hold_release') {
      cur.grossTotal = Math.round((cur.grossTotal + Number(item.grossAmount || 0)) * 100) / 100
    }
    map.set(code, cur)
  }
  return Array.from(map.values()).sort((a, b) => b.dueTotal - a.dueTotal)
}

function summarizeItems(items: PaymentDueTrancheItem[]) {
  let grossTotal = 0
  let feeTotal = 0
  let reserveTotal = 0
  let dueTotal = 0
  let holdDue = 0
  let reserveDue = 0

  for (const item of items) {
    const due = Number(item.remainingDueAmount || 0)
    dueTotal += due
    if (item.kind === 'hold_release') {
      grossTotal += Number(item.grossAmount || 0)
      feeTotal += Number(item.feeAmount || 0)
      reserveTotal += Number(item.reserveAmount || 0)
      holdDue += due
    } else {
      reserveDue += due
    }
  }

  return {
    grossTotal,
    feeTotal,
    reserveTotal,
    dueTotal,
    holdDue,
    reserveDue,
  }
}

export async function downloadMerchantPayoutStatementPdf(options: PayoutStatementPdfOptions): Promise<string> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const { merchant, scopeTitle, scopeTag } = options
  const brand = (options.brandName || 'PGX GATEWAY').replace(/\s+PLATFORM$/i, '').toUpperCase()
  const generatedDate =
    options.statementDate ||
    new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const marginX = 40

  const totals = summarizeItems(merchant.items)
  const docNumber = `STMT-${merchant.merchantRefId}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`

  // Top Enterprise Header Bar
  doc.setFillColor(10, 17, 40)
  doc.rect(0, 0, pageW, 8, 'F')
  doc.setFillColor(0, 212, 230)
  doc.rect(0, 8, pageW, 3.5, 'F')

  // Left Brand Block
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(10, 17, 40)
  doc.text(brand, marginX, 38)

  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('ENTERPRISE MERCHANT SETTLEMENT & PAYOUT DESK', marginX, 52)

  // Right Document Title & Status Pill
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(15, 23, 42)
  const docTitle = scopeTag === 'overdue' ? 'OVERDUE PAYOUT STATEMENT' : 'PAYOUT SETTLEMENT STATEMENT'
  doc.text(docTitle, pageW - marginX, 36, { align: 'right' })

  doc.setFontSize(9.5)
  doc.setTextColor(2, 132, 199)
  doc.text(`#${docNumber}`, pageW - marginX, 51, { align: 'right' })

  const badgeLabel =
    scopeTag === 'overdue'
      ? 'OVERDUE PAYOUT DUE'
      : scopeTag === 'today'
        ? 'DUE FOR SETTLEMENT'
        : 'COMBINED PAYOUT STATEMENT'
  const badgeW = 148
  const badgeH = 20
  const badgeX = pageW - marginX - badgeW
  const badgeY = 60

  if (scopeTag === 'overdue') {
    doc.setFillColor(254, 242, 242)
    doc.setDrawColor(239, 68, 68)
    doc.setTextColor(153, 27, 27)
  } else {
    doc.setFillColor(236, 253, 245)
    doc.setDrawColor(16, 185, 129)
    doc.setTextColor(6, 95, 70)
  }
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 10, 10, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text(badgeLabel, badgeX + badgeW / 2, badgeY + 13, { align: 'center' })

  // Divider
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.75)
  doc.line(marginX, 92, pageW - marginX, 92)

  // Merchant Details & Payout Info Card
  const infoY = 104
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(203, 213, 225)
  doc.roundedRect(marginX, infoY, pageW - marginX * 2, 74, 8, 8, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('MERCHANT / RECIPIENT', marginX + 14, infoY + 18)
  doc.text('STATEMENT PERIOD & METHOD', pageW / 2 + 12, infoY + 18)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(15, 23, 42)
  doc.text(merchant.merchantName || merchant.merchantRefId, marginX + 14, infoY + 35)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(51, 65, 85)
  doc.text(`Ref ID: ${merchant.merchantRefId}`, marginX + 14, infoY + 50)
  if (merchant.merchantEmail) {
    doc.text(`Email: ${merchant.merchantEmail}`, marginX + 14, infoY + 63)
  }

  const methodLabel = merchant.preferredMethod === 'bank_swift' ? 'Bank Wire / SWIFT' : 'Crypto USDC'
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(15, 23, 42)
  doc.text(scopeTitle, pageW / 2 + 12, infoY + 35)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(51, 65, 85)
  doc.text(`Payout Rail: ${methodLabel}   |   Issued: ${generatedDate}`, pageW / 2 + 12, infoY + 50)
  if (merchant.payoutDestination) {
    const destTrunc =
      merchant.payoutDestination.length > 44
        ? `${merchant.payoutDestination.slice(0, 22)}...${merchant.payoutDestination.slice(-14)}`
        : merchant.payoutDestination
    doc.text(`Destination: ${destTrunc}`, pageW / 2 + 12, infoY + 63)
  }

  // 4 Summary KPI Boxes
  const kpiY = infoY + 88
  const gap = 10
  const boxW = (pageW - marginX * 2 - gap * 3) / 4
  const boxH = 52

  const kpis: Array<{
    label: string
    value: string
    fill: [number, number, number]
    border: [number, number, number]
    valColor: [number, number, number]
  }> = [
    {
      label: 'HOLD GROSS VOLUME',
      value: formatMoney(totals.grossTotal),
      fill: [248, 250, 252],
      border: [203, 213, 225],
      valColor: [15, 23, 42],
    },
    {
      label: 'PROCESSING FEES',
      value: `-${formatMoney(totals.feeTotal)}`,
      fill: [255, 251, 235],
      border: [252, 211, 77],
      valColor: [180, 83, 9],
    },
    {
      label: 'ROLLING RESERVE',
      value: totals.reserveDue > 0 ? `+${formatMoney(totals.reserveDue)} Rel.` : formatMoney(totals.reserveTotal),
      fill: [250, 245, 255],
      border: [216, 180, 254],
      valColor: [126, 34, 206],
    },
    {
      label: `TOTAL OWED (${merchant.itemCount} ITEMS)`,
      value: formatMoney(merchant.totalDue),
      fill: [236, 253, 245],
      border: [16, 185, 129],
      valColor: [6, 95, 70],
    },
  ]

  kpis.forEach((k, idx) => {
    const bx = marginX + idx * (boxW + gap)
    doc.setFillColor(...k.fill)
    doc.setDrawColor(...k.border)
    doc.roundedRect(bx, kpiY, boxW, boxH, 6, 6, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.setTextColor(100, 116, 139)
    doc.text(k.label, bx + 10, kpiY + 17)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12.5)
    doc.setTextColor(...k.valColor)
    doc.text(k.value, bx + 10, kpiY + 38)
  })

  // Itemized Breakdown Table (with Gateway / Bridge Summary)
  const bridgeSummary = summarizeDueByBridge(merchant.items)
  let tableStartY = kpiY + boxH + 16

  if (bridgeSummary.length > 0) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(71, 85, 105)
    const summaryText = bridgeSummary
      .map((b) => `${b.bridgeLabel}: ${formatMoney(b.dueTotal)} (${b.itemCount})`)
      .join('   |   ')
    doc.text(`BY GATEWAY / BRIDGE:  ${summaryText}`, marginX, tableStartY + 4, {
      maxWidth: pageW - marginX * 2,
    })
    tableStartY += 20
  }

  const tableRows = merchant.items.map((item, index) => {
    const releaseLabel =
      item.kind === 'hold_release'
        ? `${item.holdDays ?? 14}d Hold`
        : `${item.reserveRate ?? 10}% Res.`
    const bridgeInfo = resolveItemBridgeInfo(item)
    return [
      String(index + 1),
      item.transactionId,
      item.orderId || item.customerEmail || 'Direct Payment',
      bridgeInfo.label,
      item.dueDate || '-',
      releaseLabel,
      item.kind === 'hold_release' ? formatMoney(item.grossAmount) : '-',
      item.kind === 'hold_release' ? `-${formatMoney(item.feeAmount)}` : '-',
      item.kind === 'hold_release'
        ? formatMoney(item.reserveAmount)
        : `+${formatMoney(item.remainingDueAmount)}`,
      formatMoney(item.remainingDueAmount),
    ]
  })

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 48 },
    head: [[
      '#',
      'Transaction ID',
      'Order / Customer',
      'Gateway / Bridge',
      'Due Date',
      'Type',
      'Gross',
      'Fees',
      'Reserve',
      'Due',
    ]],
    body: tableRows,
    foot: [[
      '',
      'TOTAL',
      `${merchant.items.length} item(s)`,
      '',
      '',
      '',
      formatMoney(totals.grossTotal),
      `-${formatMoney(totals.feeTotal)}`,
      totals.reserveDue > 0 ? `+${formatMoney(totals.reserveDue)}` : formatMoney(totals.reserveTotal),
      formatMoney(merchant.totalDue),
    ]],
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 4.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 95, 70],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center' },
      1: { cellWidth: 74, font: 'courier', fontSize: 6.5 },
      2: { cellWidth: 72 },
      3: { cellWidth: 82 },
      4: { cellWidth: 46, halign: 'center' },
      5: { cellWidth: 44 },
      6: { cellWidth: 44, halign: 'right' },
      7: { cellWidth: 42, halign: 'right' },
      8: { cellWidth: 43, halign: 'right' },
      9: { cellWidth: 48, halign: 'right', fontStyle: 'bold' },
    },
    didDrawPage: () => {
      const pageCount = doc.getNumberOfPages()
      const currentPage = doc.getCurrentPageInfo().pageNumber
      doc.setFontSize(7.5)
      doc.setTextColor(148, 163, 184)
      doc.text(
        `${brand} Settlement Desk · Confidential Merchant Statement (${merchant.merchantRefId})`,
        marginX,
        pageH - 22
      )
      doc.text(`Page ${currentPage} of ${pageCount}`, pageW - marginX, pageH - 22, { align: 'right' })
    },
  })

  const safeRef = (merchant.merchantRefId || 'MERCHANT').replace(/[^A-Za-z0-9_-]/g, '_')
  const safeScope = scopeTag.toUpperCase()
  const filename = `${brand.replace(/\s+/g, '_')}_Statement_${safeRef}_${safeScope}_${new Date().toISOString().slice(0, 10)}.pdf`
  doc.save(filename)
  return filename
}
