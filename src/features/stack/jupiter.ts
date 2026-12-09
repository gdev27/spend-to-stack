import {
  getBase64Decoder,
  getBase64Encoder,
  getTransactionCodec,
  type Transaction,
} from '@solana/kit'
import type { useMobileWallet } from '@wallet-ui/react-native-kit'

import { postJson, requestJson } from '@/features/stack/api'
import { USDC_MINT } from '@/features/stack/assets'

export type JupiterOrder = {
  errorMessage?: string
  inAmount?: string
  inputMint?: string
  outAmount?: string
  outputMint?: string
  priceImpactPct?: string
  requestId?: string
  router?: string
  transaction?: string | null
}

export type JupiterExecute = {
  error?: string
  signature?: string
  status?: string
}

export async function fetchUsdcSwapOrder({
  amount,
  outputMint,
  taker,
}: {
  amount: bigint
  outputMint: string
  taker: string
}): Promise<JupiterOrder> {
  const params = new URLSearchParams({
    amount: amount.toString(),
    inputMint: USDC_MINT,
    outputMint,
    slippageBps: '50',
    taker,
  })
  return requestJson<JupiterOrder>(`/quote?${params.toString()}`)
}

export async function signAndExecuteSwap({
  order,
  signTransactions,
}: {
  order: JupiterOrder
  signTransactions: ReturnType<typeof useMobileWallet>['signTransactions']
}): Promise<string> {
  if (!order.transaction || !order.requestId) {
    throw new Error(order.errorMessage || 'Jupiter returned no transaction to sign.')
  }

  const codec = getTransactionCodec()
  const transaction = codec.decode(getBase64Encoder().encode(order.transaction)) as Transaction
  const signed = await signTransactions(transaction)
  const signedTransaction = getBase64Decoder().decode(codec.encode(signed))
  const result = await postJson<JupiterExecute>('/quote', {
    requestId: order.requestId,
    signedTransaction,
  })
  if (result.status !== 'Success' || !result.signature) {
    throw new Error(result.error || 'Jupiter did not land the swap.')
  }
  return result.signature
}
