import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleWeek, scheduleWeeks } from '../src/services/scheduleFilters.ts';
test('week matching uses stored dates, independent of legacy IDs or UUIDs', () => {
  assert.equal(scheduleWeek('Dec 9, 2026'), '2026-12-07');
  assert.equal(scheduleWeek('2026-12-12'), '2026-12-07');
  assert.equal(scheduleWeek('2026-12-14'), '2026-12-14');
  assert.equal(scheduleWeek('2027-01-01'), '2026-12-28');
});
test('dropdown includes new dates and ignores invalid dates without fabricating weeks', () => {
  assert.deepEqual(scheduleWeeks([{date:'2027-04-05'},{date:'2027-04-06'},{date:'invalid'}]).map(w=>w.id), ['all','2027-04-05']);
});
