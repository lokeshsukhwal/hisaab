import { Platform, requireOptionalNativeModule } from 'expo';

export interface RawNotification {
  pkg: string;
  title: string;
  text: string;
  postedAt: number;
}

interface NativeMod {
  isEnabled(): boolean;
  openSettings(): void;
  drain(): Promise<RawNotification[]>;
  addListener(event: 'onPayment', cb: (n: RawNotification) => void): { remove(): void };
}

const Native = Platform.OS === 'android' ? requireOptionalNativeModule<NativeMod>('PaymentNotifications') : null;

export const isNotificationCaptureAvailable = !!Native;

export const notificationAccessEnabled = (): boolean => {
  try { return Native?.isEnabled() ?? false; } catch { return false; }
};

export const openNotificationAccessSettings = () => Native?.openSettings();

/** Payment notifications captured (even while the app was closed) since the last drain. */
export const drainNotifications = (): Promise<RawNotification[]> => (Native ? Native.drain() : Promise.resolve([]));

export function addPaymentListener(cb: (n: RawNotification) => void): { remove(): void } {
  if (!Native) return { remove() {} };
  return Native.addListener('onPayment', cb);
}
