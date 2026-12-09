import assert from 'node:assert/strict';
import * as C from '../core.js';

let pass = 0, fail = 0;
const test = (name, fn) => { try { fn(); pass++; console.log('✓', name); } catch (e) { fail++; console.error('✗', name, '\n ', e.stack); } };

test('next due: days, weeks, months, years', () => {
  assert.equal(C.addEvery('2026-12-09', { n: 10, unit: 'day' }), '2026-12-19');
  assert.equal(C.addEvery('2026-12-28', { n: 2, unit: 'week' }), '2027-01-11');
  assert.equal(C.addEvery('2026-12-09', { n: 3, unit: 'month' }), '2027-03-09');
  assert.equal(C.addEvery('2026-12-09', { n: 1, unit: 'year' }), '2027-12-09');
  assert.equal(C.addEvery('2026-12-09', { n: 3, unit: 'year' }), '2029-12-09');
  assert.equal(C.addEvery('2026-12-09', null), '');
  assert.equal(C.addEvery('bad', { n: 1, unit: 'year' }), '');
});
test('next due: month-end clamps to the last day', () => {
  assert.equal(C.addEvery('2027-01-31', { n: 1, unit: 'month' }), '2027-02-28');
  assert.equal(C.addEvery('2028-01-31', { n: 1, unit: 'month' }), '2028-02-29');
  assert.equal(C.addEvery('2026-08-31', { n: 3, unit: 'month' }), '2026-11-30');
  assert.equal(C.addEvery('2026-10-31', { n: 6, unit: 'month' }), '2027-04-30');
});
test('next due: leap day', () => {
  assert.equal(C.addEvery('2028-02-29', { n: 1, unit: 'year' }), '2029-02-28');
  assert.equal(C.addEvery('2028-02-29', { n: 4, unit: 'year' }), '2032-02-29');
  assert.equal(C.addEvery('2028-02-28', { n: 1, unit: 'day' }), '2028-02-29');
  assert.equal(C.addEvery('2028-02-29', { n: 12, unit: 'month' }), '2029-02-28');
});
test('snooze moves from today, or from the due date if still ahead', () => {
  assert.equal(C.snoozeDate('2026-12-01', 3, '2026-12-09'), '2026-12-12');
  assert.equal(C.snoozeDate('2026-12-20', 7, '2026-12-09'), '2026-12-27');
  assert.equal(C.snoozeDate('2026-12-30', 14, '2026-12-09'), '2027-01-13');
});
test('due labels', () => {
  assert.equal(C.dueLabel('2026-12-14', '2026-12-09'), 'Due in 5 days');
  assert.equal(C.dueLabel('2026-12-09', '2026-12-09'), 'Due today');
  assert.equal(C.dueLabel('2026-12-10', '2026-12-09'), 'Due tomorrow');
  assert.equal(C.dueLabel('2026-12-08', '2026-12-09'), '1 day overdue');
  assert.equal(C.dueLabel('2026-11-29', '2026-12-09'), '10 days overdue');
});
test('age labels', () => {
  assert.equal(C.ageLabel('2023-08-01', '2026-12-09'), '3 years 4 months');
  assert.equal(C.ageLabel('2025-12-09', '2026-12-09'), '1 year');
  assert.equal(C.ageLabel('2026-07-31', '2026-12-09'), '4 months');
  assert.equal(C.ageLabel('2026-11-20', '2026-12-09'), '2 weeks');
  assert.equal(C.ageLabel('2027-01-01', '2026-12-09'), '');
});
test('pt-PT number parsing and formatting', () => {
  assert.equal(C.parseNum('12,5'), 12.5); assert.equal(C.parseNum('12.5'), 12.5); assert.equal(C.parseNum('1.234,5'), 1234.5);
  assert.equal(C.parseNum(''), null); assert.ok(Number.isNaN(C.parseNum('abc')));
  assert.equal(C.fmtKg(12.5), '12,5 kg'); assert.equal(C.fmtKg(4), '4 kg'); assert.equal(C.fmtKg(3.456), '3,46 kg');
  assert.match(C.money(45.5), /^45,50\s€$/);
});

