import type { StudentInvitation } from '../types';

export function invitationToken(input: string) {
  const value = input.trim();
  if (!value.includes('/')) return value;
  try {
    const url = new URL(value);
    return url.pathname === '/accept-invite' ? url.searchParams.get('token')?.trim() || '' : '';
  } catch { return ''; }
}

export function invitationStatus(invite: Pick<StudentInvitation, 'acceptedAt' | 'expiresAt'> & { revokedAt?: string | null }, now = Date.now()) {
  if (invite.acceptedAt) return 'Accepted';
  if (invite.revokedAt) return 'Cancelled';
  return Date.parse(invite.expiresAt) > now ? 'Pending' : 'Expired';
}

export function invitationLink(token: string) {
  return window.location.origin + '/accept-invite?token=' + encodeURIComponent(token);
}
