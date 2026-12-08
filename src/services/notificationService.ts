// StudyHub Platform Notifications Service
// Manages saved dashboard notifications and browser/mobile push alerts.

import { NotificationItem } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const STORAGE_KEY = 'studyhub_in_app_notifications_v8';

export interface NotificationPreferences {
  submissionNotify: boolean;
  testReminders: boolean;
  gradeAlerts: boolean;
  holidayNotices: boolean;
  dailyTaskGen: boolean;
}

const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  submissionNotify: true,
  testReminders: true,
  gradeAlerts: true,
  holidayNotices: true,
  dailyTaskGen: true,
};

const notificationPreferencesKey = (userId: string) => `studyhub_notification_preferences_${userId}`;

try {
  ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7'].forEach((v) =>
    localStorage.removeItem('studyhub_in_app_notifications_' + v)
  );
} catch {}

function getDayScheduleAlerts(): NotificationItem[] {
  return [];
}

class NotificationService {
  private notifications: NotificationItem[] = [];
  private broadcastChannel: any = null;

  constructor() {
    this.load();
    this.initRealtimeSync();
  }

  private initRealtimeSync(): void {
    if (typeof window === 'undefined') return;

    // Keep same-browser tabs in sync. Cross-device alerts come from saved DB rows.
    if ('BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('studyhub_broadcast_notifications');
        this.broadcastChannel.onmessage = (event: MessageEvent) => {
          if (event.data && event.data.id) {
            this.receiveRemoteNotification(event.data);
          }
        };
      } catch {}
    }
  }

  private receiveRemoteNotification(notif: NotificationItem): void {
    if (!notif || !notif.id) return;
    const activeRole = (localStorage.getItem('studyhub_active_role') || localStorage.getItem('studyhub_authenticated_role') || 'student') as 'teacher' | 'student';
    const activeUserId = localStorage.getItem('studyhub_logged_in_user') ? JSON.parse(localStorage.getItem('studyhub_logged_in_user') as string).id : undefined;
    if (notif.audience && notif.audience !== 'all' && notif.audience !== activeRole) return;
    if (notif.recipientId && notif.recipientId !== activeUserId) return;
    this.load();
    // Prevent duplicate entries
    if (this.notifications.some((n) => n.id === notif.id)) return;

    this.notifications.unshift(notif);
    this.save();

    // Trigger audio chime, haptic vibration and in-app native banner on receiver's phone/desktop
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('studyhub_native_push_alert', { detail: notif })
      );
      this.dispatchNativeNotification(notif.title, notif.message, notif.actionUrl);
    }
  }

  private load(): void {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.notifications = parsed.map((item: NotificationItem) => {
            const title = item.title.toLowerCase();
            const actionUrl = item.actionUrl || (title.includes('invitation dispatched') ? '/students'
              : title.includes('submission') ? '/submissions'
              : title.includes('new message') || title.includes('student message') ? '/chat'
              : item.category === 'board' ? '/board'
              : item.category === 'test' || item.category === 'schedule' ? '/tests'
              : item.category === 'grade' ? '/results'
              : item.category === 'assignment' ? '/library' : '/dashboard');
            const actionLabel = item.actionLabel || (title.includes('invitation dispatched') ? 'View students'
              : title.includes('submission') ? 'Review submission'
              : title.includes('new message') || title.includes('student message') ? 'Open chat'
              : item.category === 'board' ? 'View circular'
              : item.category === 'test' || item.category === 'schedule' ? 'Open tests'
              : item.category === 'grade' ? 'View result'
              : item.category === 'assignment' ? 'Open library' : 'View details');
            if (item.audience && item.actionUrl && item.actionLabel) return item;
            const audience = item.category === 'board' ? 'all'
              : item.category === 'grade' || item.category === 'test' || item.category === 'assignment' || item.category === 'schedule' ? 'student'
              : title.includes('submission') || title.includes('student message') || title.includes('presence marked') ? 'teacher'
              : title.includes('new message from ahmad') || title.includes('welcome to studyhub') ? 'student' : 'all';
            return { ...item, audience: item.audience || audience, actionUrl, actionLabel };
          });
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.notifications)); } catch {}
          return;
        }
      }
      this.notifications = getDayScheduleAlerts();
      this.save();
    } catch {
      this.notifications = getDayScheduleAlerts();
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.notifications));
      window.dispatchEvent(new Event('studyhub_notification_update'));
    } catch {}
  }

  public getNotifications(requestedRole?: 'teacher' | 'student', userId?: string): NotificationItem[] {
    this.load();
    const role = requestedRole || (localStorage.getItem('studyhub_active_role') || localStorage.getItem('studyhub_authenticated_role') || 'student') as 'teacher' | 'student';
    return this.notifications.filter((n) => (!n.audience || n.audience === 'all' || n.audience === role) && (!n.recipientId || n.recipientId === userId));
  }

  public getPreferences(userId: string): NotificationPreferences {
    try {
      const stored = localStorage.getItem(notificationPreferencesKey(userId));
      return stored
        ? { ...DEFAULT_NOTIFICATION_PREFERENCES, ...JSON.parse(stored) }
        : { ...DEFAULT_NOTIFICATION_PREFERENCES };
    } catch {
      return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    }
  }

  public savePreferences(userId: string, preferences: NotificationPreferences): void {
    try {
      localStorage.setItem(notificationPreferencesKey(userId), JSON.stringify(preferences));
      window.dispatchEvent(new Event('studyhub_notification_preferences_updated'));
    } catch {}
  }

  public isEnabledByPreference(notification: NotificationItem, preferences: NotificationPreferences): boolean {
    switch (notification.category) {
      case 'assignment': return preferences.submissionNotify;
      case 'test': return preferences.testReminders;
      case 'grade': return preferences.gradeAlerts;
      case 'board': return preferences.holidayNotices;
      case 'schedule': return preferences.dailyTaskGen;
      default: return true;
    }
  }

  public async fetchNotifications(role: 'teacher' | 'student', userId: string): Promise<NotificationItem[]> {
    if (!isSupabaseConfigured() || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
      return this.getNotifications(role, userId);
    }

    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, category, action_url, action_label, badge, urgent, recipient_id, read_at, created_at')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) return this.getNotifications(role, userId);

    this.notifications = (data || []).map((row) => ({
      id: row.id,
      title: row.title,
      message: row.message,
      timestamp: row.created_at ? new Date(row.created_at).toLocaleString() : '',
      read: Boolean(row.read_at),
      category: row.category,
      actionUrl: row.action_url || undefined,
      actionLabel: row.action_label || undefined,
      badge: row.badge || undefined,
      urgent: Boolean(row.urgent),
      audience: role,
      recipientId: row.recipient_id,
    }));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.notifications)); } catch {}
    return [...this.notifications];
  }

  public getUnreadCount(role?: 'teacher' | 'student', userId?: string): number {
    this.load();
    return this.getNotifications(role, userId).filter((n) => !n.read).length;
  }

  public addNotification(item: {
    title: string;
    message: string;
    category?: NotificationItem['category'];
    actionUrl?: string;
    actionLabel?: string;
    badge?: string;
    urgent?: boolean;
    audience?: NotificationItem['audience'];
    recipientId?: string;
  }): NotificationItem {
    this.load();
    const newNotif: NotificationItem = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: item.title,
      message: item.message,
      timestamp: 'Just now',
      read: false,
      category: item.category || 'system',
      badge: item.badge,
      urgent: item.urgent,
      audience: item.audience || 'all',
      recipientId: item.recipientId,
      actionUrl: item.actionUrl || (item.title.toLowerCase().includes('invitation') ? '/students'
        : item.title.toLowerCase().includes('submission') ? '/submissions'
        : item.category === 'board' ? '/board'
        : item.category === 'test' || item.category === 'schedule' ? '/tests'
        : item.category === 'grade' ? '/results'
        : item.category === 'chat' ? '/chat'
        : item.category === 'assignment' ? '/library' : '/dashboard'),
      actionLabel: item.actionLabel || (item.title.toLowerCase().includes('invitation') ? 'View students'
        : item.title.toLowerCase().includes('submission') ? 'Review submission'
        : item.category === 'board' ? 'View circular'
        : item.category === 'test' || item.category === 'schedule' ? 'Open tests'
        : item.category === 'grade' ? 'View result'
        : item.category === 'chat' ? 'Open chat'
        : item.category === 'assignment' ? 'Open library' : 'View details'),
    };
    this.notifications.unshift(newNotif);
    this.save();

    // Trigger instant native mobile push banner and browser push notification
    const activeRole = (localStorage.getItem('studyhub_active_role') || localStorage.getItem('studyhub_authenticated_role') || 'student') as 'teacher' | 'student';
    if (typeof window !== 'undefined' && (!newNotif.audience || newNotif.audience === 'all' || newNotif.audience === activeRole)) {
      window.dispatchEvent(
        new CustomEvent('studyhub_native_push_alert', { detail: newNotif })
      );
      this.dispatchNativeNotification(newNotif.title, newNotif.message, newNotif.actionUrl);
    }

    // Broadcast across browser tabs via BroadcastChannel API
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage(newNotif);
      } catch {}
    }

    return newNotif;
  }

  public getPushPermissionStatus(): 'granted' | 'denied' | 'default' | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  }

  public async requestPushPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        this.dispatchNativeNotification(
          '🔔 StudyHub Push Notifications Active',
          'Browser notifications are enabled for dashboard alerts.'
        );
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public dispatchNativeNotification(title: string, body: string, actionUrl?: string): void {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    try {
      const notif = new Notification(title, {
        body,
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        tag: 'studyhub-live-alert',
      });
      notif.onclick = () => {
        window.focus();
        if (actionUrl) {
          window.location.href = actionUrl;
        }
        notif.close();
      };
    } catch {
      // Fallback for environments where Notification constructor requires service worker
    }
  }

  public triggerTestPushAlert(): NotificationItem {
    return this.addNotification({
      title: 'Notification check',
      message: 'This is a test alert to confirm that dashboard notifications can open.',
      category: 'system',
      actionUrl: '/dashboard',
      actionLabel: 'Open dashboard',
      audience: 'all',
    });
  }

  public markAsRead(id: string, userId?: string): void {
    this.load();
    this.notifications = this.notifications.map((n) =>
      n.id === id ? { ...n, read: true } : n
    );
    const persistent = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && Boolean(userId);
    if (persistent) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.notifications)); } catch {}
      void supabase.from('notifications').update({ read_at: new Date().toISOString() })
        .eq('id', id).eq('recipient_id', userId!)
        .then(() => window.dispatchEvent(new Event('studyhub_notification_update')));
    } else {
      this.save();
    }
  }

  public markAllAsRead(role?: 'teacher' | 'student', userId?: string): void {
    this.load();
    const visibleIds = new Set(this.getNotifications(role, userId).map((n) => n.id));
    this.notifications = this.notifications.map((n) => visibleIds.has(n.id) ? { ...n, read: true } : n);
    const persistentUser = userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
    if (persistentUser) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.notifications)); } catch {}
      void supabase.from('notifications').update({ read_at: new Date().toISOString() })
        .eq('recipient_id', userId).is('read_at', null)
        .then(() => window.dispatchEvent(new Event('studyhub_notification_update')));
    } else {
      this.save();
    }
  }
}

export const notificationService = new NotificationService();
