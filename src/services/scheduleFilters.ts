type ScheduledTest = { date: string };
export function scheduleWeek(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '';
  const monday = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(date + 'T00:00:00Z')
    : new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return monday.toISOString().slice(0, 10);
}
export function scheduleWeeks(tests: ScheduledTest[]) {
  return [{ id: 'all', label: 'All Weeks (Full Timetable)' }, ...[...new Set(tests.map(t => scheduleWeek(t.date)).filter(Boolean))].sort().map(id => {
    const start = new Date(id + 'T00:00:00Z');
    const end = new Date(start); end.setUTCDate(end.getUTCDate() + 6);
    const format = (date: Date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    return { id, label: `${format(start)} – ${format(end)}` };
  })];
}
