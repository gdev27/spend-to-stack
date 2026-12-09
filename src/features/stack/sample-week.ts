import { createLedgerEntry, type LedgerEntry } from './ledger-model.ts'
import { parseSpend } from './roundup.ts'

const SAMPLE: { daysAgo: number; text: string }[] = [
  { daysAgo: 0, text: 'You spent €4.80 at Sample bakery' },
  { daysAgo: 1, text: 'You spent €11.25 at Sample lunch' },
  { daysAgo: 2, text: 'You spent €6.40 at Sample pharmacy' },
  { daysAgo: 3, text: 'You spent €18.90 at Sample market' },
  { daysAgo: 4, text: 'You spent €2.15 at Sample station' },
  { daysAgo: 5, text: 'You spent €3.70 at Sample cafe' },
  { daysAgo: 6, text: 'You spent €14.40 at Sample Rewe' },
]

export function sampleWeekEntries(now = new Date()): LedgerEntry[] {
  return SAMPLE.map((item) => {
    const parsed = parseSpend(item.text)
    if (!parsed) throw new Error(`Sample spend did not parse: ${item.text}`)
    const created = new Date(now)
    created.setHours(12, 0, 0, 0)
    created.setDate(created.getDate() - item.daysAgo)
    return {
      ...createLedgerEntry(item.text, parsed),
      createdAt: created.toISOString(),
      id: `sample-${item.daysAgo}`,
    }
  })
}
