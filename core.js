/* Pet Care: pure logic (dates, due maths, food, weight chart, .ics, backup). No DOM, so it runs in Node tests too.
   Dates are 'YYYY-MM-DD' strings in the device's local calendar; arithmetic uses UTC day numbers, so DST never shifts a day. */

export const APP = 'pet-care';
export const SOON_DAYS = 30;
export const SPECIES = { dog: 'Dog', cat: 'Cat', rabbit: 'Rabbit', bird: 'Bird', other: 'Other' };
export const TYPES = { vaccine: 'Vaccine', deworm: 'Deworming', visit: 'Vet visit', med: 'Medication' };
export const UNITS = { day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'] };

/* ---------- Dates ---------- */

export const pad = n => String(n).padStart(2, '0');
export function parseISO(s) { const [y, m, d] = String(s).split('-').map(Number); return { y, m, d }; }
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function isValidISO(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISO(s);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}
export const dayNum = s => { const { y, m, d } = parseISO(s); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
export const fromDayNum = n => new Date(n * 864e5).toISOString().slice(0, 10);
export const addDays = (s, n) => fromDayNum(dayNum(s) + n);
export const daysBetween = (a, b) => dayNum(b) - dayNum(a);
export const maxISO = (...ds) => ds.filter(Boolean).sort().pop() || '';
/* Month arithmetic keeps the day of the month, or the month's last day when it is shorter
   (31 Jan + 1 month → 28/29 Feb; 29 Feb + 1 year → 28 Feb). */
export function addMonths(s, n) {
  const { y, m, d } = parseISO(s);
  const t = y * 12 + (m - 1) + n;
  const ny = Math.floor(t / 12), nm = t - ny * 12 + 1;
  return `${String(ny).padStart(4, '0')}-${pad(nm)}-${pad(Math.min(d, daysInMonth(ny, nm)))}`;
}
export function todayISO(now = new Date()) { return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; }
export const weekdayMon0 = s => ((dayNum(s) + 3) % 7 + 7) % 7;
export const weekEnd = s => addDays(s, 6 - weekdayMon0(s));

export function normEvery(e) {
  if (!e || typeof e !== 'object') return null;
  const n = Math.round(Number(e.n));
  if (!(n >= 1 && n <= 999) || !UNITS[e.unit]) return null;
  return { n, unit: e.unit };
}
export function everyLabel(e) {
  e = normEvery(e); if (!e) return '';
  return e.n === 1 ? `Every ${UNITS[e.unit][0]}` : `Every ${e.n} ${UNITS[e.unit][1]}`;
}
export function addEvery(date, every) {
  const e = normEvery(every); if (!e || !isValidISO(date)) return '';
  if (e.unit === 'day') return addDays(date, e.n);
  if (e.unit === 'week') return addDays(date, 7 * e.n);
  if (e.unit === 'month') return addMonths(date, e.n);
  return addMonths(date, 12 * e.n);
}
/* Snoozing moves the due date by `days` from today, or from the due date if it hasn't arrived yet. */
export const snoozeDate = (due, days, today) => addDays(maxISO(due, today), days);

/* Age from a birth date: "3 years 4 months", "5 months", "2 weeks". */
export function ageLabel(birth, today) {
  if (!isValidISO(birth) || birth > today) return '';
  let months = 0;
  while (addMonths(birth, months + 1) <= today) months++;
  const y = Math.floor(months / 12), m = months % 12;
  if (y) return `${y} ${y === 1 ? 'year' : 'years'}${m ? ` ${m} ${m === 1 ? 'month' : 'months'}` : ''}`;
  if (m) return `${m} ${m === 1 ? 'month' : 'months'}`;
  const w = Math.floor(daysBetween(birth, today) / 7);
  if (w) return `${w} ${w === 1 ? 'week' : 'weeks'}`;
  const d = daysBetween(birth, today);
  return `${d} ${d === 1 ? 'day' : 'days'}`;
}

/* ---------- Formatting (pt-PT) ---------- */

export function fmtDate(iso) { if (!isValidISO(iso)) return '–'; const { y, m, d } = parseISO(iso); return `${pad(d)}/${pad(m)}/${y}`; }
const nf = (min, max) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: min, maximumFractionDigits: max });
export const fmtNum = (n, max = 2) => (n == null || !isFinite(n) ? '–' : nf(0, max).format(n));
export const fmtKg = n => (n == null || !isFinite(n) ? '–' : `${nf(0, 2).format(n)} kg`);
export const money = n => (n == null || !isFinite(n) ? '' : new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n));
/* "12,5" or "12.5" → 12.5; empty → null; junk → NaN. */
export function parseNum(s) {
  if (s == null) return null;
  const t = String(s).trim().replace(/\s|€|kg|g$/gi, '');
  if (!t) return null;
  const c = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^-?\d+(\.\d+)?$/.test(c) ? Number(c) : NaN;
}
export const numField = n => (n == null || n === '' ? '' : String(n).replace('.', ','));
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function dueLabel(due, today) {
  const d = daysBetween(today, due);
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  if (d > 1) return `Due in ${d} days`;
  if (d === -1) return '1 day overdue';
  return `${-d} days overdue`;
}

