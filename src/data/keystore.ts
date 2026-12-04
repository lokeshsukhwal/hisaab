// The derived backup key lives in the phone's secure hardware-backed storage (Keystore / Keychain).
import * as SecureStore from 'expo-secure-store';

const K = 'hisaab.backupKey';
export const saveBackupKey = (v: string) => SecureStore.setItemAsync(K, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
export const loadBackupKey = () => SecureStore.getItemAsync(K);
export const clearBackupKey = () => SecureStore.deleteItemAsync(K);
