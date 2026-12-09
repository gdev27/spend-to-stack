import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useMMKVString } from 'react-native-mmkv'
import * as Linking from 'expo-linking'
import { cn } from 'heroui-native/utils'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { AppText } from '@/features/shell/ui/app-text'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { findAsset } from '@/features/stack/assets'
import { describeRoundup, statusWord } from '@/features/stack/copy'
import { explorerUrl } from '@/features/stack/explorer'
import { entryStatus, LEDGER_KEY, ledgerStorage, parseLedger, type LedgerEntry } from '@/features/stack/ledger'
import { formatFiat, formatFiatPrice, formatTokenAmount } from '@/features/stack/roundup'
import { Sheet, tone } from '@/features/stack/ui/chrome'

export function StackFeatureActivity() {
  const { cluster } = useAppCluster()
  const storage = useMemo(() => ledgerStorage(), [])
  const [rawLedger] = useMMKVString(LEDGER_KEY, storage)
  const entries = useMemo(() => parseLedger(rawLedger), [rawLedger])
  const groups = useMemo(() => groupEntries(entries), [entries])
  const [selected, setSelected] = useState<LedgerEntry | null>(null)
  const recorded = selected?.assetId ? findAsset(selected.assetId) : null
  const url = selected?.signature ? explorerUrl(cluster.id, selected.signature) : null

  return (
    <ShellUiPage>
      <AppText className={cn('text-[15px] leading-6', tone.muted)}>
        What you logged, and whether it is on Solana.
      </AppText>
      {entries.length === 0 ? (
        <AppText className={cn('text-[15px] leading-6', tone.ink)}>
          No spends yet. Share a bank or SMS text into Spend-to-Stack, then stack it from home.
        </AppText>
      ) : (
        groups.map((group) => (
          <View className="gap-1" key={group.key}>
            <AppText className={cn('text-[13px]', tone.muted)} weight="semibold">
              {group.title}
            </AppText>
            {group.entries.map((entry) => (
              <Pressable
                accessibilityRole="button"
                className="flex-row items-center gap-3 border-t border-[#E4E0D8] py-3 dark:border-[rgba(244,241,234,0.10)]"
                key={entry.id}
                onPress={() => setSelected(entry)}
              >
                <View className="flex-1 gap-0.5">
                  <AppText className={cn('text-[15px]', tone.ink)} weight="medium">
                    {entry.merchant ?? 'Spend'}
                  </AppText>
                  <AppText className={cn('text-[13px]', tone.muted)}>
                    {`${formatFiat(entry.amount, entry.currency)} spent`}
                  </AppText>
                </View>
                <View className="items-end gap-0.5">
                  <AppText
                    className={cn('text-[15px]', entry.roundup > 0 ? tone.brass : tone.muted)}
                    style={{ fontVariant: ['tabular-nums'] }}
                    weight="semibold"
                  >
                    {formatFiat(entry.roundup, entry.currency)}
                  </AppText>
                  <AppText className={cn('text-[12px]', statusTone(entryStatus(entry)))}>
                    {statusWord(entryStatus(entry))}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </View>
        ))
      )}
      <Sheet onClose={() => setSelected(null)} visible={selected != null}>
        {selected ? (
          <View className="gap-3">
            <AppText className={cn('text-[13px]', statusTone(entryStatus(selected)))} weight="semibold">
              {statusWord(entryStatus(selected))}
            </AppText>
            <AppText className={tone.ink} serif style={{ fontSize: 32, lineHeight: 38 }}>
              {selected.merchant ?? 'Spend'}
            </AppText>
            <AppText className={cn('text-[15px] leading-6', tone.ink)}>
              {describeRoundup(Math.round(selected.amount * 100), selected.currency)}
            </AppText>
            {recorded && selected.fiatPerToken != null && selected.tokens != null ? (
              <AppText className={cn('text-[15px] leading-6', tone.ink)}>
                {`At ${formatFiatPrice(selected.fiatPerToken, selected.currency)} per ${recorded.symbol}, this was ${formatTokenAmount(selected.tokens)} ${recorded.symbol}.`}
              </AppText>
            ) : null}
            {entryStatus(selected) !== 'waiting' && selected.fiatPerToken == null ? (
              <AppText className={cn('text-[15px] leading-6', tone.muted)}>
                The price was not saved with this record.
              </AppText>
            ) : null}
            {url ? (
              <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
                <AppText className={cn('text-[15px]', tone.brass)} weight="semibold">
                  View on Explorer
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </ShellUiPage>
  )
}

function statusTone(status: ReturnType<typeof entryStatus>) {
  if (status === 'stacked') return tone.brass
  if (status === 'bought') return tone.ok
  return tone.muted
}

function groupEntries(entries: readonly LedgerEntry[]) {
  const ordered = entries.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const groups: { entries: LedgerEntry[]; key: string; title: string }[] = []
  for (const entry of ordered) {
    const key = dayKey(entry.createdAt)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.entries.push(entry)
    else groups.push({ entries: [entry], key, title: dayTitle(entry.createdAt) })
  }
  return groups
}

function dayKey(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'unknown'
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function dayTitle(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown date'
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', weekday: 'short' }).format(date)
}
