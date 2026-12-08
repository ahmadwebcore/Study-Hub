import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareAuthenticator} from '../src/services/prepareAuthenticator.ts';
function client(all:any[], fail=false){
 const removed:string[]=[];let enrolls=0;
 return {removed,get enrolls(){return enrolls},api:{
  listFactors:async()=>({data:{all,totp:all.filter(f=>f.status==='verified')},error:null}),
  unenroll:async({factorId}:any)=>{removed.push(factorId);return {error:fail?{message:'denied'}:null}},
  enroll:async()=>{enrolls++;return {data:{id:'fresh',totp:{secret:'test-only',uri:'test-uri'}},error:null}}
 }};
}
test('restarts abandoned named factor even when totp convenience list is empty',async()=>{
 const c=client([{id:'abandoned',factor_type:'totp',status:'unverified',friendly_name:'Study Hub Authenticator'},{id:'other',factor_type:'totp',status:'unverified',friendly_name:'Other app'}]);
 const result=await prepareAuthenticator(c.api as any);
 assert.deepEqual(c.removed,['abandoned']);assert.equal(result.factorId,'fresh');assert.equal(result.isEnrolled,false);assert.equal(c.enrolls,1);
});
test('verified factor is reused without unenrolling or recreating it',async()=>{
 const c=client([{id:'verified',factor_type:'totp',status:'verified',friendly_name:'Study Hub Authenticator'}]);
 const result=await prepareAuthenticator(c.api as any);
 assert.equal(result.factorId,'verified');assert.equal(result.secret,'');assert.deepEqual(c.removed,[]);assert.equal(c.enrolls,0);
});
test('failed pending-factor cleanup does not attempt duplicate enrollment',async()=>{
 const c=client([{id:'abandoned',factor_type:'totp',status:'unverified',friendly_name:'Study Hub Authenticator'}],true);
 await assert.rejects(()=>prepareAuthenticator(c.api as any),/Could not restart/);assert.equal(c.enrolls,0);
});
