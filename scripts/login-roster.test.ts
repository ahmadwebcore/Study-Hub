import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { setRosterStatus } from '../src/services/rosterStatus.ts';

test('removal and restore require matching database confirmation', async t => {
  const client = createClient('https://example.invalid','public-test-key',{auth:{persistSession:false,autoRefreshToken:false}});
  t.mock.method(globalThis,'fetch',async (url:string, init:RequestInit) => {
    assert.equal(new URL(url).pathname,'/rest/v1/rpc/manage_student_access');
    const {student,operation}=JSON.parse(String(init.body));
    return Response.json({id:student,status:operation==='restore'?'active':'inactive',removed:operation==='remove' && student==='linked'});
  });
  await assert.rejects(setRosterStatus(client,'wrong','remove'));
  assert.deepEqual(await setRosterStatus(client,'linked','remove'),{status:'inactive',removed:true});
  assert.deepEqual(await setRosterStatus(client,'linked','restore'),{status:'active',removed:false});
});
