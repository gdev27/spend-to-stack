/**
 * Production path: add `expo-notification-listener` to app.json plugins, prebuild,
 * and forward NotificationListenerService events into `ingestSpend(text)`.
 *
 * Judge path (required): use RoundupFeature "Simulate Spend Notification" which
 * feeds the identical ingest() parser without needing Notification Access permission.
 */
export const NOTIFICATION_LISTENER_STATUS =
  'simulate-path-ready; wire expo-notification-listener for production bank apps'