/* ---------- Presets: pre-fills only (general info, confirm with your vet) ---------- */

export const PRESETS = {
  dog: {
    vaccine: [
      { name: 'Rabies (antirrábica)', every: { n: 1, unit: 'year' }, note: 'Mandatory in Portugal for dogs over 3 months. Some vaccines last 3 years: use the date your vet writes in the booklet.' },
      { name: 'DHPPi + Leptospirosis', every: { n: 1, unit: 'year' }, note: 'Distemper, hepatitis, parvovirus, parainfluenza and leptospirosis. Core parts are often every 3 years after the first year; leptospirosis yearly.' },
      { name: 'Kennel cough (Bordetella)', every: { n: 1, unit: 'year' } },
      { name: 'Leishmaniasis', every: { n: 1, unit: 'year' } },
    ],
    deworm: [
      { name: 'Internal dewormer', kind: 'internal', every: { n: 3, unit: 'month' } },
      { name: 'Flea and tick (spot-on or tablet)', kind: 'external', every: { n: 1, unit: 'month' } },
      { name: 'Repellent collar', kind: 'external', every: { n: 6, unit: 'month' } },
    ],
  },
  cat: {
    vaccine: [
      { name: 'Feline trivalent (RCP)', every: { n: 1, unit: 'year' }, note: 'Rhinotracheitis, calicivirus, panleukopenia. Some protocols use 3 years for indoor adults.' },
      { name: 'Feline leukaemia (FeLV)', every: { n: 1, unit: 'year' } },
      { name: 'Rabies (antirrábica)', every: { n: 1, unit: 'year' }, note: 'Needed to travel abroad.' },
    ],
    deworm: [
      { name: 'Internal dewormer', kind: 'internal', every: { n: 3, unit: 'month' } },
      { name: 'Flea and tick (spot-on)', kind: 'external', every: { n: 1, unit: 'month' } },
    ],
  },
  rabbit: {
    vaccine: [{ name: 'Myxomatosis + RHD (1 and 2)', every: { n: 1, unit: 'year' } }],
    deworm: [
      { name: 'Internal dewormer', kind: 'internal', every: { n: 6, unit: 'month' } },
      { name: 'Flea treatment', kind: 'external', every: { n: 1, unit: 'month' } },
    ],
  },
  bird: { vaccine: [], deworm: [{ name: 'Internal dewormer', kind: 'internal', every: { n: 6, unit: 'month' } }] },
  other: { vaccine: [], deworm: [{ name: 'Internal dewormer', kind: 'internal', every: { n: 3, unit: 'month' } }] },
};

/* ---------- Data ---------- */

export const newId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
export const emptyData = () => ({ pets: [], records: [], weights: [], food: [] });
const str = v => (v == null ? '' : String(v)).slice(0, 2000);
const iso = v => (isValidISO(v) ? v : '');
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const ids = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : []);

