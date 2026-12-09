import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

export async function remindWaiting(body: string) {
  if (Platform.OS !== 'android') return
  const existing = await Notifications.getPermissionsAsync()
  const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync()
  if (!permission.granted) return
  await Notifications.setNotificationChannelAsync('stack', {
    importance: Notifications.AndroidImportance.DEFAULT,
    name: 'Round-ups waiting',
  })
  await Notifications.cancelAllScheduledNotificationsAsync()
  await Notifications.scheduleNotificationAsync({
    content: { body, data: { stack: true }, title: 'Spend-to-Stack' },
    trigger: {
      channelId: 'stack',
      seconds: 2,
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
    },
  })
}

export async function clearReminder() {
  await Notifications.cancelAllScheduledNotificationsAsync()
}
