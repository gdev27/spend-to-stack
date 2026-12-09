import { Text, type TextProps, type TextStyle } from 'react-native'

import { FONT_SANS, FONT_SANS_MEDIUM, FONT_SANS_SEMIBOLD, FONT_SERIF } from '@/features/shell/data-access/use-theme'

const SANS = {
  medium: FONT_SANS_MEDIUM,
  regular: FONT_SANS,
  semibold: FONT_SANS_SEMIBOLD,
} as const

export function AppText({
  serif,
  style,
  weight = 'regular',
  ...props
}: TextProps & { serif?: boolean; weight?: keyof typeof SANS }) {
  const font: TextStyle = {
    fontFamily: serif ? FONT_SERIF : SANS[weight],
  }
  return <Text {...props} style={[font, style]} />
}
