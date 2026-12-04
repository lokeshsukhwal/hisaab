const mem = new Map<string, string>();
const ls = () => { try { return window.localStorage; } catch { return null; } };

export const kvStorage = {
  getItem: async (k: string) => { try { return ls()?.getItem(k) ?? mem.get(k) ?? null; } catch { return mem.get(k) ?? null; } },
  setItem: async (k: string, v: string) => { try { ls()?.setItem(k, v); } catch { mem.set(k, v); } },
  removeItem: async (k: string) => { try { ls()?.removeItem(k); } catch { mem.delete(k); } },
};