const base = () => C.normData({
  pets: [{ id: 'p1', name: 'Bolinha', species: 'dog' }, { id: 'p2', name: 'Mia', species: 'cat' }],
  records: [
    { id: 'r1', petId: 'p1', type: 'vaccine', name: 'Rabies (antirrábica)', date: '2025-12-01', nextDue: '2026-12-01', every: { n: 1, unit: 'year' }, createdAt: 1 },
    { id: 'r2', petId: 'p1', type: 'deworm', kind: 'internal', name: 'Internal dewormer', date: '2026-09-12', nextDue: '2026-12-12', every: { n: 3, unit: 'month' }, createdAt: 2 },
    { id: 'r3', petId: 'p2', type: 'vaccine', name: 'Feline trivalent (RCP)', date: '2026-01-05', nextDue: '2027-01-05', createdAt: 3 },
    { id: 'r4', petId: 'p2', type: 'vaccine', name: 'FeLV', date: '2025-03-01', nextDue: '2026-03-01', createdAt: 4 },
    { id: 'r5', petId: 'p2', type: 'vaccine', name: 'felv', date: '2026-03-02', nextDue: '2027-03-02', createdAt: 5 },
    { id: 'r6', petId: 'p1', type: 'med', name: 'Antibiotic', date: '2026-12-05', endDate: '2026-12-15', dose: '1 tablet', createdAt: 6 },
  ],
  food: [{ id: 'f1', name: 'Dry food', bagKg: 12, opened: '2026-11-20', feeds: [{ petId: 'p1', g: 300 }], leadDays: 5 }],
});

