const { withAndroidManifest } = require("@expo/config-plugins");

module.exports = function withAndroidNotificationListener(config) {
  return withAndroidManifest(config, async (config) => {
    let androidManifest = config.modResults;

    // Ensure the <application> element exists
    if (!androidManifest.manifest.application) {
      androidManifest.manifest.application = [{}];
    }
    const mainApplication = androidManifest.manifest.application[0];

    // Initialize service array if it doesn't exist
    mainApplication.service = mainApplication.service || [];

    // The service class name provided by react-native-android-notification-listener
    const serviceName = "com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener";
    
    // Check if the service is already declared
    const serviceExists = mainApplication.service.some(
      (s) => s.$ && s.$["android:name"] === serviceName
    );

    if (!serviceExists) {
      mainApplication.service.push({
        $: {
          "android:name": serviceName,
          "android:label": "RNAndroidNotificationListener",
          "android:permission": "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE",
          "android:exported": "true",
        },
        "intent-filter": [
          {
            action: [
              {
                $: {
                  "android:name": "android.service.notification.NotificationListenerService",
                },
              },
            ],
          },
        ],
      });
    }

    return config;
  });
};
