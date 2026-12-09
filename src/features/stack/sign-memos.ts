import { getAddMemoInstruction } from '@solana-program/memo'
import {
  address,
  appendTransactionMessageInstruction,
  compileTransaction,
  createTransactionMessage,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Transaction,
} from '@solana/kit'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import type { LedgerEntry } from '@/features/stack/ledger'
import { memoText } from '@/features/stack/roundup'

export const STACK_BATCH_LIMIT = 8

export function pendingStackEntries(entries: LedgerEntry[]): LedgerEntry[] {
  return entries.filter((entry) => !entry.memoSignature && entry.roundup > 0)
}

export async function signRoundupMemos({
  account,
  client,
  entries,
  signTransactions,
  symbol,
}: {
  account: Account
  client: SolanaClient
  entries: LedgerEntry[]
  signTransactions: ReturnType<typeof useMobileWallet>['signTransactions']
  symbol: string
}): Promise<{ id: string; signature: string }[]> {
  const batch = pendingStackEntries(entries).slice(0, STACK_BATCH_LIMIT)
  if (batch.length === 0) {
    throw new Error('No round-ups are waiting to stack.')
  }

  const { value: latestBlockhash } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const feePayer = address(account.address)
  const transactions: Transaction[] = batch.map((entry) => {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (transactionMessage) => setTransactionMessageFeePayer(feePayer, transactionMessage),
      (transactionMessage) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, transactionMessage),
      (transactionMessage) =>
        appendTransactionMessageInstruction(
          getAddMemoInstruction({ memo: memoText(entry, symbol) }),
          transactionMessage,
        ),
    )
    return compileTransaction(message)
  })

  const signed = await signTransactions(transactions)
  if (!Array.isArray(signed) || signed.length !== transactions.length) {
    throw new Error('Wallet did not return a signature for every memo.')
  }

  return batch.map((entry, index) => {
    const signature = getSignatureFromTransaction(signed[index])
    if (!signature) {
      throw new Error('A memo was signed without a signature.')
    }
    return { id: entry.id, signature: String(signature) }
  })
}
