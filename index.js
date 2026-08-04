import { AppRegistry } from 'react-native';
import { registerRootComponent } from 'expo';
import { RNAndroidNotificationListenerHeadlessJsName } from 'react-native-android-notification-listener';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from './App';
import { saveAndForward, ENABLED_KEY, USER_ID_KEY } from './notificationStore';

// Headless background service for Android notification listening.
// This runs in a separate JS context from the UI when the app is backgrounded or
// killed, so it cannot emit events to the running app. The UI re-reads
// AsyncStorage on foreground instead.
const headlessNotificationListener = async ({ notification }) => {
  if (!notification) return;

  try {
    const data = JSON.parse(notification);

    const enabled = await AsyncStorage.getItem(ENABLED_KEY);
    const userId = await AsyncStorage.getItem(USER_ID_KEY);

    if (enabled !== 'true' || !userId) return;

    await saveAndForward({
      userId,
      app: data.app || 'unknown',
      title: data.title || '',
      text: data.text || '',
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error('Headless notification parser error:', err);
  }
};

// Register background headless listener service (Android only, runs when app is closed/backgrounded)
AppRegistry.registerHeadlessTask(
  RNAndroidNotificationListenerHeadlessJsName,
  () => headlessNotificationListener
);

// Register standard Expo entry component
registerRootComponent(App);
