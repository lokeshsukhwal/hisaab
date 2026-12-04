import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import type { Transaction } from '@/engine';

import { toCsv } from './csv';

export async function exportCsv(txns: Transaction[]): Promise<void> {
  const file = new File(Paths.cache, `hisaab-${new Date().toISOString().slice(0, 10)}.csv`);
  if (file.exists) file.delete();
  file.create();
  await file.write(toCsv(txns));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export transactions' });
}
