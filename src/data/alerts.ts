import * as Notifications from 'expo-notifications';

import type { Alert } from './alertRules';

let ready = false;

async function setup() {
  if (ready) return true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    await Notifications.setNotificationChannelAsync('alerts', { name: 'Money alerts', importance: Notifications.AndroidImportance.HIGH });
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted) {
      const r = await Notifications.requestPermissionsAsync();
      if (!r.granted) return false;
    }
    ready = true;
    return true;
  } catch {
    return false;
  }
}

export async function requestAlertPermission(): Promise<boolean> {
  return setup();
}

export async function sendAlerts(alerts: Alert[]): Promise<void> {
  if (!alerts.length || !(await setup())) return;
  for (const a of alerts) {
    await Notifications.scheduleNotificationAsync({
      content: { title: a.title, body: a.body },
      trigger: a.at
        ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(a.at), channelId: 'alerts' }
        : { channelId: 'alerts' },
    }).catch(() => {});
  }
}
