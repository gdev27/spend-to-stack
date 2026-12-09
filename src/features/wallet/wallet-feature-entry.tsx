import { ScrollView } from 'react-native'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { RoundupFeature } from '@/features/roundup/roundup-feature'

export function WalletFeatureEntry() {
  return (
    <ShellUiPage>
      <ScrollView contentContainerClassName="pb-10">
        <RoundupFeature />
      </ScrollView>
    </ShellUiPage>
  )
}
