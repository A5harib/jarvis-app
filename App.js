import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  ScrollView,
  SafeAreaView,
  StatusBar as RNStatusBar,
  Modal,
  Switch,
  Animated,
  Easing,
  Platform,
  ActivityIndicator,
  Alert,
  AppState,
  RefreshControl,
  FlatList,
  Dimensions
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Settings as SettingsIcon,
  Shield,
  Activity,
  Database,
  ArrowRight,
  Sparkles,
  Trash2,
  Lock,
  ExternalLink,
  AlertCircle,
  X,
  Check,
  ChevronRight,
  FileText
} from 'lucide-react-native';
import { useFonts, Syne_400Regular, Syne_700Bold, Syne_800ExtraBold } from '@expo-google-fonts/syne';
import { PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import RNAndroidNotificationListener from 'react-native-android-notification-listener';
import { saveAndForward, readHistory, ENABLED_KEY, USER_ID_KEY, HISTORY_KEY } from './notificationStore';

const { width } = Dimensions.get('window');
const isAndroid = Platform.OS === 'android';
const hasNativeModule = isAndroid && RNAndroidNotificationListener;

const JarvisCircleLogo = ({ size = 24, glow = false, darkColor = '#120c0c', coreColor = '#dc2626' }) => {
  return (
    <View style={{
      width: size,
      height: size,
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      {/* Outer segmented/dashed border */}
      <View style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: size > 30 ? 2.5 : 1.5,
        borderColor: darkColor,
        borderStyle: 'dashed',
        opacity: 0.8,
      }} />
      {/* Inner solid ring */}
      <View style={{
        position: 'absolute',
        width: size * 0.7,
        height: size * 0.7,
        borderRadius: (size * 0.7) / 2,
        borderWidth: size > 30 ? 2 : 1,
        borderColor: darkColor,
        opacity: 0.5,
      }} />
      {/* Center glowing core dot */}
      <View style={{
        width: size * 0.35,
        height: size * 0.35,
        borderRadius: (size * 0.35) / 2,
        backgroundColor: coreColor,
        shadowColor: coreColor,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: glow ? 0.9 : 0,
        shadowRadius: glow ? size * 0.3 : 0,
        elevation: glow ? 5 : 0,
      }} />
    </View>
  );
};

export default function App() {
  // Load fonts
  const [fontsLoaded] = useFonts({
    'Syne-Regular': Syne_400Regular,
    'Syne-Bold': Syne_700Bold,
    'Syne-ExtraBold': Syne_800ExtraBold,
    'PlusJakarta-Regular': PlusJakartaSans_400Regular,
    'PlusJakarta-SemiBold': PlusJakartaSans_600SemiBold,
    'PlusJakarta-Bold': PlusJakartaSans_700Bold,
  });

  // State
  const [enabled, setEnabled] = useState(false);
  const [userId, setUserId] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [isPermissionGranted, setIsPermissionGranted] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedKey, setExpandedKey] = useState(null);

  // Modal displays
  const [showSettings, setShowSettings] = useState(false);
  const [showUserIdModal, setShowUserIdModal] = useState(false);
  const [tempUserId, setTempUserId] = useState('');
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // Mock Notification Simulator State
  const [mockApp, setMockApp] = useState('WhatsApp');
  const [mockTitle, setMockTitle] = useState('Skibidi');
  const [mockText, setMockText] = useState("Let's hook this up to our main model!");
  const [simulating, setSimulating] = useState(false);

  // Animation Refs
  const pulseAnim1 = useRef(new Animated.Value(0)).current;
  const pulseAnim2 = useRef(new Animated.Value(0)).current;

  // Check Android Permission
  const checkAndroidPermission = useCallback(async () => {
    if (hasNativeModule) {
      try {
        const status = await RNAndroidNotificationListener.getPermissionStatus();
        setIsPermissionGranted(status === 'authorized');
        return status === 'authorized';
      } catch (e) {
        console.warn('Native permission check error:', e);
      }
    }
    return false;
  }, []);

  // Request Android Permission
  const requestAndroidPermission = useCallback(async () => {
    if (hasNativeModule) {
      try {
        await RNAndroidNotificationListener.requestPermission();
      } catch (e) {
        console.warn('Native permission request error:', e);
      }
    } else {
      Alert.alert('Unavailable', 'Notification Interceptor is only available on native Android devices.');
    }
  }, []);

  // The headless listener runs in a separate JS context and cannot notify this one,
  // so the feed is refreshed by re-reading storage on mount, on foreground, and on pull.
  const refreshHistory = useCallback(async () => {
    setNotifications(await readHistory());
  }, []);

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshHistory();
    await checkAndroidPermission();
    setRefreshing(false);
  }, [refreshHistory, checkAndroidPermission]);

  // Load configuration and notification feed history
  const loadAppData = useCallback(async () => {
    try {
      const storedEnabled = await AsyncStorage.getItem(ENABLED_KEY);
      const storedUserId = await AsyncStorage.getItem(USER_ID_KEY);

      if (storedEnabled !== null) {
        setEnabled(storedEnabled === 'true');
      }
      if (storedUserId !== null) {
        setUserId(storedUserId);
        setTempUserId(storedUserId);
      }
      await refreshHistory();
    } catch (e) {
      console.warn('Error loading app data:', e);
    }
  }, [refreshHistory]);

  // Initial setup and foreground listener. Mounts once — a re-subscribing effect
  // would tear down and rebuild the listener on every app state change.
  useEffect(() => {
    loadAppData();
    checkAndroidPermission();

    const prevState = { current: AppState.currentState };

    const handleAppStateChange = async (nextAppState) => {
      if (/inactive|background/.test(prevState.current) && nextAppState === 'active') {
        await checkAndroidPermission();
        await refreshHistory();
      }
      prevState.current = nextAppState;
    };

    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);
    return () => appStateSubscription.remove();
  }, [loadAppData, checkAndroidPermission, refreshHistory]);

  // Pulsing animated circles trigger
  useEffect(() => {
    if (enabled) {
      // Loop pulse 1
      Animated.loop(
        Animated.timing(pulseAnim1, {
          toValue: 1,
          duration: 3000,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        })
      ).start();

      // Loop pulse 2 (with staggered delay)
      Animated.loop(
        Animated.sequence([
          Animated.delay(1500),
          Animated.timing(pulseAnim2, {
            toValue: 1,
            duration: 3000,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          })
        ])
      ).start();
    } else {
      pulseAnim1.setValue(0);
      pulseAnim2.setValue(0);
    }
  }, [enabled]);

  // Interpolate pulsing rings
  const scale1 = pulseAnim1.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.8],
  });
  const opacity1 = pulseAnim1.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0, 0.4, 0.15, 0],
  });

  const scale2 = pulseAnim2.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.8],
  });
  const opacity2 = pulseAnim2.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0, 0.4, 0.15, 0],
  });

  // Handle User ID Save
  const handleSaveUserId = async () => {
    const cleanId = tempUserId.trim();
    if (!cleanId) {
      Alert.alert('Invalid User ID', 'Please enter a valid User ID.');
      return;
    }
    try {
      await AsyncStorage.setItem(USER_ID_KEY, cleanId);
      setUserId(cleanId);
      setShowUserIdModal(false);

      // Auto-toggle active listening once User ID is configured
      await AsyncStorage.setItem(ENABLED_KEY, 'true');
      setEnabled(true);

      // On Android, prompt permissions if not granted
      if (isAndroid) {
        const authorized = await checkAndroidPermission();
        if (!authorized) {
          requestAndroidPermission();
        }
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to save User ID.');
    }
  };

  // Toggle notifications active status
  const handleToggleService = async (value) => {
    if (value) {
      // If toggled on but user ID does not exist, prompt setup
      if (!userId) {
        setTempUserId('');
        setShowUserIdModal(true);
        return;
      }

      // Enable service
      await AsyncStorage.setItem(ENABLED_KEY, 'true');
      setEnabled(true);

      if (isAndroid) {
        const authorized = await checkAndroidPermission();
        if (!authorized) {
          requestAndroidPermission();
        }
      }
    } else {
      // Disable service
      await AsyncStorage.setItem(ENABLED_KEY, 'false');
      setEnabled(false);
    }
  };

  // Simulated notification (for iOS or Expo Go testing)
  const handleSimulateNotification = async () => {
    if (!userId) {
      Alert.alert('User ID Required', 'Please configure a Jarvis User ID in Settings first.');
      return;
    }

    setSimulating(true);

    const result = await saveAndForward({
      userId,
      app: mockApp.trim() || 'WhatsApp',
      title: mockTitle.trim() || 'System Notification',
      text: mockText.trim() || 'This is a test notification message.',
      timestamp: Date.now(),
    });

    await refreshHistory();
    setSimulating(false);

    if (result.duplicate) {
      Alert.alert('Skipped', 'An identical notification was logged moments ago.');
    } else if (result.synced) {
      Alert.alert('Simulation Success', 'Notification saved locally and transmitted to the Jarvis API.');
    } else if (result.error) {
      Alert.alert('Partial Success', `Cached locally, but the API post failed: ${result.error}`);
    } else {
      Alert.alert('Partial Success', `Cached locally, but the API returned status ${result.status}.`);
    }
  };

  // Clear feed history
  const handleClearHistory = async () => {
    try {
      await AsyncStorage.removeItem(HISTORY_KEY);
      setNotifications([]);
      setExpandedKey(null);
    } catch (e) {
      Alert.alert('Error', 'Failed to clear history.');
    }
  };

  // Render format for time strings
  const formatTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  // Older records were stored without an `app` field; fall back rather than crash the list.
  const formatAppName = (app) => {
    if (typeof app !== 'string' || !app.trim()) return 'UNKNOWN';
    const trimmed = app.trim();
    return (trimmed.includes('.') ? trimmed.split('.').pop() : trimmed).toUpperCase();
  };

  // Global fonts loaded checker - fallbacks to System fonts if still loading
  const fontDisplay = fontsLoaded ? 'Syne-ExtraBold' : 'System';
  const fontBold = fontsLoaded ? 'PlusJakarta-Bold' : 'System';
  const fontSemiBold = fontsLoaded ? 'PlusJakarta-SemiBold' : 'System';
  const fontRegular = fontsLoaded ? 'PlusJakarta-Regular' : 'System';

  // Feed header: everything above the notification list, hosted by the FlatList
  const feedHeader = (
    <>
      {/* SUBTITLE */}
      <View style={styles.titleContainer}>
        <View style={styles.taglineBadge}>
          <Activity size={11} color="#dc2626" style={styles.activityIcon} />
          <Text style={[styles.taglineText, { fontFamily: fontBold }]}>CONTEXT LISTENING ENGINE</Text>
        </View>
        <Text style={[styles.mainTitle, { fontFamily: fontDisplay }]}>
          COGNITIVE INTERCEPT
        </Text>
        <Text style={[styles.mainDescription, { fontFamily: fontRegular }]}>
          Jarvis reads incoming notification events from your device, buffers logs locally, and syncs vector cues to your active web profile.
        </Text>
      </View>

      {/* PULSING ANIMATED CORE — tapping it toggles the service */}
      <View style={styles.animationSection}>
        <TouchableOpacity
          style={styles.coreWrapper}
          onPress={() => handleToggleService(!enabled)}
          activeOpacity={0.85}
          accessibilityRole="switch"
          accessibilityState={{ checked: enabled }}
          accessibilityLabel={enabled ? 'Jarvis is listening. Tap to stop.' : 'Jarvis is on standby. Tap to start listening.'}
        >
          {/* Ripple Circles */}
          <Animated.View
            style={[styles.rippleCircle, { transform: [{ scale: scale1 }], opacity: opacity1 }]}
            pointerEvents="none"
          />
          <Animated.View
            style={[styles.rippleCircle, { transform: [{ scale: scale2 }], opacity: opacity2 }]}
            pointerEvents="none"
          />

          {/* Center Core Circle */}
          <View style={[styles.centerCore, enabled ? styles.centerCoreActive : styles.centerCoreInactive]}>
            <JarvisCircleLogo size={42} glow={enabled} darkColor="#ffffff" coreColor={enabled ? '#ffffff' : '#e4e4e7'} />
          </View>
        </TouchableOpacity>

        {/* Active listening status details */}
        <View style={styles.statusBadgeContainer}>
          <View style={[styles.statusIndicatorDot, enabled ? styles.statusDotActive : styles.statusDotInactive]} />
          <Text style={[styles.statusText, { fontFamily: fontBold }]}>
            {enabled ? 'ACTIVE & LISTENING' : 'MONITORING STANDBY'}
          </Text>
        </View>
        <Text style={[styles.coreHint, { fontFamily: fontRegular }]}>
          {enabled ? 'Tap the core to stop listening' : 'Tap the core to start listening'}
        </Text>

        {/* Android Permission Warning Banner */}
        {enabled && isAndroid && !isPermissionGranted && (
          <TouchableOpacity
            style={styles.warningBanner}
            onPress={requestAndroidPermission}
            activeOpacity={0.9}
          >
            <AlertCircle size={16} color="#dc2626" style={{ marginRight: 8 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.warningTextTitle, { fontFamily: fontBold }]}>Permission Required</Text>
              <Text style={[styles.warningTextDesc, { fontFamily: fontRegular }]}>
                Jarvis is enabled, but notification access is blocked by the system. Tap here to enable it.
              </Text>
            </View>
            <ChevronRight size={18} color="#dc2626" />
          </TouchableOpacity>
        )}

        {/* User ID Config Summary */}
        {userId ? (
          <View style={styles.userIdCard}>
            <Lock size={13} color="#71717a" style={{ marginRight: 6 }} />
            <Text style={[styles.userIdText, { fontFamily: fontRegular }]}>
              Forwarding to user: <Text style={{ fontFamily: fontBold }}>{userId}</Text>
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.userIdCardWarning, { borderStyle: 'dashed' }]}
            onPress={() => setShowUserIdModal(true)}
          >
            <AlertCircle size={14} color="#dc2626" style={{ marginRight: 6 }} />
            <Text style={[styles.userIdTextWarning, { fontFamily: fontBold }]}>
              Tap to enter Jarvis User ID
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* LOG SECTION */}
      <View style={styles.logHeader}>
        <View style={styles.logHeaderTitleContainer}>
          <Database size={16} color="#120c0c" style={{ marginRight: 6 }} />
          <Text style={[styles.logSectionTitle, { fontFamily: fontDisplay }]}>LOCAL STREAM LOGS</Text>
        </View>
        {notifications.length > 0 && (
          <TouchableOpacity style={styles.clearButton} onPress={handleClearHistory} activeOpacity={0.8}>
            <Trash2 size={14} color="#f43f5e" style={{ marginRight: 4 }} />
            <Text style={[styles.clearButtonText, { fontFamily: fontBold }]}>CLEAR</Text>
          </TouchableOpacity>
        )}
      </View>
    </>
  );

  // Feed footer: privacy links and copyright
  const feedFooter = (
    <>
      <View style={styles.footerLinks}>
        <TouchableOpacity onPress={() => setShowPrivacy(true)} style={styles.footerLinkItem}>
          <Shield size={13} color="#71717a" style={{ marginRight: 4 }} />
          <Text style={[styles.footerLinkText, { fontFamily: fontRegular }]}>Privacy Policy</Text>
        </TouchableOpacity>
        <Text style={styles.footerDivider}>•</Text>
        <TouchableOpacity onPress={() => setShowTerms(true)} style={styles.footerLinkItem}>
          <FileText size={13} color="#71717a" style={{ marginRight: 4 }} />
          <Text style={[styles.footerLinkText, { fontFamily: fontRegular }]}>Terms of Service</Text>
        </TouchableOpacity>
      </View>
      <Text style={[styles.copyrightText, { fontFamily: fontRegular }]}>Jarvis OS © 2026. All rights reserved.</Text>
    </>
  );

  const emptyFeed = (
    <View style={styles.emptyFeed}>
      <Database size={32} color="#d4d4d8" style={{ marginBottom: 12 }} />
      <Text style={[styles.emptyFeedTitle, { fontFamily: fontBold }]}>Buffer is Empty</Text>
      <Text style={[styles.emptyFeedSub, { fontFamily: fontRegular }]}>
        {enabled
          ? 'Listening... Incoming notifications will display here.'
          : 'Service is off. Tap the core above to start listening.'}
      </Text>
    </View>
  );

  const renderNotification = ({ item }) => {
    const key = `${item.timestamp}-${item.title}`;
    const isExpanded = expandedKey === key;

    return (
      <TouchableOpacity
        style={styles.notificationCard}
        onPress={() => setExpandedKey(isExpanded ? null : key)}
        activeOpacity={0.9}
      >
        <View style={styles.cardHeader}>
          <View style={styles.appBadge}>
            <Text style={[styles.appBadgeText, { fontFamily: fontBold }]}>
              {formatAppName(item.app)}
            </Text>
          </View>
          <View style={styles.cardHeaderRight}>
            <View style={[styles.syncDot, item.synced ? styles.syncDotOk : styles.syncDotPending]} />
            <Text style={[styles.syncLabel, { fontFamily: fontRegular }]}>
              {item.synced ? 'Synced' : 'Not synced'}
            </Text>
            <Text style={[styles.cardTime, { fontFamily: fontRegular }]}>
              {formatTime(item.timestamp)}
            </Text>
          </View>
        </View>
        <Text style={[styles.cardTitleText, { fontFamily: fontBold }]}>
          {item.title || 'No Title'}
        </Text>
        <Text
          style={[styles.cardBodyText, { fontFamily: fontRegular }]}
          numberOfLines={isExpanded ? undefined : 2}
        >
          {item.text || 'No message content.'}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" backgroundColor="#FAF8F8" />

      {/* HEADER SECTION */}
      <View style={styles.header}>
        <View style={styles.headerLogoContainer}>
          <JarvisCircleLogo size={18} glow={false} />
          <Text style={[styles.headerLogoText, { fontFamily: fontDisplay, marginLeft: 8 }]}>JARVIS</Text>
        </View>
        <TouchableOpacity
          style={styles.settingsButton}
          onPress={() => {
            setTempUserId(userId);
            setShowSettings(true);
          }}
          activeOpacity={0.8}
        >
          <SettingsIcon size={20} color="#120c0c" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={notifications}
        renderItem={renderNotification}
        keyExtractor={(item, index) => `${item.timestamp}-${index}`}
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={feedHeader}
        ListEmptyComponent={emptyFeed}
        ListFooterComponent={feedFooter}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} tintColor="#dc2626" colors={['#dc2626']} />
        }
      />

      {/* 1. SETTINGS DRAWER OVERLAY */}
      <Modal
        visible={showSettings}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowSettings(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.drawerContainer}>
            <View style={styles.drawerHeader}>
              <Text style={[styles.drawerTitle, { fontFamily: fontDisplay }]}>JARVIS SETTINGS</Text>
              <TouchableOpacity onPress={() => setShowSettings(false)} style={styles.closeBtn}>
                <X size={20} color="#120c0c" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.drawerScroll} showsVerticalScrollIndicator={false}>
              
              {/* SERVICE TOGGLE ROW */}
              <View style={styles.settingCard}>
                <View style={styles.settingTextContainer}>
                  <Text style={[styles.settingLabel, { fontFamily: fontBold }]}>Forward to Jarvis</Text>
                  <Text style={[styles.settingSubtext, { fontFamily: fontRegular }]}>
                    Forward incoming notifications to the Jarvis Rust Vercel API.
                  </Text>
                </View>
                <Switch
                  value={enabled}
                  onValueChange={handleToggleService}
                  trackColor={{ false: '#e4e4e7', true: '#fecaca' }}
                  thumbColor={enabled ? '#dc2626' : '#a1a1aa'}
                />
              </View>

              {/* USER ID INPUT SETTING */}
              <View style={styles.userIdSettingSection}>
                <Text style={[styles.settingSectionHeader, { fontFamily: fontBold }]}>ACCOUNT ASSOCIATION</Text>
                <Text style={[styles.settingSubtext, { fontFamily: fontRegular, marginBottom: 8 }]}>
                  The User ID connects this device profile to your web application workspace dashboard.
                </Text>
                
                <View style={styles.userIdRow}>
                  <TextInput
                    style={[styles.userIdInput, { fontFamily: fontRegular }]}
                    value={tempUserId}
                    onChangeText={setTempUserId}
                    placeholder="Enter Jarvis User ID"
                    placeholderTextColor="#a1a1aa"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity 
                    style={styles.saveUserIdBtn}
                    onPress={handleSaveUserId}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.saveUserIdBtnText, { fontFamily: fontBold }]}>SAVE</Text>
                  </TouchableOpacity>
                </View>

                {userId ? (
                  <View style={styles.userIdActiveRow}>
                    <Check size={12} color="#16a34a" style={{ marginRight: 6 }} />
                    <Text style={[styles.userIdActiveText, { fontFamily: fontRegular }]}>
                      Active User ID: <Text style={{ fontFamily: fontBold }}>{userId}</Text>
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* DEVELOPER SIMULATOR SECTION — development builds only */}
              {__DEV__ && (
              <View style={styles.simulatorSection}>
                <View style={styles.simulatorHeader}>
                  <Sparkles size={14} color="#dc2626" style={{ marginRight: 6 }} />
                  <Text style={[styles.settingSectionHeader, { fontFamily: fontBold }]}>NOTIFICATION EMULATOR (DEV)</Text>
                </View>
                <Text style={[styles.settingSubtext, { fontFamily: fontRegular, marginBottom: 12 }]}>
                  Use this simulator to test transmission and database caching without triggering a real device notification.
                </Text>

                <Text style={[styles.inputLabel, { fontFamily: fontBold }]}>APP PACKAGE OR NAME</Text>
                <TextInput
                  style={[styles.simInput, { fontFamily: fontRegular }]}
                  value={mockApp}
                  onChangeText={setMockApp}
                  placeholder="e.g. WhatsApp, Slack, Gmail"
                  placeholderTextColor="#a1a1aa"
                />

                <Text style={[styles.inputLabel, { fontFamily: fontBold }]}>NOTIFICATION SENDER (TITLE)</Text>
                <TextInput
                  style={[styles.simInput, { fontFamily: fontRegular }]}
                  value={mockTitle}
                  onChangeText={setMockTitle}
                  placeholder="e.g. Skibidi, John Doe"
                  placeholderTextColor="#a1a1aa"
                />

                <Text style={[styles.inputLabel, { fontFamily: fontBold }]}>NOTIFICATION CONTENT (BODY)</Text>
                <TextInput
                  style={[styles.simInput, styles.simInputArea, { fontFamily: fontRegular }]}
                  value={mockText}
                  onChangeText={setMockText}
                  placeholder="Type simulated message..."
                  placeholderTextColor="#a1a1aa"
                  multiline={true}
                  numberOfLines={2}
                />

                <TouchableOpacity
                  style={[styles.simulateBtn, simulating && styles.simulateBtnDisabled]}
                  onPress={handleSimulateNotification}
                  disabled={simulating}
                  activeOpacity={0.8}
                >
                  {simulating ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Text style={[styles.simulateBtnText, { fontFamily: fontBold }]}>TRIGGER TEST NOTIFICATION</Text>
                      <ArrowRight size={16} color="#ffffff" />
                    </>
                  )}
                </TouchableOpacity>
              </View>
              )}

              {/* NATIVE SETTINGS NAVIGATION FOR PERMISSIONS */}
              {isAndroid && (
                <View style={styles.nativePermissionsSection}>
                  <Text style={[styles.settingSectionHeader, { fontFamily: fontBold }]}>SYSTEM SETTINGS</Text>
                  <TouchableOpacity
                    style={styles.systemAccessBtn}
                    onPress={requestAndroidPermission}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Shield size={16} color="#120c0c" style={{ marginRight: 8 }} />
                      <Text style={[styles.systemAccessBtnText, { fontFamily: fontBold }]}>Notification Access Permission</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.permissionStatusLabel, { fontFamily: fontRegular, color: isPermissionGranted ? '#16a34a' : '#dc2626' }]}>
                        {isPermissionGranted ? 'Granted' : 'Needed'}
                      </Text>
                      <ChevronRight size={16} color="#a1a1aa" />
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              {/* HOW TO LINK GUIDE */}
              <View style={styles.linkGuideCard}>
                <ExternalLink size={14} color="#dc2626" style={styles.guideIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.guideTitle, { fontFamily: fontBold }]}>How to find your User ID?</Text>
                  <Text style={[styles.guideText, { fontFamily: fontRegular }]}>
                    1. Go to https://jarvis-web-rust.vercel.app and sign up.{'\n'}
                    2. Go to the Workflows section to locate and copy your User ID.{'\n'}
                    3. Paste the token above to pair your device.
                  </Text>
                </View>
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 2. USER ID MODAL DRAWER OVERLAY (TRIGGERED BY INITIAL TOGGLE STATE) */}
      <Modal
        visible={showUserIdModal}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setShowUserIdModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <View style={styles.dialogHeader}>
              <Lock size={18} color="#dc2626" style={{ marginRight: 6 }} />
              <Text style={[styles.dialogTitle, { fontFamily: fontDisplay }]}>ENTER USER ID</Text>
            </View>
            
            <Text style={[styles.dialogDesc, { fontFamily: fontRegular }]}>
              Enter your Jarvis User ID to sync notifications to your active browser profile dashboard.
            </Text>

            <TextInput
              style={[styles.dialogInput, { fontFamily: fontRegular }]}
              value={tempUserId}
              onChangeText={setTempUserId}
              placeholder="e.g. usr_123abc789"
              placeholderTextColor="#a1a1aa"
              autoFocus={true}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.dialogButtonRow}>
              <TouchableOpacity
                style={styles.dialogCancelBtn}
                onPress={() => setShowUserIdModal(false)}
                activeOpacity={0.8}
              >
                <Text style={[styles.dialogCancelText, { fontFamily: fontBold }]}>CANCEL</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.dialogSaveBtn}
                onPress={handleSaveUserId}
                activeOpacity={0.8}
              >
                <Text style={[styles.dialogSaveText, { fontFamily: fontBold }]}>ACTIVATE</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* 3. PRIVACY POLICY MODAL */}
      <Modal
        visible={showPrivacy}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowPrivacy(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.termsDrawerContainer}>
            <View style={styles.drawerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Shield size={18} color="#dc2626" style={{ marginRight: 8 }} />
                <Text style={[styles.drawerTitle, { fontFamily: fontDisplay }]}>PRIVACY POLICY</Text>
              </View>
              <TouchableOpacity onPress={() => setShowPrivacy(false)} style={styles.closeBtn}>
                <X size={20} color="#120c0c" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.termsScroll} showsVerticalScrollIndicator={true}>
              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>1. Overview</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                The Jarvis app ("the Application") is built to listen on-device to notification events. It acts as an adapter, translating incoming status notifications into system context variables sent directly to your user account dashboard.
              </Text>
              
              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>2. Data Collection</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                When active notification listening is enabled, the Application queries notification packages, sender names, text content, and timestamps. No private system diagnostics or underlying file directories are read.
              </Text>

              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>3. Data Transmission</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                Data is transferred over a secure TLS connection directly to our notification Vercel endpoint: https://jarvis-web-rust.vercel.app/api/notifications. 
                Data is only forwarded if you input your User ID and manually enable the service.
              </Text>

              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>4. Storage & Buffer</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                The Application retains a local buffer of the last 50 notification events inside encrypted device storage (AsyncStorage) so you can review what notifications were sent. You may clear this history entirely at any time by pressing the "Clear Logs" button in the app.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 4. TERMS OF SERVICE MODAL */}
      <Modal
        visible={showTerms}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowTerms(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.termsDrawerContainer}>
            <View style={styles.drawerHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <FileText size={18} color="#dc2626" style={{ marginRight: 8 }} />
                <Text style={[styles.drawerTitle, { fontFamily: fontDisplay }]}>TERMS OF SERVICE</Text>
              </View>
              <TouchableOpacity onPress={() => setShowTerms(false)} style={styles.closeBtn}>
                <X size={20} color="#120c0c" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.termsScroll} showsVerticalScrollIndicator={true}>
              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>1. Acceptance of Terms</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                By installing and configuring your User ID in the Jarvis application, you agree to these Terms. If you do not agree, please uninstall the Application immediately and disable access.
              </Text>
              
              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>2. Usage Scope</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                The Application is intended to forward contextual snippets for personal productivity. Do not use the app to track data from device profiles without explicit user permission.
              </Text>

              <Text style={[styles.termsHeading, { fontFamily: fontBold }]}>3. Disclaimer</Text>
              <Text style={[styles.termsParagraph, { fontFamily: fontRegular }]}>
                The Application is provided "as is", without warranty of any kind, express or implied. The developers are not responsible for any connectivity charges, data usage, or notification losses caused by OS updates or backend down-times.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8F8', // Warm background matching globals.css
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  
  header: {
    height: 60,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(18, 12, 12, 0.05)',
  },
  headerLogoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLogoText: {
    fontSize: 20,
    fontWeight: '900',
    color: '#120c0c', // globals.css foreground
    marginLeft: 6,
    letterSpacing: -0.5,
  },
  settingsButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#120c0c',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 1.5,
  },
  
  scrollContainer: {
    paddingBottom: 40,
    paddingHorizontal: 24,
  },
  
  titleContainer: {
    marginTop: 24,
    alignItems: 'center',
  },
  taglineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2', // red-50
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#fee2e2', // red-100
    marginBottom: 12,
  },
  activityIcon: {
    marginRight: 5,
  },
  taglineText: {
    fontSize: 11,
    color: '#b91c1c', // red-700
    fontWeight: 'bold',
    letterSpacing: 1.2,
  },
  mainTitle: {
    fontSize: 28,
    color: '#120c0c',
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  mainDescription: {
    fontSize: 14,
    color: '#71717a',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 8,
    maxWidth: width - 80,
  },

  // PULSING ANIMATION SECTION
  animationSection: {
    alignItems: 'center',
    marginVertical: 36,
  },
  coreWrapper: {
    width: 150,
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  rippleCircle: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(220, 38, 38, 0.18)', // red-600/18%
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.3)', // red-500/30%
  },
  centerCore: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  centerCoreActive: {
    backgroundColor: '#dc2626', // active vibrant red
  },
  centerCoreInactive: {
    backgroundColor: '#71717a', // idle gray
  },
  statusBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.06)',
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  statusIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusDotActive: {
    backgroundColor: '#16a34a', // green
  },
  statusDotInactive: {
    backgroundColor: '#a1a1aa', // gray
  },
  statusText: {
    fontSize: 11,
    color: '#120c0c',
    letterSpacing: 0.5,
  },
  coreHint: {
    fontSize: 11,
    color: '#a1a1aa',
    marginTop: 8,
  },


  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff1f2', // rose-50
    borderWidth: 1,
    borderColor: '#ffe4e6', // rose-100
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
    width: '100%',
  },
  warningTextTitle: {
    fontSize: 13,
    color: '#e11d48', // rose-600
    fontWeight: 'bold',
  },
  warningTextDesc: {
    fontSize: 12,
    color: '#e11d48', // rose-600, contrast-safe on rose-50
    lineHeight: 16,
    marginTop: 2,
  },

  userIdCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: 'rgba(18, 12, 12, 0.03)',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  userIdCardWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: '#fff5f5',
    borderWidth: 1,
    borderColor: '#feb2b2',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  userIdText: {
    fontSize: 12,
    color: '#52525b',
  },
  userIdTextWarning: {
    fontSize: 12,
    color: '#c53030',
  },

  // FEED LOGS SECTION
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 12,
  },
  logHeaderTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logSectionTitle: {
    fontSize: 14,
    color: '#120c0c',
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#fff5f5',
    borderRadius: 6,
  },
  clearButtonText: {
    fontSize: 11,
    color: '#e11d48',
    fontWeight: 'bold',
  },

  notificationCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#120c0c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  appBadge: {
    backgroundColor: 'rgba(18, 12, 12, 0.05)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  appBadgeText: {
    fontSize: 11,
    color: '#52525b',
    fontWeight: 'bold',
    letterSpacing: 0.3,
  },
  cardHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  syncDotOk: {
    backgroundColor: '#16a34a',
  },
  syncDotPending: {
    backgroundColor: '#f59e0b',
  },
  syncLabel: {
    fontSize: 11,
    color: '#71717a',
    marginRight: 10,
  },
  cardTime: {
    fontSize: 11,
    color: '#a1a1aa',
  },
  cardTitleText: {
    fontSize: 15,
    color: '#120c0c',
    fontWeight: '700',
    marginBottom: 2,
  },
  cardBodyText: {
    fontSize: 13,
    color: '#52525b',
    lineHeight: 18,
  },

  emptyFeed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#d4d4d8',
  },
  emptyFeedTitle: {
    fontSize: 14,
    color: '#52525b',
    fontWeight: 'bold',
  },
  emptyFeedSub: {
    fontSize: 12,
    color: '#71717a',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 24,
  },

  // FOOTER PRIVACY
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 8,
  },
  footerLinkItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerLinkText: {
    fontSize: 12,
    color: '#71717a',
  },
  footerDivider: {
    marginHorizontal: 12,
    color: '#d4d4d8',
    fontSize: 11,
  },
  copyrightText: {
    fontSize: 11,
    color: '#a1a1aa',
    textAlign: 'center',
  },

  // MODAL OVERLAYS BACKDROP
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 12, 0.45)',
    justifyContent: 'flex-end',
  },

  // SETTINGS SLIDE DRAWER
  drawerContainer: {
    backgroundColor: '#FAF8F8',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(18, 12, 12, 0.05)',
  },
  drawerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#120c0c',
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 4,
    borderRadius: 9999,
    backgroundColor: 'rgba(18, 12, 12, 0.04)',
  },
  drawerScroll: {
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  
  settingCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    padding: 16,
    marginTop: 20,
  },
  settingTextContainer: {
    flex: 1,
    marginRight: 16,
  },
  settingLabel: {
    fontSize: 14,
    color: '#120c0c',
    fontWeight: '700',
  },
  settingSubtext: {
    fontSize: 12,
    color: '#71717a',
    lineHeight: 16,
    marginTop: 2,
  },

  userIdSettingSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    padding: 16,
    marginTop: 12,
  },
  settingSectionHeader: {
    fontSize: 11,
    color: '#52525b',
    fontWeight: 'bold',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  userIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  userIdInput: {
    flex: 1,
    height: 40,
    backgroundColor: '#fafafa',
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.08)',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#120c0c',
    marginRight: 8,
  },
  saveUserIdBtn: {
    height: 40,
    backgroundColor: '#120c0c', // solid dark button
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveUserIdBtnText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  userIdActiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  userIdActiveText: {
    fontSize: 12,
    color: '#52525b',
  },

  // SIMULATOR PANEL
  simulatorSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    padding: 16,
    marginTop: 12,
  },
  simulatorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  inputLabel: {
    fontSize: 11,
    color: '#71717a',
    fontWeight: 'bold',
    letterSpacing: 0.5,
    marginTop: 8,
    marginBottom: 4,
  },
  simInput: {
    height: 38,
    backgroundColor: '#fafafa',
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.08)',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 12,
    color: '#120c0c',
  },
  simInputArea: {
    height: 52,
    paddingTop: 8,
    paddingBottom: 8,
    textAlignVertical: 'top',
  },
  simulateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dc2626', // Accent red
    height: 40,
    borderRadius: 10,
    marginTop: 16,
  },
  simulateBtnDisabled: {
    backgroundColor: '#fca5a5',
  },
  simulateBtnText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: 'bold',
    marginRight: 6,
  },

  // PERMISSION ROW
  nativePermissionsSection: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    padding: 16,
    marginTop: 12,
  },
  systemAccessBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    marginTop: 6,
  },
  systemAccessBtnText: {
    fontSize: 13,
    color: '#120c0c',
  },
  permissionStatusLabel: {
    fontSize: 12,
    marginRight: 2,
  },

  // HOW TO FIND GUIDE CARD
  linkGuideCard: {
    flexDirection: 'row',
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2',
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  guideIcon: {
    marginRight: 10,
    marginTop: 2,
  },
  guideTitle: {
    fontSize: 13,
    color: '#b91c1c',
    fontWeight: 'bold',
    marginBottom: 4,
  },
  guideText: {
    fontSize: 12,
    color: '#7f1d1d',
    lineHeight: 17,
  },

  // SMALL DIALOG POPUP (USER ID PROMPT)
  dialogCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 24,
    margin: 24,
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.05)',
    alignSelf: 'stretch',
    shadowColor: '#120c0c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#120c0c',
  },
  dialogDesc: {
    fontSize: 13,
    color: '#71717a',
    lineHeight: 18,
    marginBottom: 16,
  },
  dialogInput: {
    height: 42,
    backgroundColor: '#faf8f8',
    borderWidth: 1,
    borderColor: 'rgba(18, 12, 12, 0.08)',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#120c0c',
    marginBottom: 20,
  },
  dialogButtonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  dialogCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 8,
  },
  dialogCancelText: {
    fontSize: 13,
    color: '#71717a',
  },
  dialogSaveBtn: {
    backgroundColor: '#dc2626',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  dialogSaveText: {
    fontSize: 13,
    color: '#ffffff',
    fontWeight: 'bold',
  },

  // TERMS & PRIVACY DRAWER
  termsDrawerContainer: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
  },
  termsScroll: {
    padding: 24,
  },
  termsHeading: {
    fontSize: 15,
    color: '#120c0c',
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 6,
  },
  termsParagraph: {
    fontSize: 13,
    color: '#52525b',
    lineHeight: 20,
    marginBottom: 12,
  }
});
