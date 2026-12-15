import {test} from 'node:test';
import assert from 'node:assert/strict';
import { trackNewAlerts } from '../src/services/newAlerts.ts';
test('only a new unread notification for the current recipient triggers the banner',()=>{
  const next=trackNewAlerts();
  const old={id:'old',recipientId:'teacher',read:false,createdAt:'1',title:'',message:'',timestamp:'',category:'system' as const};
  const fresh={...old,id:'new'};
  assert.deepEqual(next('teacher',[old]),[]);
  assert.deepEqual(next('teacher',[fresh,old]),[fresh]);
  assert.deepEqual(next('teacher',[fresh,{...old,read:true}]),[]);
  const updated={...fresh,createdAt:'2'};
  assert.deepEqual(next('teacher',[updated,old]),[updated]);
  assert.deepEqual(next('student',[updated]),[]);
  assert.deepEqual(next('student',[fresh]),[]);
});