export function normPet(p) {
  return {
    id: str(p.id) || newId(), name: str(p.name).trim() || 'Pet', species: SPECIES[p.species] ? p.species : 'other',
    breed: str(p.breed), sex: ['m', 'f'].includes(p.sex) ? p.sex : '', neutered: !!p.neutered, birth: iso(p.birth),
    chip: str(p.chip), photo: str(p.photo), insurer: str(p.insurer), policy: str(p.policy),
    vetName: str(p.vetName), vetPhone: str(p.vetPhone), vetAddress: str(p.vetAddress), notes: str(p.notes),
    createdAt: num(p.createdAt) || 0, updatedAt: num(p.updatedAt) || 0,
  };
}
export function normRecord(r) {
  return {
    id: str(r.id) || newId(), petId: str(r.petId), type: TYPES[r.type] ? r.type : 'visit', date: iso(r.date), name: str(r.name).trim(),
    nextDue: iso(r.nextDue), every: normEvery(r.every), snooze: iso(r.snooze),
    kind: ['internal', 'external', 'both'].includes(r.kind) ? r.kind : '', batch: str(r.batch), vet: str(r.vet),
    diagnosis: str(r.diagnosis), cost: num(r.cost), photos: ids(r.photos), dose: str(r.dose), schedule: str(r.schedule),
    endDate: iso(r.endDate), notes: str(r.notes), createdAt: num(r.createdAt) || 0, updatedAt: num(r.updatedAt) || 0,
  };
}
export const normWeight = w => ({ id: str(w.id) || newId(), petId: str(w.petId), date: iso(w.date), kg: num(w.kg), updatedAt: num(w.updatedAt) || 0 });
export function normFood(f) {
  return {
    id: str(f.id) || newId(), name: str(f.name).trim() || 'Food', bagKg: num(f.bagKg), opened: iso(f.opened),
    feeds: (Array.isArray(f.feeds) ? f.feeds : []).map(x => ({ petId: str(x && x.petId), g: num(x && x.g) })).filter(x => x.petId && x.g > 0),
    leadDays: Number.isInteger(f.leadDays) && f.leadDays >= 0 && f.leadDays <= 60 ? f.leadDays : 5,
    snooze: iso(f.snooze), bags: num(f.bags) || 0, notes: str(f.notes), updatedAt: num(f.updatedAt) || 0,
  };
}
export function normData(d) {
  d = d && typeof d === 'object' ? d : {};
  const arr = (a, fn) => (Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(fn) : []);
  return { pets: arr(d.pets, normPet), records: arr(d.records, normRecord), weights: arr(d.weights, normWeight).filter(w => w.kg > 0 && w.date), food: arr(d.food, normFood) };
}
export const photoIdsOf = d => [...new Set([...d.pets.map(p => p.photo).filter(Boolean), ...d.records.flatMap(r => r.photos)])];

/* ---------- Due items ---------- */

const sameSeries = (a, b) => a.petId === b.petId && a.type === b.type && a.name.toLowerCase() === b.name.toLowerCase() && (a.type !== 'deworm' || (a.kind || '') === (b.kind || ''));
/* A vaccine or deworming record is "open" when it has a next due date and no later record of the same series exists. */
export function isOpen(rec, records) {
  if (!(rec.type === 'vaccine' || rec.type === 'deworm') || !rec.nextDue) return false;
  return !records.some(o => o.id !== rec.id && sameSeries(o, rec) && (o.date > rec.date || (o.date === rec.date && (o.createdAt || 0) > (rec.createdAt || 0))));
}
export const effectiveDue = rec => maxISO(rec.nextDue, rec.snooze);

export function foodStatus(f, today) {
  const dailyG = f.feeds.reduce((a, x) => a + x.g, 0);
  if (!(f.bagKg > 0) || !(dailyG > 0) || !f.opened) return { dailyG, ok: false };
  const daysTotal = Math.floor((f.bagKg * 1000) / dailyG);
  const runOut = addDays(f.opened, daysTotal);
  const daysLeft = Math.max(0, daysBetween(today, runOut));
  const buyBy = addDays(runOut, -f.leadDays);
  return { ok: true, dailyG, daysTotal, runOut, daysLeft, buyBy, due: maxISO(buyBy, f.snooze), pct: daysTotal ? Math.max(0, Math.min(1, daysLeft / daysTotal)) : 0 };
}

