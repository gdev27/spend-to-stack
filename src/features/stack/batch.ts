export function packBatches<T>(items: readonly T[], fits: (batch: readonly T[]) => boolean): T[][] {
  if (items.length === 0) return []
  const batches: T[][] = []
  let current: T[] = []

  for (const item of items) {
    if (current.length === 0) {
      if (!fits([item])) throw new Error('A round-up note is too long for one transaction.')
      current = [item]
      continue
    }
    if (fits([...current, item])) {
      current = [...current, item]
      continue
    }
    batches.push(current)
    if (!fits([item])) throw new Error('A round-up note is too long for one transaction.')
    current = [item]
  }

  if (current.length > 0) batches.push(current)
  return batches
}
