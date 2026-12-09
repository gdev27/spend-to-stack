import assert from 'node:assert/strict'
import { test } from 'node:test'

import { packBatches } from './batch.ts'
import { popDigit, pushDigit } from './keypad.ts'
import { buysSentence, describeRoundup, priceAge, stackActionLabel } from './copy.ts'
import { heroFiat, toHomeCurrency } from './hero.ts'
import { entryStatus, markStacked, parseGoal, parseHomeCurrency, parseLedger } from './ledger-model.ts'
import { goalFraction, projectPace } from './pace.ts'
import { sampleWeekEntries } from './sample-week.ts'

test('legacy signatures count as stacked and a bought row stays bought', () => {
  assert.equal(entryStatus({ memoSignature: 'sig' }), 'stacked')
  assert.equal(entryStatus({ signature: 'sent' }), 'stacked')
  assert.equal(entryStatus({ status: 'waiting', signature: 'sent' }), 'stacked')
  assert.equal(entryStatus({ status: 'bought' }), 'bought')
  assert.equal(entryStatus({}), 'waiting')
  const parsed = parseLedger(
    JSON.stringify([
      {
        amount: 14.4,
        createdAt: '2026-12-01T00:00:00.000Z',
        currency: 'EUR',
        id: 'a',
        memoSignature: 'old',
        merchant: 'Rewe',
        roundup: 0.6,
        text: 'You spent €14.40 at Rewe',
      },
    ]),
  )
  assert.equal(parsed.length, 1)
  assert.equal(entryStatus(parsed[0]), 'stacked')
  assert.equal(parseHomeCurrency(undefined), 'EUR')
  assert.equal(parseHomeCurrency('USD'), 'USD')
  assert.equal(parseGoal(undefined), 25)
  assert.equal(parseGoal('0'), 25)
  assert.equal(parseGoal('40.5'), 40.5)
})

test('hero keeps one currency and refuses to add a missing rate', () => {
  const home = heroFiat({ EUR: 1.2, USD: 0.4 }, 'EUR', { EUR: 0.92, USD: 1 })
  assert.equal(home.complete, true)
  assert.equal(home.amount, 1.57)
  const blocked = heroFiat({ EUR: 1.2, USD: 0.4 }, 'EUR', { USD: 1 })
  assert.equal(blocked.complete, false)
  assert.equal(blocked.amount, null)
  assert.equal(toHomeCurrency(1, 'USD', 'EUR', { EUR: 0.92 }), 0.92)
  assert.equal(stackActionLabel(home, 'SOL'), 'Stack €1.57 into SOL')
  assert.equal(stackActionLabel(blocked, 'SOL'), 'Stack €1.20 and $0.40 into SOL')
  assert.equal(stackActionLabel(heroFiat({}, 'EUR', {}), 'SOL'), 'Log a spend')
})

test('a dated span projects a month and a year, and one sitting does not', () => {
  const spanned = projectPace(
    [
      { createdAt: '2026-12-03T12:00:00.000Z', currency: 'EUR', roundup: 1 },
      { createdAt: '2026-12-09T12:00:00.000Z', currency: 'EUR', roundup: 1 },
    ],
    'EUR',
    {},
    100,
  )
  assert.ok(spanned)
  assert.equal(spanned.assumption, 'span')
  assert.equal(spanned.month, 10)
  assert.equal(spanned.note, 'From the spends you logged, not from a bank.')
  assert.equal(spanned.tokens?.month, 0.1)

  const sitting = projectPace(
    [
      { createdAt: '2026-12-09T12:00:00.000Z', currency: 'EUR', roundup: 0.5 },
      { createdAt: '2026-12-09T12:05:00.000Z', currency: 'EUR', roundup: 0.5 },
    ],
    'EUR',
    {},
    null,
  )
  assert.ok(sitting)
  assert.equal(sitting.assumption, 'week')
  assert.equal(sitting.week, 1)
  assert.equal(sitting.month, 30 / 7)
  assert.match(sitting.note, /If every week looked like these spends/)
  assert.equal(sitting.tokens, null)
  assert.equal(goalFraction(2.4, 25), 2.4 / 25)
  assert.equal(goalFraction(null, 25), 0)
  assert.equal(goalFraction(40, 25), 1)
})

test('a missing exchange rate is left out of the pace', () => {
  const pace = projectPace(
    [
      { createdAt: '2026-12-03T12:00:00.000Z', currency: 'EUR', roundup: 1 },
      { createdAt: '2026-12-09T12:00:00.000Z', currency: 'USD', roundup: 1 },
    ],
    'EUR',
    {},
    null,
  )
  assert.ok(pace)
  assert.equal(pace.assumption, 'week')
  assert.deepEqual(pace.excluded, ['USD'])
  assert.equal(pace.week, 1)
})

test('round-up copy names the next whole unit', () => {
  assert.equal(describeRoundup(1440, 'EUR'), '€14.40 spends to the next euro, €15.00. You keep €0.60.')
  assert.match(describeRoundup(1500, 'EUR'), /already a whole euro/)
  assert.match(describeRoundup(1500, 'EUR'), /€14\.01 would keep €0\.99/)
  assert.equal(priceAge('2026-12-09T12:00:00.000Z', Date.parse('2026-12-09T12:02:00.000Z')), '2 min ago')
  assert.equal(buysSentence(0.0184, 'SOL', 130.42, 'EUR', '2 min ago'), 'Buys 0.0184 SOL at €130.42 · 2 min ago')
})

test('batches split when the next item does not fit', () => {
  const batches = packBatches([1, 2, 3], (batch) => batch.reduce((sum, item) => sum + item, 0) <= 3)
  assert.deepEqual(batches, [[1, 2], [3]])
  assert.throws(() => packBatches([4], () => false))
})

test('the keypad builds cents and a stack stores the price', () => {
  assert.equal(pushDigit(pushDigit(pushDigit(pushDigit(0, 1), 4), 4), 0), 1440)
  assert.equal(popDigit(1440), 144)
  assert.equal(pushDigit(9_999_999, 1), 9_999_999)
  const [stacked] = markStacked(
    [
      {
        amount: 14.4,
        createdAt: '2026-12-09T12:00:00.000Z',
        currency: 'EUR',
        id: 'a',
        merchant: 'Rewe',
        roundup: 0.6,
        status: 'waiting',
        text: 'You spent €14.40 at Rewe',
      },
    ],
    [{ id: 'a', signature: 'sig' }],
    'solana',
    { EUR: 100 },
    '2026-12-09T12:05:00.000Z',
  )
  assert.equal(stacked?.status, 'stacked')
  assert.equal(stacked?.signature, 'sig')
  assert.equal(stacked?.tokens, 0.006)
  assert.equal(stacked?.fiatPerToken, 100)
})

test('the sample week is seven spends across seven days', () => {
  const entries = sampleWeekEntries(new Date('2026-12-09T18:00:00.000Z'))
  assert.equal(entries.length, 7)
  const roundup = entries.reduce((sum, entry) => sum + entry.roundup, 0)
  assert.equal(Math.round(roundup * 100), 340)
  const times = entries.map((entry) => Date.parse(entry.createdAt))
  const span = (Math.max(...times) - Math.min(...times)) / 86_400_000
  assert.ok(span >= 6)
  assert.equal(
    entries.every((entry) => entry.status === 'waiting' && entry.merchant?.startsWith('Sample ')),
    true,
  )
})