test('due view: buckets across pets; superseded records drop out', () => {
  const d = base(), t = '2026-12-09';
  const items = C.dueItems(d, t);
  assert.ok(!items.some(i => i.id === 'r4'), 'FeLV 2025 superseded by the 2026 one (case-insensitive name)');
  const b = C.buckets(items, t);
  assert.deepEqual(b.overdue.map(i => i.id), ['r1']);
  assert.deepEqual(b.week.map(i => i.id), ['r2']); // the week ends Sunday 13 Dec
  assert.deepEqual(b.soon.map(i => i.id).sort(), ['f1', 'r3', 'r6']); // food: 40 days from 20 Nov, buy by 25 Dec
  assert.deepEqual(b.later.map(i => i.id), ['r5']);
  assert.equal(C.dueItems(d, t, 'p2').every(i => i.petIds.includes('p2')), true);
});
test('mark done logs a record and computes the next due date; snooze clears', () => {
  const d = base();
  d.records.find(r => r.id === 'r1').snooze = '2026-12-20';
  const rec = C.markDone(d, 'r1', { date: '2026-12-09', batch: 'A1' });
  assert.equal(rec.nextDue, '2027-12-09'); assert.equal(rec.snooze, ''); assert.equal(rec.batch, 'A1');
  assert.equal(C.isOpen(d.records.find(r => r.id === 'r1'), d.records), false);
  assert.equal(C.isOpen(rec, d.records), true);
  assert.equal(d.records.length, 7, 'old one kept as history');
  // interval guessed from dates when none was saved
  const r3 = C.markDone(d, 'r3', { date: '2027-01-05' });
  assert.equal(r3.nextDue, '2028-01-05');
  assert.deepEqual(C.guessEvery({ date: '2026-01-31', nextDue: '2026-04-30' }), { n: 3, unit: 'month' });
  assert.deepEqual(C.guessEvery({ date: '2026-01-01', nextDue: '2026-01-15' }), { n: 14, unit: 'day' });
});
test('snoozed record moves to the snooze date', () => {
  const d = base();
  d.records.find(r => r.id === 'r1').snooze = C.snoozeDate('2026-12-01', 7, '2026-12-09');
  const it = C.dueItems(d, '2026-12-09').find(i => i.id === 'r1');
  assert.equal(it.due, '2026-12-16');
});
test('food: days left and buy-by date', () => {
  const f = C.normFood({ name: 'x', bagKg: 12, opened: '2026-11-20', feeds: [{ petId: 'p1', g: 300 }, { petId: 'p2', g: 100 }], leadDays: 5 });
  const s = C.foodStatus(f, '2026-12-09');
  assert.equal(s.dailyG, 400); assert.equal(s.daysTotal, 30); assert.equal(s.runOut, '2026-12-20'); assert.equal(s.daysLeft, 11); assert.equal(s.buyBy, '2026-12-15');
  assert.equal(C.foodStatus(f, '2027-01-10').daysLeft, 0);
  assert.equal(C.foodStatus(C.normFood({ bagKg: 2.5, opened: '2026-12-01', feeds: [{ petId: 'p', g: 60 }] }), '2026-12-01').daysTotal, 41);
  assert.equal(C.foodStatus(C.normFood({ bagKg: 0, feeds: [] }), '2026-12-09').ok, false);
  C.newBag(f, '2026-12-19');
  assert.equal(f.opened, '2026-12-19'); assert.equal(C.foodStatus(f, '2026-12-19').daysLeft, 30);
});
test('weight chart: one point and many points', () => {
  assert.equal(C.weightChart([]).svg, '');
  const one = C.weightChart([{ date: '2026-12-01', kg: 12.4 }]);
  assert.equal(one.points.length, 1); assert.equal((one.svg.match(/<circle/g) || []).length, 1); assert.ok(!one.svg.includes('<path'));
  assert.ok(one.svg.includes('12,4 kg')); assert.ok(isFinite(one.points[0].x) && isFinite(one.points[0].y));
  const many = Array.from({ length: 60 }, (_, i) => ({ date: C.addDays('2025-01-01', i * 7), kg: 10 + Math.sin(i / 5) }));
  const ch = C.weightChart(many.slice().reverse(), { w: 320, h: 160 });
  assert.equal(ch.points.length, 60); assert.equal((ch.svg.match(/<circle/g) || []).length, 60);
  assert.ok(ch.points.every((p, i) => i === 0 || p.x > ch.points[i - 1].x), 'sorted by date');
  assert.ok(ch.points.every(p => p.x >= 40 && p.x <= 308 && p.y >= 12 && p.y <= 134), 'inside the plot');
  assert.equal((ch.svg.match(/ L/g) || []).length, 59);
  const flat = C.weightChart([{ date: '2026-01-01', kg: 5 }, { date: '2026-02-01', kg: 5 }]);
  assert.ok(flat.points.every(p => isFinite(p.y)));
});
test('.ics: events, alarms, escaping, folding, per pet', () => {
  const d = base();
  const ics = C.toICS(d, '2026-12-09', { now: new Date('2026-12-09T10:00:00Z') });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')); assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  const events = ics.split('BEGIN:VEVENT').length - 1;
  assert.equal(events, C.dueItems(d, '2026-12-09').length);
  assert.ok(ics.includes('UID:vaccine-r1@pet-care'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261209'), 'overdue placed today');
  assert.ok(ics.includes('SUMMARY:Bolinha: Rabies (antirrábica)'));
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, events * 2);
  assert.ok(ics.includes('TRIGGER;RELATED=START:-P2DT15H')); assert.ok(ics.includes('TRIGGER;RELATED=START:PT9H'));
  assert.ok(ics.includes('SUMMARY:Bolinha: Buy Dry food'));
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, 'folded: ' + line);
  d.pets[0].name = 'Rex, the; dog';
  assert.ok(C.toICS(d, '2026-12-09').includes('Rex\\, the\\; dog'));
  const one = C.toICS(d, '2026-12-09', { petId: 'p2' });
  assert.ok(!one.includes('Rex')); assert.ok(one.includes('Mia: Feline'));
});
test('backup: parse, preview, merge, replace round trip', () => {
  const d = base();
  const text = JSON.stringify({ app: 'pet-care', version: 1, ...d, photos: { ph1: 'data:image/jpeg;base64,AAA', bad: 'x' } });
  const res = C.parseBackup(text);
  assert.equal(res.ok, true); assert.deepEqual(res.data, d); assert.deepEqual(Object.keys(res.photos), ['ph1']);
  assert.equal(C.parseBackup('{').ok, false); assert.equal(C.parseBackup('{"app":"other","pets":[]}').ok, false);
  const cur = C.normData({ pets: [{ id: 'p1', name: 'Old name', updatedAt: 1 }, { id: 'p9', name: 'Only here' }] });
  d.pets[0].updatedAt = 5;
  assert.deepEqual(C.previewImport(cur, d).pets, { total: 2, added: 1 });
  const m = C.mergeData(cur, d);
  assert.equal(m.pets.length, 3); assert.equal(m.pets.find(p => p.id === 'p1').name, 'Bolinha');
  assert.deepEqual(C.normData(JSON.parse(JSON.stringify(m))), C.normData(m));
});
test('presets are pre-fills with intervals for each species', () => {
  for (const sp of Object.keys(C.SPECIES)) for (const x of [...C.PRESETS[sp].vaccine, ...C.PRESETS[sp].deworm]) assert.ok(C.normEvery(x.every), sp + ' ' + x.name);
  assert.ok(C.PRESETS.dog.vaccine.some(x => /Rabies/.test(x.name)));
  assert.ok(C.PRESETS.cat.vaccine.some(x => /trivalent/i.test(x.name)));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
