// Android: every ~15 minutes (when the OS allows) pull new SMS and payment notifications,
// even if the app is closed, and send smart alerts.
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { computeAlerts, onlyNew } from './alertRules';
import { sendAlerts } from './alerts';
import { loadState, saveState } from './store';
import { syncAll } from './sync';

const TASK = 'hisaab-sync';

TaskManager.defineTask(TASK, async () => {
  try {
    const state = await loadState();
    if (!state.onboarded) return BackgroundTask.BackgroundTaskResult.Success;
    const r = await syncAll(state);
    let next = r.state;
    if (state.smartAlerts) {
      const { alerts, log } = onlyNew(computeAlerts(state, r.state, r.added, r.newUpcoming), r.state.alertLog);
      next = { ...next, alertLog: log };
      await sendAlerts(alerts);
    }
    if (next !== state) await saveState(next);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function registerBackgroundSync() {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(TASK);
    if (!registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  } catch {
    // not available in Expo Go — foreground sync still works
  }
}
