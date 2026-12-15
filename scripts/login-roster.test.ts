import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLoginClient, publishVerifiedLogin } from '../src/services/loginSession.ts';
import { verifyReplacement, retireAuthenticator } from '../src/services/rotateAuthenticator.ts';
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

test('removal and restore require matching database confirmation', async t => {
  const client = createLoginClient('https://example.invalid','public-test-key');
  t.mock.method(globalThis,'fetch',async (url:string, init:RequestInit) => {
    assert.equal(new URL(url).pathname,'/rest/v1/rpc/manage_student_access');
    const {student,operation}=JSON.parse(String(init.body));
    return Response.json({id:student,status:operation==='restore'?'active':'inactive',removed:operation==='remove' && student==='linked'});
  });
  await assert.rejects(setRosterStatus(client,'wrong','remove'));
  assert.deepEqual(await setRosterStatus(client,'linked','remove'),{status:'inactive',removed:true});
  assert.deepEqual(await setRosterStatus(client,'linked','restore'),{status:'active',removed:false});
});

test('replacement protects the old phone until the new code is confirmed', async () => {
  const removed:string[]=[];
  const all=[{id:'old',factor_type:'totp',status:'verified'},{id:'new',factor_type:'totp',status:'unverified'}];
  const auth:any={
    getSession:async()=>({data:{session:{user:{id:'student'}}}}),
    refreshSession:async()=>({}),
    mfa:{
      getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:'aal2'}}),
      listFactors:async()=>({data:{all}}),
      challengeAndVerify:async({code}:any)=>{
        if(code!=='123456') return {error:new Error('bad code')};
        all[1].status='verified';return {};
      },
      unenroll:async({factorId}:any)=>{removed.push(factorId);return {}}
    }
  };
  await assert.rejects(verifyReplacement(auth,'student','new','000000'));
  await assert.rejects(retireAuthenticator(auth,'student','old','new'));
  await assert.rejects(verifyReplacement(auth,'other','new','123456'));
  await verifyReplacement(auth,'student','new','123456');
  assert.deepEqual(removed,[]);
  await retireAuthenticator(auth,'student','old','new');
  assert.deepEqual(removed,['old']);
});
