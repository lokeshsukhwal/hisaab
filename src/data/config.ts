// Public client configuration. The publishable key is designed to ship inside apps:
// every table is protected by row-level security, and backups are end-to-end encrypted.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://acuvzgxyeelzmzysbpbr.supabase.co';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_ADZEV9zjKxQR-hMxMQyH7Q_hGpE9wob';
