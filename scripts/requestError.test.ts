import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestError } from '../src/lib/requestError.ts';

test('failed requests are distinct from invalid data and never expose provider details', () => {
  const fallback = 'Could not check the invitation.';
  assert.match(requestError({status:0},fallback), /connection/);
  assert.match(requestError(new Error('Failed to fetch'),fallback), /connection/);
  assert.match(requestError({status:429},fallback), /Too many/);
  assert.match(requestError({status:503},fallback), /temporarily/);
  assert.match(requestError({status:401},fallback), /session/);
  assert.equal(requestError(new Error('internal database details'), fallback),fallback);
});

test('write errors explain permission, missing rows, duplicates and timeouts', () => {
  for (const [code,expected] of Object.entries({
    '42501': /permission/, '23505': /already exists/, PGRST116: /no longer available/, '57014': /timed out/
  })) assert.match(requestError({code,message:'sensitive'}, 'Failed'), expected);
});
