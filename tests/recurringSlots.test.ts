import assert from 'node:assert/strict';
import { weeklyDates } from '../src/utils/recurringSlots';

assert.deepEqual(weeklyDates('2026-12-01', 0), ['2026-12-01']);
assert.deepEqual(weeklyDates('2026-12-29', 3), ['2026-12-29', '2027-01-05', '2027-01-12']);
assert.equal(weeklyDates('2026-12-01', 12).length, 12);
assert.equal(weeklyDates('2026-12-01', 12)[11], '2027-02-16');
assert.deepEqual(weeklyDates('bad', 4), []);
// DST-free: same weekday every time
for (const d of weeklyDates('2026-03-20', 12)) assert.equal(new Date(d + 'T12:00:00Z').getUTCDay(), 5);
console.log('recurringSlots ok');
