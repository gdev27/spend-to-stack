import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  capUsdcSpend,
  fiatToUsd,
  formatBaseUnits,
  formatFiat,
  memoText,
  parseSpend,
  pendingRoundupsByCurrency,
  readOnchainTokenPriceUsd,
  readSimplePrice,
  roundupCents,
  SIMULATED_SPEND,
  tokensForRoundup,
  usdcBaseUnits,
} from './roundup.ts'

test('simulated Rewe spend rounds €14.40 up by €0.60', () => {
  const parsed = parseSpend(SIMULATED_SPEND)
  assert.equal(SIMULATED_SPEND, 'You spent €14.40 at Rewe')
  assert.ok(parsed)
  assert.equal(parsed.currency, 'EUR')
  assert.equal(parsed.amount, 14.4)
  assert.equal(parsed.cents, 1440)
  assert.equal(parsed.roundup, 0.6)
  assert.equal(parsed.merchant, 'Rewe')
  assert.equal(formatFiat(parsed.roundup, parsed.currency), '€0.60')
  assert.equal(roundupCents(parsed.cents), 60)
})

function ceilMinusAmountCents(cents: number) {
  const amount = cents / 100
  return Math.round((Math.ceil(amount) - amount) * 100)
}

test('roundup is ceil(amount) - amount in whole currency units', () => {
  for (const cents of [0, 1, 40, 100, 1440, 1500, 9999, 10001]) {
    assert.equal(roundupCents(cents), ceilMinusAmountCents(cents))
  }
  assert.equal(roundupCents(1440), 60)
  assert.equal(roundupCents(1500), 0)
  assert.throws(() => roundupCents(-1))
  assert.throws(() => roundupCents(1.5))
})

test('parses dollar and pound amounts', () => {
  const dollars = parseSpend('You spent $14.40 at the cafe')
  const pounds = parseSpend('£9.99 at Tesco')
  assert.equal(dollars?.currency, 'USD')
  assert.equal(dollars?.amount, 14.4)
  assert.equal(dollars?.roundup, 0.6)
  assert.equal(dollars?.merchant, 'the cafe')
  assert.equal(pounds?.currency, 'GBP')
  assert.equal(pounds?.amount, 9.99)
  assert.equal(pounds?.roundup, 0.01)
  assert.equal(pounds?.merchant, 'Tesco')
})

test('parses European decimal commas and trailing currency codes', () => {
  const euro = parseSpend('14,40 € at Aldi')
  const coded = parseSpend('USD 3.10 at Cafe Nero')
  assert.equal(euro?.amount, 14.4)
  assert.equal(euro?.roundup, 0.6)
  assert.equal(euro?.currency, 'EUR')
  assert.equal(coded?.amount, 3.1)
  assert.equal(coded?.roundup, 0.9)
  assert.equal(coded?.currency, 'USD')
  assert.equal(coded?.merchant, 'Cafe Nero')
  assert.equal(parseSpend('14,40 EUR')?.amount, 14.4)
  assert.equal(parseSpend('14,40 EUR')?.currency, 'EUR')
  assert.equal(parseSpend('14,40 EUR')?.roundup, 0.6)
})

test('whole amounts have a zero round-up and junk text does not parse', () => {
  assert.equal(parseSpend('€15')?.roundup, 0)
  assert.equal(parseSpend('€15.00 at Rewe')?.roundup, 0)
  assert.equal(parseSpend('no money here'), null)
  assert.equal(parseSpend(''), null)
})

test('refuses a missing or non-positive CoinGecko price', () => {
  assert.equal(tokensForRoundup(0.6, 120), 0.005)
  assert.throws(() => tokensForRoundup(0.6, 0))
  assert.throws(() => tokensForRoundup(0.6, Number.NaN))
  assert.equal(readSimplePrice({ solana: { eur: 180.25 } }, 'solana', 'eur'), 180.25)
  assert.equal(readSimplePrice({ solana: { eur: 0 } }, 'solana', 'eur'), null)
  assert.equal(readSimplePrice({ solana: {} }, 'solana', 'eur'), null)
  assert.equal(readSimplePrice(null, 'solana', 'eur'), null)
  assert.equal(
    readOnchainTokenPriceUsd(
      {
        data: {
          attributes: {
            token_prices: { DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: '0.000021' },
          },
        },
      },
      'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    ),
    0.000021,
  )
  assert.equal(readOnchainTokenPriceUsd({ data: { attributes: { token_prices: { mint: '0' } } } }, 'mint'), null)
  assert.equal(readOnchainTokenPriceUsd({}, 'mint'), null)
})

test('converts fiat to USDC base units from a CoinGecko price and caps at the wallet balance', () => {
  assert.equal(fiatToUsd(1.5, 0.5), 3)
  assert.throws(() => fiatToUsd(1, 0))
  assert.equal(usdcBaseUnits(0.6, 1), 600_000n)
  assert.throws(() => usdcBaseUnits(0.6, 0))
  assert.equal(capUsdcSpend(600_000n, 1_000_000n), 600_000n)
  assert.equal(capUsdcSpend(600_000n, 100_000n), 100_000n)
  assert.equal(formatBaseUnits(600_000n, 6), '0.6')
  assert.equal(formatBaseUnits(1_500_000n, 6), '1.5')
})

test('pending totals skip signed rows and zero round-ups', () => {
  const totals = pendingRoundupsByCurrency([
    { currency: 'EUR', roundup: 0.6 },
    { currency: 'EUR', roundup: 0.4 },
    { currency: 'EUR', roundup: 0 },
    { currency: 'USD', memoSignature: 'sig', roundup: 0.2 },
    { currency: 'USD', signature: 'sent', roundup: 0.3 },
    { currency: 'USD', roundup: 0.4, status: 'stacked' },
    { currency: 'GBP', roundup: 0.5, status: 'bought' },
    { currency: 'GBP', roundup: 0.01 },
  ])
  assert.deepEqual(totals, { EUR: 1, GBP: 0.01 })
})

test('memo text records the round-up and stays within the memo program', () => {
  const memo = memoText({ currency: 'EUR', id: 'abc', merchant: 'Rewe', roundup: 0.6 }, 'SOL')
  assert.equal(memo, 'Spend-to-Stack €0.60 at Rewe -> SOL #abc')
  assert.ok(new TextEncoder().encode(memo).length < 566)
})
