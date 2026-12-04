// Native (Android / iOS): on-device SQLite key-value store. Nothing leaves the phone.
import Storage from 'expo-sqlite/kv-store';

export async function loadJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const v = await Storage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function saveJSON(key: string, value: unknown): Promise<void> {
  await Storage.setItem(key, JSON.stringify(value));
}
