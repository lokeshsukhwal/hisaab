// iOS and web can't read SMS in the background. On iPhone the Shortcuts automation
// pushes each bank SMS into the app instead (see src/app/add.tsx and the iOS setup screen).
export async function registerBackgroundSync() {}
