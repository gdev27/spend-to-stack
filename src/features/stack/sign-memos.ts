import { getAddMemoInstruction } from '@solana-program/memo'
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  compileTransactionMessage,
  createTransactionMessage,
  getBase58Decoder,
  getBase64Decoder,
  getCompiledTransactionMessageEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Blockhash,
  type Lamports,
  type TransactionMessageBytesBase64,
} from '@solana/kit'
import type { Account, useMobileWallet } from '@wallet-ui/react-native-kit'

import type { SolanaClient } from '@/features/cluster/data-access/create-solana-client'
import { packBatches } from '@/features/stack/batch'
import type { LedgerEntry } from '@/features/stack/ledger-model'
import { memoText, roundupStatus } from '@/features/stack/roundup'
import { assertCanPayTransactionFee } from '@/features/wallet/util/assert-can-pay-transaction-fee'

const PACKET_DATA_SIZE = 1232
const SIGNATURE_OVERHEAD = 65
const ESTIMATE_PAYER = address('11111111111111111111111111111111')
const ESTIMATE_BLOCKHASH = {
  blockhash: '11111111111111111111111111111111' as Blockhash,
  lastValidBlockHeight: 0n,
}

type Lifetime = {
  blockhash: Blockhash
  lastValidBlockHeight: bigint
}

export function pendingStackEntries(entries: readonly LedgerEntry[]): LedgerEntry[] {
  return entries.filter((entry) => roundupStatus(entry) === 'waiting' && entry.roundup > 0)
}

function oldestFirst(entries: readonly LedgerEntry[]): LedgerEntry[] {
  return pendingStackEntries(entries)
    .slice()
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
}

function memoMessage(batch: readonly LedgerEntry[], symbol: string, feePayer: Address, lifetime: Lifetime) {
  const instructions = batch.map((entry) => getAddMemoInstruction({ memo: memoText(entry, symbol) }))
  return pipe(
    createTransactionMessage({ version: 0 }),
    (transaction) => setTransactionMessageFeePayer(feePayer, transaction),
    (transaction) => setTransactionMessageLifetimeUsingBlockhash(lifetime, transaction),
    (transaction) => appendTransactionMessageInstructions(instructions, transaction),
  )
}

function fits(batch: readonly LedgerEntry[], symbol: string, feePayer: Address, lifetime: Lifetime): boolean {
  const encoded = getCompiledTransactionMessageEncoder().encode(
    compileTransactionMessage(memoMessage(batch, symbol, feePayer, lifetime)),
  )
  return encoded.length + SIGNATURE_OVERHEAD <= PACKET_DATA_SIZE
}

export function planStackBatches(entries: readonly LedgerEntry[], symbol: string): LedgerEntry[][] {
  return packBatches(oldestFirst(entries), (batch) => fits(batch, symbol, ESTIMATE_PAYER, ESTIMATE_BLOCKHASH))
}

function signatureString(value: unknown): string {
  if (typeof value === 'string' && value.length > 0) return value
  if (value instanceof Uint8Array) {
    const text = getBase58Decoder().decode(value)
    if (text) return text
  }
  throw new Error('Wallet did not return a signature.')
}

export async function sendRoundupStack({
  account,
  client,
  entries,
  signAndSendTransactions,
  symbol,
}: {
  account: Account
  client: SolanaClient
  entries: readonly LedgerEntry[]
  signAndSendTransactions: ReturnType<typeof useMobileWallet>['signAndSendTransactions']
  symbol: string
}): Promise<{ id: string; signature: string }[]> {
  const waiting = oldestFirst(entries)
  if (waiting.length === 0) throw new Error('No round-ups are waiting to stack.')

  const {
    context: { slot },
    value: latestBlockhash,
  } = await client.rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const feePayer = address(account.address)
  const batches = packBatches(waiting, (batch) => fits(batch, symbol, feePayer, latestBlockhash))
  const messages = batches.map((batch) => memoMessage(batch, symbol, feePayer, latestBlockhash))

  let feeTotal = 0n
  for (const message of messages) {
    const encoded = getCompiledTransactionMessageEncoder().encode(compileTransactionMessage(message))
    const { value: fee } = await client.rpc
      .getFeeForMessage(getBase64Decoder().decode(encoded) as TransactionMessageBytesBase64, {
        commitment: 'confirmed',
      })
      .send()
    if (fee == null) throw new Error('Unable to estimate the transaction fee. Try again.')
    feeTotal += fee
  }
  const { value: balance } = await client.rpc.getBalance(feePayer, { commitment: 'confirmed' }).send()
  assertCanPayTransactionFee({ balance, fee: feeTotal as Lamports })

  const signatures = await signAndSendTransactions(
    messages.map((message) => compileTransaction(message)),
    slot,
  )
  if (!Array.isArray(signatures) || signatures.length !== messages.length) {
    throw new Error('Wallet did not return a signature for every transaction.')
  }

  return batches.flatMap((batch, index) => {
    const signature = signatureString(signatures[index])
    return batch.map((entry) => ({ id: entry.id, signature }))
  })
}
