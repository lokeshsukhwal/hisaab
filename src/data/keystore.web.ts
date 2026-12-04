// Web preview: keep the key in memory only.
let key: string | null = null;
export const saveBackupKey = async (v: string) => { key = v; };
export const loadBackupKey = async () => key;
export const clearBackupKey = async () => { key = null; };
