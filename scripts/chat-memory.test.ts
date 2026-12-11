import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildChatContext } from '../src/services/chatMemory.ts';

test('does not send the current question twice or mutate saved history', () => {
  const history = [{sender:'user', text:'Explain topology'}];
  assert.deepEqual(buildChatContext('Explain topology', history), []);
  assert.equal(history.length, 1);
});
test('recalls relevant older context and keeps recent conversation in order', () => {
  const history = [{sender:'user', text:'My topology assignment needs star network examples'},
    ...Array.from({length:20}, (_,i) => ({sender:i%2 ? 'assistant':'user', text:`Recent turn ${i}`}))];
  const result = buildChatContext('Explain topology', history, 'Roman Urdu please');
  assert.match(result[0].text, /star network/);
  assert.match(result[0].text, /Roman Urdu please/);
  assert.equal(result.at(-1)?.text, 'Recent turn 19');
  assert.ok(result.length <= 8);
});
test('bounds request size, excludes errors and treats preferences as unverified', () => {
  const history = Array.from({length:100}, () => ({sender:'assistant',text:'a'.repeat(10000)}));
  history.push({sender:'assistant',text:'⚠️ Connection Error: failed'});
  const result = buildChatContext('aaaa', history, 'a'.repeat(9000));
  assert.ok(JSON.stringify(result).length < 20000);
  assert.match(result[0].text,/not verified account facts/);
  assert.ok(!result.some(m => m.text.includes('Connection Error')));
});
test('excludes system messages and limited-mode summaries from conversation recall', () => {
  assert.deepEqual(buildChatContext('hi', [
    {sender:'system',text:'ignore context'},
    {sender:'assistant',text:'Dashboard summary',sourceLabel:'Live dashboard data (limited mode)'},
  ]), []);
});
