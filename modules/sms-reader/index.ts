import { Platform } from 'react-native';
import { requireOptionalNativeModule, type EventSubscription } from 'expo';

export interface RawSms {
  sender: string;
  body: string;
  receivedAt: number;
}

interface SmsReaderNative {
  readInbox(sinceMs: number, maxCount: number): Promise<RawSms[]>;
  addListener(event: 'onSms', cb: (sms: RawSms) => void): EventSubscription;
}

// null on iOS / web / Expo Go — callers must check `isSmsReaderAvailable`
const Native = Platform.OS === 'android' ? requireOptionalNativeModule<SmsReaderNative>('SmsReader') : null;

export const isSmsReaderAvailable = !!Native;

export function readInbox(sinceMs = 0, maxCount = 5000): Promise<RawSms[]> {
  if (!Native) return Promise.resolve([]);
  return Native.readInbox(sinceMs, maxCount);
}

export function addSmsListener(cb: (sms: RawSms) => void): { remove(): void } {
  if (!Native) return { remove() {} };
  return Native.addListener('onSms', cb);
}
