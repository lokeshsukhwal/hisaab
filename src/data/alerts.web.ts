import type { Alert } from './alertRules';

export async function requestAlertPermission(): Promise<boolean> {
  return false;
}
export async function sendAlerts(_alerts: Alert[]): Promise<void> {}