/* Everything with a date, across all pets: open vaccines and dewormings, food to buy, medication courses ending. */
export function dueItems(data, today, petId) {
  const pets = new Map(data.pets.map(p => [p.id, p]));
  const out = [];
  for (const r of data.records) {
    if (!pets.has(r.petId) || (petId && r.petId !== petId)) continue;
    if (isOpen(r, data.records)) out.push({ kind: r.type, id: r.id, petIds: [r.petId], title: r.name || TYPES[r.type], due: effectiveDue(r), rec: r });
    if (r.type === 'med' && r.endDate && r.endDate >= today) out.push({ kind: 'med', id: r.id, petIds: [r.petId], title: `${r.name || 'Medication'} course ends`, due: r.endDate, rec: r, info: true });
  }
  for (const f of data.food) {
    const st = foodStatus(f, today);
    const fp = f.feeds.map(x => x.petId).filter(id => pets.has(id));
    if (!st.ok || (petId && !fp.includes(petId))) continue;
    out.push({ kind: 'food', id: f.id, petIds: fp, title: `Buy ${f.name}`, due: st.due, food: f, st });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}
export function buckets(items, today) {
  const we = weekEnd(today), soon = addDays(today, SOON_DAYS);
  const b = { overdue: [], week: [], soon: [], later: [] };
  for (const it of items) {
    if (it.info && it.due > soon) continue;
    if (it.due < today) b.overdue.push(it);
    else if (it.due <= we) b.week.push(it);
    else if (it.due <= soon) b.soon.push(it);
    else b.later.push(it);
  }
  return b;
}

/* Mark done: a new record of the same series dated `date`, next due = date + interval. The old one stays as history. */
export function markDone(data, recId, { date, nextDue, batch, vet, notes, product } = {}, now = Date.now()) {
  const old = data.records.find(r => r.id === recId);
  if (!old) return null;
  const every = old.every || guessEvery(old);
  const rec = normRecord({
    ...old, id: newId(), date, name: product || old.name, every, nextDue: nextDue || addEvery(date, every), snooze: '',
    batch: batch ?? '', vet: vet ?? old.vet, notes: notes ?? '', cost: null, photos: [], createdAt: now, updatedAt: now,
  });
  data.records.push(rec);
  return rec;
}
/* For records saved with only a next-due date, the interval is the gap between the two dates, in whole months when it is one. */
export function guessEvery(r) {
  if (!r.date || !r.nextDue || r.nextDue <= r.date) return null;
  for (let m = 1; m <= 60; m++) if (addMonths(r.date, m) === r.nextDue) return m % 12 === 0 ? { n: m / 12, unit: 'year' } : { n: m, unit: 'month' };
  return { n: daysBetween(r.date, r.nextDue), unit: 'day' };
}
/* Log a new bag opened today (or `date`). */
export function newBag(f, date, now = Date.now()) { Object.assign(f, { opened: date, snooze: '', bags: (f.bags || 0) + 1, updatedAt: now }); return f; }

/* ---------- Weight chart (SVG string) ---------- */

export function weightChart(entries, { w = 320, h = 160, pad = { l: 40, r: 12, t: 12, b: 26 } } = {}) {
  const pts = entries.filter(e => e.kg > 0 && isValidISO(e.date)).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!pts.length) return { svg: '', points: [] };
  let lo = Math.min(...pts.map(p => p.kg)), hi = Math.max(...pts.map(p => p.kg));
  const span = hi - lo || Math.max(0.5, hi * 0.1);
  lo = Math.max(0, lo - span * 0.15); hi = hi + span * 0.15;
  const d0 = dayNum(pts[0].date), d1 = dayNum(pts[pts.length - 1].date);
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const x = d => (d1 === d0 ? pad.l + iw / 2 : pad.l + ((dayNum(d) - d0) / (d1 - d0)) * iw);
  const y = kg => pad.t + (1 - (kg - lo) / (hi - lo)) * ih;
  const r1 = n => Math.round(n * 10) / 10;
  const points = pts.map(p => ({ x: r1(x(p.date)), y: r1(y(p.kg)), date: p.date, kg: p.kg }));
  const ticks = [hi, (hi + lo) / 2, lo];
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(`Weight chart: ${points.length} ${points.length === 1 ? 'entry' : 'entries'}, latest ${fmtKg(pts[pts.length - 1].kg)}`)}">`;
  for (const t of ticks) s += `<line class="grid" x1="${pad.l}" x2="${w - pad.r}" y1="${r1(y(t))}" y2="${r1(y(t))}"/><text class="tick" x="${pad.l - 6}" y="${r1(y(t)) + 4}" text-anchor="end">${fmtNum(t, 1)}</text>`;
  s += `<text class="tick" x="${pad.l}" y="${h - 6}" text-anchor="${points.length === 1 ? 'middle' : 'start'}"${points.length === 1 ? ` dx="${iw / 2}"` : ''}>${fmtDate(pts[0].date)}</text>`;
  if (points.length > 1) {
    s += `<text class="tick" x="${w - pad.r}" y="${h - 6}" text-anchor="end">${fmtDate(pts[pts.length - 1].date)}</text>`;
    s += `<path class="line" d="${points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')}"/>`;
  }
  for (const p of points) s += `<circle class="dot" cx="${p.x}" cy="${p.y}" r="${points.length > 40 ? 2 : 3.5}"><title>${fmtDate(p.date)}: ${fmtKg(p.kg)}</title></circle>`;
  return { svg: s + '</svg>', points };
}

