import React from 'react';
import renderer, { act } from 'react-test-renderer';
import App from './App';

// Mock AsyncStorage native modules
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(() => Promise.resolve()),
  getItem: jest.fn(() => Promise.resolve(null)),
  removeItem: jest.fn(() => Promise.resolve()),
  clear: jest.fn(() => Promise.resolve()),
}));

// Mock react-native-android-notification-listener native modules
jest.mock('react-native-android-notification-listener', () => ({
  getPermissionStatus: jest.fn(() => Promise.resolve('denied')),
  requestPermission: jest.fn(),
}));

// Mock expo-font to return fonts loaded status synchronously
jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  loadAsync: () => Promise.resolve(),
  isLoaded: () => true,
}));

describe('<App />', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('compiles and renders the Jarvis UI tree successfully', async () => {
    let component;
    
    await act(async () => {
      component = renderer.create(<App />);
      // Run only initial pending promises and timers, avoiding infinite animation loop traps
      jest.runOnlyPendingTimers();
    });

    const tree = component.toJSON();
    expect(tree).toBeTruthy();
  });
});
