const legacyKey = 'studyhub-auth-session';
const tabKey = 'studyhub-dashboard-key';

export function dashboardSession(tab: Storage, shared: Storage, resumeLegacy: boolean, freshLogin = false) {
  // Supabase also uses storageKey as its BroadcastChannel name. Separate both
  // the underlying storage and the channel, even for duplicated browser tabs.
  const previous = tab.getItem(tabKey);
  const storageKey = 'studyhub-tab-' + crypto.randomUUID();
  if (previous?.startsWith('studyhub-tab-')) {
    for (const suffix of ['', '-code-verifier', '-user']) {
      const value = tab.getItem(previous + suffix);
      if (value && !freshLogin) tab.setItem(storageKey + suffix, value);
      tab.removeItem(previous + suffix);
    }
  } else if (resumeLegacy) {
    // Move the existing dashboard session once on upgrade, never on a new login.
    const current = shared.getItem(legacyKey);
    if (current) {
      tab.setItem(storageKey, current);
    }
  }
  // Never leave an old shared login available after switching accounts.
  shared.removeItem(legacyKey);
  tab.setItem(tabKey, storageKey);
  return { storage: tab, storageKey };
}
