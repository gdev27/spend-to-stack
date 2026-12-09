import { requireNativeModule } from 'expo-modules-core'

type ShareEvent = { text?: string }

type NativeShareText = {
  consumeSharedText: () => string | null
  addListener: (event: 'onShare', listener: (event: ShareEvent) => void) => { remove: () => void }
  removeListeners: (count: number) => void
}

const native: NativeShareText | null = load()

function load(): NativeShareText | null {
  try {
    return requireNativeModule<NativeShareText>('ShareText')
  } catch {
    return null
  }
}

export function consumeSharedText(): string | null {
  return native?.consumeSharedText() ?? null
}

export function addShareListener(listener: (text: string) => void): { remove: () => void } {
  if (!native) return { remove: () => undefined }
  return native.addListener('onShare', (event) => {
    if (event.text) listener(event.text)
  })
}
