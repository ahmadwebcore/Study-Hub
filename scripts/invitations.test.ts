import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invitationStatus, invitationToken } from '../src/lib/invitations.ts';

test('invitation field accepts a token or a link and never follows pasted URLs', () => {
  assert.equal(invitationToken(' abc123 '), 'abc123');
  assert.equal(invitationToken('https://example.invalid/accept-invite?token=foo%2Bbar'), 'foo+bar');
  assert.equal(invitationToken('https://example.invalid/login?token=abc'), '');
  assert.equal(invitationToken('https://example.invalid/accept-invite'), '');
});

test('only unused links before expiry can be shared', () => {
  const link = {expiresAt: '2026-12-20T12:00:00Z'};
  const deadline = Date.parse(link.expiresAt);
  assert.equal(invitationStatus(link,deadline-1),'Pending');
  assert.equal(invitationStatus(link,deadline),'Expired');
  assert.equal(invitationStatus({...link,revokedAt:link.expiresAt},deadline),'Cancelled');
  assert.equal(invitationStatus({...link,acceptedAt:link.expiresAt},deadline),'Accepted');
});
