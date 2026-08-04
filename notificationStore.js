import AsyncStorage from '@react-native-async-storage/async-storage';

const HISTORY_KEY = '@jarvis_notification_history';
const ENABLED_KEY = '@jarvis_notifications_enabled';
const USER_ID_KEY = '@jarvis_user_id';
const API_URL = 'https://jarvis-web-rust.vercel.app/api/notifications';
const MAX_HISTORY = 50;

export { HISTORY_KEY, ENABLED_KEY, USER_ID_KEY, API_URL };

export async function readHistory() {
  try {
    const str = await AsyncStorage.getItem(HISTORY_KEY);
    return str ? JSON.parse(str) : [];
  } catch (e) {
    console.warn('Failed to read notification history:', e);
    return [];
  }
}

// Android fires multiple events for the same notification (group updates, redraws,
// ongoing refreshes). Check the last 5 entries within a 5-second window.
function isDuplicate(history, payload) {
  return history.slice(0, 5).some(
    (h) =>
      h.app === payload.app &&
      h.title === payload.title &&
      h.text === payload.text &&
      Math.abs(h.timestamp - payload.timestamp) < 5000
  );
}

/**
 * Persist a notification locally, then forward it to the Jarvis API.
 * Writes twice: once immediately (synced: false) so the record survives a crash
 * or network hang, once after the POST resolves to record the outcome.
 * Returns { saved, synced, status, error }.
 */
export async function saveAndForward(payload) {
  const history = await readHistory();

  if (isDuplicate(history, payload)) {
    return { saved: false, synced: false, duplicate: true };
  }

  const record = { ...payload, synced: false };
  const withRecord = [record, ...history].slice(0, MAX_HISTORY);

  try {
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(withRecord));
  } catch (e) {
    return { saved: false, synced: false, error: e.message };
  }

  let synced = false;
  let status = null;
  let error = null;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    status = response.status;
    synced = response.ok;
  } catch (err) {
    error = err.message;
  }

  if (synced) {
    // Re-read: the headless task and the UI can both write between our two writes.
    const latest = await readHistory();
    const updated = latest.map((h) =>
      h.timestamp === record.timestamp && h.title === record.title && h.text === record.text
        ? { ...h, synced: true }
        : h
    );
    try {
      await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Failed to mark notification synced:', e);
    }
  }

  return { saved: true, synced, status, error };
}
