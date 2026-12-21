import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invitationStatus, invitationToken, matchesInvitation } from '../src/lib/invitations.ts';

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

test('teacher can find a pending invitation by code, link or email without matching invalid links', () => {
  const item = {email:null, token:'Abc-345', acceptedAt:null, revokedAt:null, expiresAt:'2099-01-01'};
  assert.equal(matchesInvitation(item,' abc-345 '),true);
  assert.equal(matchesInvitation(item,'https://example.invalid/accept-invite?token=Abc-345'),true);
  assert.equal(matchesInvitation({...item,email:'Student@example.invalid'},'student@'),true);
  assert.equal(matchesInvitation({...item,acceptedAt:'2026-01-02'},'Abc-345'),false);
  assert.equal(matchesInvitation(item,'https://example.invalid/accept-invite'),false);
});
