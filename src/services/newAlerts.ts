import type { NotificationItem } from '../types';

export function trackNewAlerts() {
  let account = '';
  let seen = new Set<string>();
  return (userId: string, items: NotificationItem[]) => {
    const own = items.filter(n => n.recipientId === userId);
    const key = (n: NotificationItem) => n.id + '/' + n.createdAt;
    const fresh = account === userId ? own.filter(n => !n.read && !seen.has(key(n))) : [];
    account = userId;
    seen = new Set(own.map(key));
    return fresh;
  };
}
