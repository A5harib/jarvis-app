import { AppRegistry, DeviceEventEmitter } from 'react-native';
import { registerRootComponent } from 'expo';
import RNAndroidNotificationListener, {
  RNAndroidNotificationListenerHeadlessJsName,
} from 'react-native-android-notification-listener';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from './App';

// Headless background service for Android notification listening
const headlessNotificationListener = async ({ notification }) => {
  if (notification) {
    try {
      const data = JSON.parse(notification);

      // Verify that notification forwarding is enabled and a userId exists
      const enabled = await AsyncStorage.getItem('@jarvis_notifications_enabled');
      const userId = await AsyncStorage.getItem('@jarvis_user_id');

      if (enabled === 'true' && userId) {
        const payload = {
          userId: userId,
          app: data.app || 'unknown',
          title: data.title || '',
          text: data.text || '',
          timestamp: Date.now(),
        };

        // Cache the notification locally
        const historyStr = await AsyncStorage.getItem('@jarvis_notification_history');
        let history = [];
        if (historyStr) {
          history = JSON.parse(historyStr);
        }
        
        // Avoid duplicate saves — Android fires multiple events for the same notification
        // (group updates, redraws, ongoing notification refreshes).
        // Check last 5 entries with a 5-second window.
        const isDuplicate = history.slice(0, 5).some(
          (h) =>
            h.app === payload.app &&
            h.title === payload.title &&
            h.text === payload.text &&
            Math.abs(h.timestamp - payload.timestamp) < 5000
        );

        if (!isDuplicate) {
          history.unshift(payload);
          if (history.length > 50) {
            history = history.slice(0, 50);
          }
          await AsyncStorage.setItem('@jarvis_notification_history', JSON.stringify(history));

          // Dispatch event to active components in the foreground
          DeviceEventEmitter.emit('NotificationReceived', payload);

          // Transmit JSON to Jarvis web API
          try {
            await fetch('https://jarvis-web-rust.vercel.app/api/notifications', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            });
          } catch (fetchErr) {
            console.warn('Failed to transmit notification to Jarvis API:', fetchErr);
          }
        }
      }
    } catch (err) {
      console.error('Headless notification parser error:', err);
    }
  }
};

// Register background headless listener service (only executed on Android when app is closed/backgrounded)
AppRegistry.registerHeadlessTask(
  RNAndroidNotificationListenerHeadlessJsName,
  () => headlessNotificationListener
);

// Register standard Expo entry component
registerRootComponent(App);
