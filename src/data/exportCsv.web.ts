import type { Transaction } from '@/engine';

import { toCsv } from './csv';

export async function exportCsv(txns: Transaction[]): Promise<void> {
  const blob = new Blob([toCsv(txns)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hisaab-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
