import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveAndForward, readHistory, HISTORY_KEY } from './notificationStore';

// In-memory AsyncStorage so the two-phase write (save, then mark synced) is observable.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = {};
  return {
    __store: store,
    setItem: jest.fn((k, v) => {
      store[k] = v;
      return Promise.resolve();
    }),
    getItem: jest.fn((k) => Promise.resolve(store[k] ?? null)),
    removeItem: jest.fn((k) => {
      delete store[k];
      return Promise.resolve();
    }),
  };
});

const payload = (over = {}) => ({
  userId: 'usr_1',
  app: 'com.whatsapp',
  title: 'Ada',
  text: 'hello',
  timestamp: 1000,
  ...over,
});

beforeEach(() => {
  for (const k of Object.keys(AsyncStorage.__store)) delete AsyncStorage.__store[k];
});

test('marks a notification synced when the API accepts it', async () => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200 }));

  const result = await saveAndForward(payload());

  expect(result).toMatchObject({ saved: true, synced: true });
  const history = await readHistory();
  expect(history).toHaveLength(1);
  expect(history[0].synced).toBe(true);
});

test('keeps the record but leaves it unsynced when the API call throws', async () => {
  global.fetch = jest.fn(() => Promise.reject(new Error('offline')));

  const result = await saveAndForward(payload());

  expect(result.saved).toBe(true);
  expect(result.synced).toBe(false);
  expect(result.error).toBe('offline');
  const history = await readHistory();
  expect(history[0].synced).toBe(false);
});

test('drops a repeat of the same notification inside the 5s window', async () => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200 }));

  await saveAndForward(payload());
  const dupe = await saveAndForward(payload({ timestamp: 3000 }));

  expect(dupe).toMatchObject({ saved: false, duplicate: true });
  expect(await readHistory()).toHaveLength(1);
});

test('keeps the same notification when it recurs outside the 5s window', async () => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200 }));

  await saveAndForward(payload());
  const later = await saveAndForward(payload({ timestamp: 9000 }));

  expect(later.saved).toBe(true);
  expect(await readHistory()).toHaveLength(2);
});

test('caps stored history at 50 entries, newest first', async () => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200 }));

  for (let i = 0; i < 55; i++) {
    await saveAndForward(payload({ title: `msg-${i}`, timestamp: i * 10000 }));
  }

  const history = await readHistory();
  expect(history).toHaveLength(50);
  expect(history[0].title).toBe('msg-54');
});

test('readHistory returns an empty list when storage holds malformed JSON', async () => {
  AsyncStorage.__store[HISTORY_KEY] = '{not json';
  expect(await readHistory()).toEqual([]);
});
