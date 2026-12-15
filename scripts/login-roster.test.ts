import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLoginClient, publishVerifiedLogin } from '../src/services/loginSession.ts';
import { setRosterStatus } from '../src/services/rosterStatus.ts';

test('independent password sessions only publish the expected verified account', async t => {
  const encode = (body: object) => Buffer.from(JSON.stringify(body)).toString('base64url');
  const session = (id: string, aal: string) => ({
    access_token: [encode({alg:'HS256'}),encode({sub:id,aal,exp:Math.floor(Date.now()/1000)+3600}),encode({})].join('.'),
    refresh_token: 'test-only', expires_in:3600, token_type:'bearer', user:{id,email:id+'@example.invalid'}
  });
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (String(url).endsWith('/user')) {
      const token = new Headers(init.headers).get('authorization')!;
      return Response.json({id:JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).sub});
    }
    const id = JSON.parse(String(init.body)).email.split('@')[0];
    return Response.json(session(id,'aal1'));
  });
  const client = () => createLoginClient('https://example.invalid','public-test-key');
  const first = client(), second = client(), target = client();
  await first.auth.signInWithPassword({email:'student@example.invalid',password:'test-only'});
  await second.auth.signInWithPassword({email:'teacher@example.invalid',password:'test-only'});
  assert.equal((await first.auth.getSession()).data.session?.user.id,'student');
  assert.equal(await publishVerifiedLogin(first,target,'student'),false);
  assert.equal((await target.auth.getSession()).data.session,null);
  await first.auth.setSession(session('student','aal2'));
  assert.equal(await publishVerifiedLogin(first,target,'teacher'),false);
  assert.equal(await publishVerifiedLogin(first,target,'student'),true);
  assert.equal((await target.auth.getSession()).data.session?.user.id,'student');
  assert.equal((await second.auth.getSession()).data.session?.user.id,'teacher');
});

test('roster change requires a confirmed linked profile, including after reload', async t => {
  const client = createLoginClient('https://example.invalid','public-test-key');
  let status = 'active';
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url);
    assert.equal(path.pathname,'/rest/v1/profiles');
    assert.equal(path.searchParams.get('role'),'eq.student');
    assert.equal(path.searchParams.get('id'),'eq.student-id');
    if (path.searchParams.get('teacher_id') !== 'eq.owner') return Response.json(null);
    if (init.method === 'PATCH') status = JSON.parse(String(init.body)).status;
    else assert.equal(init.method,'GET');
    return Response.json({id:'student-id',status});
  });
  await assert.rejects(setRosterStatus(client,'other','student-id','inactive'));
  assert.equal(status,'active');
  await setRosterStatus(client,'owner','student-id','inactive');
  const {data} = await client.from('profiles').select('status').eq('teacher_id','owner').eq('role','student').eq('id','student-id').single();
  assert.equal(data?.status,'inactive');
  await setRosterStatus(client,'owner','student-id','active');
  assert.equal(status,'active');
});
