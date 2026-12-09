export function pushDigit(cents: number, digit: number): number {
  if (!Number.isInteger(cents) || cents < 0) return 0
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return cents
  const next = cents * 10 + digit
  if (next > 9_999_999) return cents
  return next
}

export function popDigit(cents: number): number {
  if (!Number.isInteger(cents) || cents <= 0) return 0
  return Math.floor(cents / 10)
}
