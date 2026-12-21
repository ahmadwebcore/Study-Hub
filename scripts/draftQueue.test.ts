import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftQueue } from '../src/lib/draftQueue.ts';

test('draft writes keep the latest answer per question and finish before submission', async () => {
  const writes: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(done => {release = done;});
  const queue = draftQueue<{questionId:string; text:string}>(async item => {
    writes.push(item.text);
    await gate;
    return {success:true};
  }, () => {});
  queue.enqueue({questionId:'A',text:'first'});
  queue.enqueue({questionId:'A',text:'intermediate'});
  queue.enqueue({questionId:'B',text:'other'});
  queue.enqueue({questionId:'A',text:'latest'});
  const submitted = queue.flush().then(() => writes.push('submit'));
  await Promise.resolve();
  assert.deepEqual(writes,['first']);
  release();
  await submitted;
  assert.deepEqual(writes,['first','latest','other','submit']);
});

test('a different successful answer cannot clear an earlier save error', async () => {
  let fail = true;
  let error = false;
  const queue = draftQueue(async a => ({success:a.questionId !== 'A' || !fail}), (_,failed)=>{error=failed;});
  queue.enqueue({questionId:'A'});
  queue.enqueue({questionId:'B'});
  await queue.flush();
  assert.equal(error,true);
  fail = false;
  queue.enqueue({questionId:'A'});
  await queue.flush();
  assert.equal(error,false);
});
