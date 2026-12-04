// Async key-value storage for the auth session (on-device SQLite).
import Storage from 'expo-sqlite/kv-store';

export const kvStorage = {
  getItem: (k: string) => Storage.getItem(k),
  setItem: (k: string, v: string) => Storage.setItem(k, v),
  removeItem: (k: string) => Storage.removeItem(k),
};