/* ---------- iCalendar (.ics) ---------- */

function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
export function icsFold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = []; let cur = '', bytes = 0, limit = 75;
  for (const ch of line) { const b = enc.encode(ch).length; if (bytes + b > limit) { out.push(cur); cur = ''; bytes = 0; limit = 74; } cur += ch; bytes += b; }
  out.push(cur);
  return out.join('\r\n ');
}
const ymd = s => s.replace(/-/g, '');
const stamp = now => now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/* One all-day event per due item, each with two alerts: 09:00 three days before, and 09:00 on the day.
   Overdue items are placed today. Stable UIDs, so re-importing replaces rather than duplicates. */
export function toICS(data, today, { petId, now = new Date() } = {}) {
  const pets = new Map(data.pets.map(p => [p.id, p]));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tuna Utility Tools//Pet Care//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Pet Care'];
  for (const it of dueItems(data, today, petId)) {
    const start = maxISO(it.due, today);
    const who = it.petIds.map(id => pets.get(id)?.name).filter(Boolean).join(', ');
    const summary = `${who}: ${it.title}`;
    const desc = [
      it.rec && TYPES[it.rec.type], it.rec?.every && everyLabel(it.rec.every), it.rec?.vet && `Vet: ${it.rec.vet}`,
      it.st && `Runs out ${fmtDate(it.st.runOut)}`, it.due < today && `Was due ${fmtDate(it.due)}`,
      'From Pet Care. Re-export after changes to keep your calendar in step.',
    ].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:${it.kind}-${it.id}@${APP}`, `DTSTAMP:${stamp(now)}`, `DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(addDays(start, 1))}`,
      `SUMMARY:${icsEscape(summary)}`, `DESCRIPTION:${icsEscape(desc)}`, `CATEGORIES:${icsEscape(it.kind === 'food' ? 'Food' : TYPES[it.kind] || 'Pet')}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(summary)}`, 'TRIGGER;RELATED=START:-P2DT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(summary)}`, 'TRIGGER;RELATED=START:PT9H', 'END:VALARM',
      'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

/* ---------- Backup ---------- */

export function parseBackup(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { return { ok: false, error: "This file isn't valid JSON." }; }
  if (!o || typeof o !== 'object' || (o.app && o.app !== APP) || !Array.isArray(o.pets)) return { ok: false, error: "This doesn't look like a Pet Care backup." };
  const photos = {};
  if (o.photos && typeof o.photos === 'object') for (const [k, v] of Object.entries(o.photos)) if (typeof v === 'string' && v.startsWith('data:image/')) photos[k] = v;
  return { ok: true, data: normData(o), photos };
}
const byId = a => new Map(a.map(x => [x.id, x]));
export function previewImport(cur, inc) {
  const out = {};
  for (const k of ['pets', 'records', 'weights', 'food']) {
    const have = byId(cur[k]);
    out[k] = { total: inc[k].length, added: inc[k].filter(x => !have.has(x.id)).length };
  }
  return out;
}
/* Merge: add what's new; for the same id keep whichever was changed last. */
export function mergeData(cur, inc) {
  const out = {};
  for (const k of ['pets', 'records', 'weights', 'food']) {
    const m = byId(cur[k]);
    for (const x of inc[k]) { const c = m.get(x.id); if (!c || (x.updatedAt || 0) > (c.updatedAt || 0)) m.set(x.id, x); }
    out[k] = [...m.values()];
  }
  return out;
}
