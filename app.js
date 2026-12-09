/* Pet Care: the interface. Data in localStorage (`pet-care-data`), photos in IndexedDB (`pet-care`). */
import * as C from './core.js';
import * as DB from './db.js';
import { compress } from './img.js';

const APP = C.APP;
const KEY = 'pet-care-data', THEME_KEY = 'pet-care-theme', UI_KEY = 'pet-care-ui';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (id, cls = 'i') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const today = () => C.todayISO();
const TABS = ['due', 'pets', 'food', 'more'];

/* ---------- State ---------- */
function load() { try { return C.normData(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return C.emptyData(); } }
function loadUI() { try { return { notify: false, lastNotify: '', lastBackup: 0, petFilter: '', ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch (e) { return { notify: false, lastNotify: '', lastBackup: 0, petFilter: '' }; } }
let data = load();
let ui = loadUI();
let tab = 'due';

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch (e) { toast('Could not save: this device is out of storage.'); }
}
const saveUI = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) {} };
/* Every save path goes through here: store, tell Tuna Sync, repaint. Pulls from Drive use persist() only. */
function save() {
  persist();
  try { window.TunaSync?.changed(APP); } catch (e) { /* sync is optional */ }
  render();
}
const petById = id => data.pets.find(p => p.id === id);
const sortedPets = () => data.pets.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt'));

/* ---------- Photos ---------- */
const urls = new Map();
async function photoURL(id) {
  if (!id) return '';
  if (urls.has(id)) return urls.get(id);
  try { const b = await DB.get(id); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(id, u); return u; } catch (e) { return ''; }
}
function resetPhotoCache() { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
/* Fill every <img data-photo> under root. */
function hydrate(root = document) {
  root.querySelectorAll('img[data-photo]').forEach(async img => {
    const u = await photoURL(img.dataset.photo);
    if (u) { img.src = u; img.hidden = false; } else img.closest('.av')?.classList.add('noimg');
  });
}
function avatar(p, cls = '') {
  if (p && p.photo) return `<span class="av ${cls}"><img data-photo="${esc(p.photo)}" alt="" hidden></span>`;
  return `<span class="av ${cls}" aria-hidden="true">${p ? esc(p.name.slice(0, 1).toUpperCase()) : icon('paw')}</span>`;
}

/* ---------- Toast + confirm ---------- */
let toastTimer = null;
function toast(msg, undo) {
  const t = $('#toast');
  const top = [...document.querySelectorAll('dialog[open]')].pop();
  (top || document.body).append(t);
  $('#toast-msg').textContent = msg;
  const b = $('#toast-btn');
  b.hidden = !undo;
  b.onclick = undo ? async () => { t.hidden = true; clearTimeout(toastTimer); await undo(); toast('Restored.'); } : null;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 3200);
}
function confirmBox(msg, { title = 'Are you sure?', ok = 'OK', danger = false } = {}) {
  return new Promise(resolve => {
    const d = $('#confirm-dlg');
    $('#cf-h').textContent = title; $('#cf-msg').textContent = msg;
    const yes = $('#cf-yes'); yes.textContent = ok; yes.classList.toggle('danger', danger); yes.classList.toggle('primary', !danger);
    const done = v => { d.close(); resolve(v); };
    yes.onclick = () => done(true); $('#cf-no').onclick = () => done(false);
    d.oncancel = e => { e.preventDefault(); done(false); };
    d.showModal();
  });
}
/* Deletes with undo: snapshot the data and the photos that disappear, then restore both on Undo. */
async function removeWithUndo(label, mutate) {
  const before = JSON.stringify(data);
  const had = new Set(C.photoIdsOf(data));
  mutate();
  const left = new Set(C.photoIdsOf(data));
  const gone = [...had].filter(id => !left.has(id));
  const blobs = [];
  for (const id of gone) { const b = await DB.get(id).catch(() => null); if (b) blobs.push({ id, blob: b }); }
  await DB.write({ del: gone }).catch(() => {});
  save();
  toast(label, async () => {
    await DB.write({ put: blobs }).catch(() => {});
    data = C.normData(JSON.parse(before));
    save();
  });
}

/* ---------- Dialog helpers ---------- */
document.addEventListener('click', e => { const c = e.target.closest('[data-close]'); if (c) c.closest('dialog').close(); });
function openDlg(id) { const d = $('#' + id); if (!d.open) d.showModal(); return d; }
const val = id => $('#' + id).value;
const setVal = (id, v) => { $('#' + id).value = v ?? ''; };
function err(id, show) { const e = $('#' + id); e.hidden = !show; return show; }

/* ---------- Render ---------- */
function render() {
  if (ui.petFilter && !petById(ui.petFilter)) ui.petFilter = '';
  renderDue(); renderPets(); renderFood(); renderMore();
  if ($('#petview-dlg').open && viewPetId) renderPetView();
  hydrate();
}

function whenHTML(it, t) {
  const sub = it.kind === 'food' ? `buy by ${C.fmtDate(it.due)}` : C.fmtDate(it.due);
  const lbl = it.info ? (it.due === t ? 'Ends today' : `Ends in ${C.daysBetween(t, it.due)} days`) : C.dueLabel(it.due, t);
  return `<span class="when">${esc(lbl)}<small>${esc(sub)}</small></span>`;
}
function itemMeta(it) {
  const names = it.petIds.map(id => petById(id)?.name).filter(Boolean).join(', ');
  const kind = it.kind === 'food' ? `${C.fmtNum(it.st.daysLeft, 0)} days of food left` : it.kind === 'med' ? (it.rec.dose || 'Medication') : C.TYPES[it.kind];
  const snoozed = (it.rec?.snooze && it.rec.snooze > it.rec.nextDue) || (it.food?.snooze && it.food.snooze > it.st.buyBy) ? ' · snoozed' : '';
  return `${names} · ${kind}${snoozed}`;
}
function taskLI(it, bucket, t) {
  const pet = petById(it.petIds[0]);
  return `<li class="task b-${bucket}">
    <button type="button" class="check-btn${it.info ? ' info' : ''}" data-done="${it.kind}:${esc(it.id)}" aria-label="${it.info ? 'Details' : it.kind === 'food' ? 'Log a new bag' : 'Mark done'}: ${esc(it.title)}"><span>${icon('check')}</span></button>
    <button type="button" class="task-main" data-item="${it.kind}:${esc(it.id)}">
      ${avatar(it.petIds.length === 1 ? pet : null, 'sm')}
      <span class="task-text"><span class="nm">${esc(it.title)}</span><span class="meta">${esc(itemMeta(it))}</span></span>
      ${whenHTML(it, t)}
    </button></li>`;
}

function renderDue() {
  const t = today();
  const all = C.dueItems(data, t);
  const items = ui.petFilter ? all.filter(i => i.petIds.includes(ui.petFilter)) : all;
  const b = C.buckets(items, t);
  const overdueAll = C.buckets(all, t).overdue.length;
  const cnt = $('#due-count'); cnt.hidden = !overdueAll; cnt.textContent = overdueAll;
  const el = $('#due-body');
  if (!data.pets.length) {
    el.innerHTML = `<div class="card empty"><div class="art">${icon('paw')}</div><h2>Your pets' care, in one place</h2>
      <p>Add a pet, then log vaccines, deworming, vet visits and weight. Pet Care shows what's due and reminds you before it is.</p>
      <div class="btn-row"><button type="button" class="btn primary" data-action="add-pet">${icon('plus')}Add your first pet</button></div>
      <p class="hint small" style="margin:16px 0 0">Everything stays on this device. Nothing to sign up for.</p></div>`;
    return;
  }
  let h = `<div class="card summary">
    <div class="sum overdue${b.overdue.length ? '' : ' zero'}"><b>${b.overdue.length}</b><span>Overdue</span></div>
    <div class="sum week${b.week.length ? '' : ' zero'}"><b>${b.week.length}</b><span>This week</span></div>
    <div class="sum${b.soon.length ? '' : ' zero'}"><b>${b.soon.length}</b><span>Next 30 days</span></div></div>`;
  if (data.pets.length > 1) {
    h += `<div class="filters" role="group" aria-label="Show pet"><button type="button" class="chip" data-filter="" aria-pressed="${!ui.petFilter}">All pets</button>` +
      sortedPets().map(p => `<button type="button" class="chip" data-filter="${esc(p.id)}" aria-pressed="${ui.petFilter === p.id}">${esc(p.name)}</button>`).join('') + '</div>';
  }
  const sec = (key, title, list) => list.length ? `<div class="section-h ${key}"><h2>${title}</h2><span>${list.length}</span></div><ul class="card tasks">${list.map(i => taskLI(i, key, t)).join('')}</ul>` : '';
  h += sec('overdue', 'Overdue', b.overdue) + sec('week', 'This week', b.week) + sec('soon', 'Next 30 days', b.soon);
  if (!b.overdue.length && !b.week.length && !b.soon.length) {
    h += `<div class="card allclear" style="margin-top:14px"><span class="badge">${icon('check')}</span><div><b>Nothing due in the next 30 days</b><div class="hint">${items.length ? `Next: ${esc(items[0].title)} (${esc(petById(items[0].petIds[0])?.name || '')}), ${C.fmtDate(items[0].due)}.` : 'Log a vaccine or deworming with a next due date and it will show up here.'}</div></div></div>`;
  } else if (b.later.length) {
    h += `<p class="hint small" style="margin:12px 4px 0">${C.plural(b.later.length, 'more item')} due later. Open a pet to see everything.</p>`;
  }
  const meds = data.records.filter(r => r.type === 'med' && petById(r.petId) && r.date <= t && (!r.endDate || r.endDate >= t) && (!ui.petFilter || r.petId === ui.petFilter));
  if (meds.length) h += `<div class="section-h"><h2>On medication</h2><span>${meds.length}</span></div><ul class="card rows" style="padding:0 12px">${meds.map(r => `<li><button type="button" class="row" data-rec="${esc(r.id)}">${avatar(petById(r.petId), 'sm')}<span class="row-main"><span class="nm">${esc(r.name || 'Medication')}</span><span class="meta">${esc([petById(r.petId).name, r.dose, r.schedule].filter(Boolean).join(' · '))}</span></span><span class="row-right hint">${r.endDate ? 'until ' + C.fmtDate(r.endDate) : 'ongoing'}</span></button></li>`).join('')}</ul>`;
  el.innerHTML = h;
}

function petSubtitle(p, t) {
  return [C.SPECIES[p.species], p.breed, C.ageLabel(p.birth, t)].filter(Boolean).join(' · ');
}
function renderPets() {
  const t = today();
  const el = $('#pets-body');
  if (!data.pets.length) {
    el.innerHTML = `<div class="card empty"><div class="art">${icon('paw')}</div><h2>No pets yet</h2><p>Add each pet with a photo, birth date, microchip and vet contact.</p><div class="btn-row"><button type="button" class="btn primary" data-action="add-pet">${icon('plus')}Add a pet</button></div></div>`;
    return;
  }
  el.innerHTML = `<div class="pets">${sortedPets().map(p => {
    const items = C.dueItems(data, t, p.id).filter(i => !i.info);
    const next = items[0];
    const cls = !next ? '' : next.due < t ? 'overdue' : next.due <= C.weekEnd(t) ? 'week' : next.due <= C.addDays(t, 30) ? 'soon' : 'later';
    const w = latestWeight(p.id);
    return `<button type="button" class="card pet-card" data-pet="${esc(p.id)}">${avatar(p)}<span class="t"><b>${esc(p.name)}</b><span>${esc(petSubtitle(p, t) || C.SPECIES[p.species])}</span>
      ${w ? `<span>${esc(C.fmtKg(w.kg))}</span>` : ''}
      ${next ? `<span class="pill ${cls}">${esc(next.title)}: ${esc(C.dueLabel(next.due, t).replace(/^Due /, ''))}</span>` : '<span class="pill muted">Nothing scheduled</span>'}</span></button>`;
  }).join('')}</div>`;
}
const latestWeight = petId => data.weights.filter(w => w.petId === petId).sort((a, b) => b.date.localeCompare(a.date))[0];

function renderFood() {
  const t = today();
  const el = $('#food-body');
  if (!data.food.length) {
    el.innerHTML = `<div class="card empty"><div class="art">${icon('bowl')}</div><h2>Food stock</h2><p>Add a bag with its size and how much each pet eats a day. You'll see how many days are left and when to buy the next one.</p>
      <div class="btn-row"><button type="button" class="btn primary" data-action="add-food"${data.pets.length ? '' : ' disabled'}>${icon('plus')}Add food</button></div>${data.pets.length ? '' : '<p class="hint small" style="margin:12px 0 0">Add a pet first.</p>'}</div>`;
    return;
  }
  el.innerHTML = `<div class="stack">${data.food.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt')).map(f => {
    const st = C.foodStatus(f, t);
    const who = f.feeds.map(x => petById(x.petId)?.name).filter(Boolean).join(', ') || 'No pet';
    if (!st.ok) return `<div class="card food-card"><div class="food-top"><div class="t"><b>${esc(f.name)}</b><span>${esc(who)}</span></div><button type="button" class="btn small" data-food-edit="${esc(f.id)}">${icon('edit')}Edit</button></div><p class="hint" style="margin:10px 0 0">Add the bag size and daily amounts to see days left.</p></div>`;
    const cls = st.daysLeft === 0 ? 'out' : st.buyBy <= t ? 'low' : '';
    return `<div class="card food-card"><div class="food-top"><div class="t"><b>${esc(f.name)}</b><span>${esc(who)} · ${esc(C.fmtNum(f.bagKg))} kg bag · ${esc(C.fmtNum(st.dailyG, 0))} g/day</span></div>
      <button type="button" class="icon-btn plain" data-food-edit="${esc(f.id)}" aria-label="Edit ${esc(f.name)}">${icon('edit')}</button></div>
      <div class="bar ${cls}" role="progressbar" aria-label="Food left" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(st.pct * 100)}"><span style="width:${Math.round(st.pct * 100)}%"></span></div>
      <div class="food-meta"><span><b>${st.daysLeft === 0 ? 'Ran out' : C.plural(st.daysLeft, 'day') + ' left'}</b> · runs out ${C.fmtDate(st.runOut)}</span><span>Buy by <b>${C.fmtDate(st.buyBy)}</b></span></div>
      <div class="btn-row" style="margin-top:12px"><button type="button" class="btn small primary" data-newbag="${esc(f.id)}">${icon('bag')}Opened a new bag</button></div></div>`;
  }).join('')}</div>`;
}

function renderMore() {
  const sel = $('#ics-pet'); const cur = sel.value;
  sel.innerHTML = '<option value="">All pets</option>' + sortedPets().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  sel.value = petById(cur) ? cur : '';
  $('#backup-hint').textContent = 'A JSON file with every pet, record, weight, food and photo.' + (ui.lastBackup ? ` Last export: ${C.fmtDate(C.todayISO(new Date(ui.lastBackup)))}.` : '');
  paintNotify();
}

/* ---------- Tabs ---------- */
function setTab(t, fromHash) {
  tab = TABS.includes(t) ? t : 'due';
  for (const k of TABS) $('#view-' + k).hidden = k !== tab;
  $$('[data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  const fab = $('#fab');
  fab.hidden = tab === 'more' || (tab !== 'due' && tab !== 'pets' && !data.pets.length);
  $('#fab-lbl').textContent = tab === 'food' ? 'Add food' : tab === 'pets' || !data.pets.length ? 'Add pet' : 'Log';
  fab.setAttribute('aria-label', tab === 'food' ? 'Add food' : tab === 'pets' || !data.pets.length ? 'Add a pet' : 'Log a record');
  if (!fromHash && location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
}
$$('[data-tab]').forEach(b => b.addEventListener('click', () => { setTab(b.dataset.tab); window.scrollTo(0, 0); }));
window.addEventListener('hashchange', routeHash);
function routeHash() { setTab(location.hash.slice(1), true); }
$('#fab').addEventListener('click', () => {
  if (tab === 'food') return openFood();
  if (tab === 'pets' || !data.pets.length) return openPetForm();
  openRecord({ petId: ui.petFilter || (data.pets.length === 1 ? data.pets[0].id : sortedPets()[0].id) });
});

/* Delegated clicks in the views */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-action]');
  if (a) { if (a.dataset.action === 'add-pet') openPetForm(); if (a.dataset.action === 'add-food') openFood(); return; }
  const f = e.target.closest('[data-filter]'); if (f) { ui.petFilter = f.dataset.filter; saveUI(); renderDue(); hydrate($('#due-body')); return; }
  const p = e.target.closest('[data-pet]'); if (p) return openPetView(p.dataset.pet);
  const d = e.target.closest('[data-done]'); if (d) { const [k, id] = d.dataset.done.split(':'); return quickDone(k, id); }
  const it = e.target.closest('[data-item]'); if (it) { const [k, id] = it.dataset.item.split(':'); return openItem(k, id); }
  const r = e.target.closest('[data-rec]'); if (r) return openRecord({ id: r.dataset.rec });
  const w = e.target.closest('[data-wt]'); if (w) return openWeight({ id: w.dataset.wt });
  const fe = e.target.closest('[data-food-edit]'); if (fe) return openFood(fe.dataset.foodEdit);
  const nb = e.target.closest('[data-newbag]'); if (nb) return logNewBag(nb.dataset.newbag);
  const ph = e.target.closest('[data-view-photo]'); if (ph) return viewPhoto(ph.dataset.viewPhoto);
});

/* ---------- Due item actions ---------- */
function findItem(kind, id) { return C.dueItems(data, today()).find(i => i.kind === kind && i.id === id); }
function quickDone(kind, id) {
  if (kind === 'food') return logNewBag(id);
  const it = findItem(kind, id);
  if (!it) return;
  if (it.info) return openRecord({ id });
  openDone(id);
}
function openItem(kind, id) {
  const it = findItem(kind, id); if (!it) return;
  const t = today();
  $('#it-h').firstChild.textContent = it.title;
  $('#it-sub').textContent = `${it.petIds.map(x => petById(x)?.name).join(', ')} · ${it.info ? 'ends' : 'due'} ${C.fmtDate(it.due)}`;
  const snoozeBtns = it.info ? '' : `<div class="sub-h" style="margin-top:16px">Snooze</div><div class="btn-row grow">${[3, 7, 14].map(n => `<button type="button" class="btn small" data-snooze="${n}">${n === 3 ? '3 days' : n === 7 ? '1 week' : '2 weeks'}</button>`).join('')}</div>`;
  const body = $('#it-body');
  body.innerHTML = `<p class="hint" style="margin:0">${esc(it.info ? 'Medication course' : C.dueLabel(it.due, t))}${it.rec?.every ? ' · ' + esc(C.everyLabel(it.rec.every)) : ''}</p>
    <div class="act-grid">
      ${it.info ? '' : `<button type="button" class="btn primary" id="it-done">${icon(kind === 'food' ? 'bag' : 'check')}${kind === 'food' ? 'New bag' : 'Mark done'}</button>`}
      <button type="button" class="btn" id="it-open">${icon('edit')}${kind === 'food' ? 'Edit food' : 'Open record'}</button>
      ${it.petIds.length === 1 ? `<button type="button" class="btn" id="it-pet">${icon('paw')}${esc(petById(it.petIds[0])?.name || 'Pet')}</button>` : ''}
    </div>${snoozeBtns}`;
  const d = openDlg('item-dlg');
  $('#it-done')?.addEventListener('click', () => { d.close(); quickDone(kind, id); });
  $('#it-open').addEventListener('click', () => { d.close(); kind === 'food' ? openFood(id) : openRecord({ id }); });
  $('#it-pet')?.addEventListener('click', () => { d.close(); openPetView(it.petIds[0]); });
  body.querySelectorAll('[data-snooze]').forEach(b => b.addEventListener('click', () => {
    const n = +b.dataset.snooze;
    const target = kind === 'food' ? data.food.find(f => f.id === id) : data.records.find(r => r.id === id);
    const prev = target.snooze;
    target.snooze = C.snoozeDate(it.due, n, t); target.updatedAt = Date.now();
    save(); d.close();
    toast(`Snoozed to ${C.fmtDate(target.snooze)}.`, () => { target.snooze = prev; target.updatedAt = Date.now(); save(); });
  }));
}

let doneId = null;
function openDone(recId) {
  const r = data.records.find(x => x.id === recId); if (!r) return;
  doneId = recId;
  const t = today();
  const every = r.every || C.guessEvery(r);
  $('#done-h').firstChild.textContent = r.type === 'vaccine' ? 'Log vaccination' : 'Log deworming';
  $('#done-sub').textContent = `${petById(r.petId)?.name} · ${r.name}`;
  setVal('dn-date', t); setVal('dn-next', C.addEvery(t, every)); setVal('dn-product', r.name); setVal('dn-batch', ''); setVal('dn-vet', r.vet);
  $('#dn-vacc').hidden = r.type !== 'vaccine';
  $('#dn-hint').textContent = every ? `${C.everyLabel(every)}. Change the next date if your vet gave another.` : 'Set the next due date, or leave it empty for none.';
  $('#dn-date').oninput = () => { if (C.isValidISO(val('dn-date')) && every) setVal('dn-next', C.addEvery(val('dn-date'), every)); };
  openDlg('done-dlg');
}
$('#done-form').addEventListener('submit', e => {
  e.preventDefault();
  const date = val('dn-date');
  if (!C.isValidISO(date)) { $('#dn-date').setAttribute('aria-invalid', 'true'); return; }
  $('#dn-date').removeAttribute('aria-invalid');
  const old = data.records.find(x => x.id === doneId);
  const rec = C.markDone(data, doneId, { date, nextDue: C.isValidISO(val('dn-next')) ? val('dn-next') : '', product: val('dn-product').trim(), batch: val('dn-batch').trim(), vet: val('dn-vet').trim() });
  if (!rec) return;
  if (!val('dn-next')) rec.nextDue = '';
  $('#done-dlg').close();
  save();
  toast(rec.nextDue ? `Logged. Next due ${C.fmtDate(rec.nextDue)}.` : 'Logged.', () => { data.records = data.records.filter(x => x.id !== rec.id); if (old) old.updatedAt = Date.now(); save(); });
});

/* ---------- Pet editor ---------- */
let petEdit = null; // { id|null, photo: { id, blob }|null, removePhoto: bool }
function openPetForm(id) {
  const p = id ? petById(id) : null;
  petEdit = { id: p ? p.id : null, newPhoto: null, photo: p ? p.photo : '' };
  $('#pet-dlg-h').textContent = p ? `Edit ${p.name}` : 'Add a pet';
  setVal('pe-name', p?.name); setVal('pe-species', p?.species || 'dog'); setVal('pe-breed', p?.breed); setVal('pe-sex', p?.sex);
  setVal('pe-birth', p?.birth); $('#pe-neutered').checked = !!p?.neutered; setVal('pe-chip', p?.chip); setVal('pe-insurer', p?.insurer);
  setVal('pe-policy', p?.policy); setVal('pe-vet', p?.vetName); setVal('pe-vetphone', p?.vetPhone); setVal('pe-vetaddr', p?.vetAddress); setVal('pe-notes', p?.notes);
  $('#pe-del').hidden = !p; err('pe-name-err', false); $('#pe-name').removeAttribute('aria-invalid'); $('#pe-birth').max = today();
  paintPetPhoto();
  openDlg('pet-dlg');
  if (!p) setTimeout(() => $('#pe-name').focus(), 50);
}
async function paintPetPhoto() {
  const av = $('#pe-av');
  let u = '';
  if (petEdit.newPhoto) u = petEdit.newPhoto.url; else if (petEdit.photo) u = await photoURL(petEdit.photo);
  av.innerHTML = u ? `<img src="${esc(u)}" alt="Photo of the pet">` : icon('paw');
  $('#pe-photo-rm').hidden = !u;
}
$('#pe-photo').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const { blob } = await compress(f, 900, 0.82);
    if (petEdit.newPhoto) URL.revokeObjectURL(petEdit.newPhoto.url);
    petEdit.newPhoto = { id: C.newId(), blob, url: URL.createObjectURL(blob) };
    paintPetPhoto();
  } catch (x) { toast(x.message || "Couldn't read that photo."); }
});
$('#pe-photo-rm').addEventListener('click', () => { if (petEdit.newPhoto) URL.revokeObjectURL(petEdit.newPhoto.url); petEdit.newPhoto = null; petEdit.photo = ''; paintPetPhoto(); });
$('#pet-form').addEventListener('submit', async e => {
  e.preventDefault();
  const name = val('pe-name').trim();
  if (err('pe-name-err', !name)) { $('#pe-name').setAttribute('aria-invalid', 'true'); $('#pe-name').focus(); return; }
  const now = Date.now();
  const old = petEdit.id ? petById(petEdit.id) : null;
  const oldPhoto = old?.photo || '';
  let photo = petEdit.photo;
  if (petEdit.newPhoto) { await DB.write({ put: [{ id: petEdit.newPhoto.id, blob: petEdit.newPhoto.blob }] }); photo = petEdit.newPhoto.id; }
  const p = C.normPet({ ...(old || { id: C.newId(), createdAt: now }), name, species: val('pe-species'), breed: val('pe-breed').trim(), sex: val('pe-sex'),
    birth: val('pe-birth'), neutered: $('#pe-neutered').checked, chip: val('pe-chip').trim(), insurer: val('pe-insurer').trim(), policy: val('pe-policy').trim(),
    vetName: val('pe-vet').trim(), vetPhone: val('pe-vetphone').trim(), vetAddress: val('pe-vetaddr').trim(), notes: val('pe-notes'), photo, updatedAt: now });
  if (old) Object.assign(old, p); else data.pets.push(p);
  if (oldPhoto && oldPhoto !== photo) await DB.write({ del: [oldPhoto] }).catch(() => {});
  $('#pet-dlg').close();
  save();
  if (!old) { toast(`${p.name} added.`); openPetView(p.id); }
});
$('#pe-del').addEventListener('click', async () => {
  const p = petById(petEdit.id); if (!p) return;
  if (!await confirmBox(`Delete ${p.name} with all their records, weights and photos?`, { title: `Delete ${p.name}?`, ok: 'Delete', danger: true })) return;
  $('#pet-dlg').close(); $('#petview-dlg').close();
  await removeWithUndo(`${p.name} deleted.`, () => {
    data.pets = data.pets.filter(x => x.id !== p.id);
    data.records = data.records.filter(r => r.petId !== p.id);
    data.weights = data.weights.filter(w => w.petId !== p.id);
    for (const f of data.food) { const n = f.feeds.length; f.feeds = f.feeds.filter(x => x.petId !== p.id); if (f.feeds.length !== n) f.updatedAt = Date.now(); }
  });
});

/* ---------- Pet detail ---------- */
let viewPetId = null, recFilter = 'all';
function openPetView(id) { viewPetId = id; recFilter = 'all'; renderPetView(); openDlg('petview-dlg'); hydrate($('#pv-body')); }
$('#pv-edit').addEventListener('click', () => openPetForm(viewPetId));
function recLine(r) {
  const t = today();
  const bits = [];
  if (r.type === 'vaccine') bits.push(r.batch && `Batch ${r.batch}`, r.vet);
  if (r.type === 'deworm') bits.push({ internal: 'Internal', external: 'External', both: 'Internal + external' }[r.kind]);
  if (r.type === 'visit') bits.push(r.diagnosis, r.cost != null && C.money(r.cost));
  if (r.type === 'med') bits.push(r.dose, r.schedule, r.endDate && `until ${C.fmtDate(r.endDate)}`);
  if (r.photos.length) bits.push(C.plural(r.photos.length, 'photo'));
  const open = C.isOpen(r, data.records);
  const due = open ? C.effectiveDue(r) : '';
  const cls = due ? (due < t ? 'overdue' : due <= C.weekEnd(t) ? 'week' : due <= C.addDays(t, 30) ? 'soon' : 'later') : '';
  const { d, m, y } = C.parseISO(r.date || t);
  return `<li><button type="button" class="row" data-rec="${esc(r.id)}"><span class="dt"><b>${C.pad(d)}/${C.pad(m)}</b><span>${y}</span></span>
    <span class="row-main"><span class="tag">${esc(C.TYPES[r.type])}</span><span class="nm">${esc(r.name || C.TYPES[r.type])}</span><span class="meta">${esc(bits.filter(Boolean).join(' · ') || ' ')}</span></span>
    ${due ? `<span class="pill ${cls}">${esc(C.fmtDate(due))}</span>` : ''}</button></li>`;
}
function renderPetView() {
  const p = petById(viewPetId);
  if (!p) { $('#petview-dlg').close(); return; }
  const t = today();
  $('#pv-name').textContent = p.name;
  $('#pv-edit').setAttribute('aria-label', `Edit ${p.name}`);
  const facts = [
    ['Sex', [p.sex === 'f' ? 'Female' : p.sex === 'm' ? 'Male' : '', p.neutered ? (p.sex === 'f' ? 'spayed' : 'neutered') : ''].filter(Boolean).join(', ')],
    ['Born', p.birth ? C.fmtDate(p.birth) : ''],
    ['Microchip', p.chip, true],
    ['Insurance', [p.insurer, p.policy].filter(Boolean).join(' · ')],
  ].filter(f => f[1]);
  const w = data.weights.filter(x => x.petId === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const recs = data.records.filter(r => r.petId === p.id && (recFilter === 'all' || r.type === recFilter)).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt - a.createdAt));
  const vet = p.vetName || p.vetPhone || p.vetAddress;
  const chart = C.weightChart(w);
  const upcoming = C.dueItems(data, t, p.id).filter(i => !i.info && i.kind !== 'food');
  $('#pv-body').innerHTML = `
    <div class="pet-head">${avatar(p, 'lg')}<div class="t"><h3>${esc(p.name)}</h3><p>${esc(petSubtitle(p, t))}</p>${w[0] ? `<p>${esc(C.fmtKg(w[0].kg))} on ${C.fmtDate(w[0].date)}</p>` : ''}</div></div>
    ${facts.length ? `<dl class="facts">${facts.map(([k, v, wide]) => `<div${wide ? ' class="wide"' : ''}><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${vet ? `<div class="card card-pad" style="margin-bottom:14px;padding:12px 14px"><b>${esc(p.vetName || 'Vet clinic')}</b>${p.vetAddress ? `<div class="hint">${esc(p.vetAddress)}</div>` : ''}
      <div class="btn-row" style="margin-top:8px">${p.vetPhone ? `<a class="btn small" href="tel:${esc(p.vetPhone.replace(/[^\d+]/g, ''))}">${icon('phone')}Call ${esc(p.vetPhone)}</a>` : ''}
      ${p.vetAddress || p.vetName ? `<a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&amp;query=${esc(encodeURIComponent([p.vetName, p.vetAddress].filter(Boolean).join(', ')))}">${icon('pin')}Map</a>` : ''}</div></div>` : ''}
    ${p.notes ? `<p class="notes">${esc(p.notes)}</p>` : ''}
    <div class="btn-row grow"><button type="button" class="btn primary" id="pv-add-rec">${icon('plus')}Add record</button><button type="button" class="btn" id="pv-add-wt">${icon('scale')}Log weight</button></div>
    ${upcoming.length ? `<div class="sub-h">Upcoming</div><ul class="card tasks">${upcoming.map(i => taskLI(i, i.due < t ? 'overdue' : i.due <= C.weekEnd(t) ? 'week' : i.due <= C.addDays(t, 30) ? 'soon' : 'later', t)).join('')}</ul>` : ''}
    <div class="sub-h">Health records</div>
    <div class="seg" role="group" aria-label="Filter records" id="pv-filter">${[['all', 'All'], ['vaccine', 'Vaccines'], ['deworm', 'Deworming'], ['visit', 'Visits'], ['med', 'Meds']].map(([k, l]) => `<button type="button" data-rf="${k}" aria-pressed="${recFilter === k}">${l}</button>`).join('')}</div>
    ${recs.length ? `<ul class="rows">${recs.map(recLine).join('')}</ul>` : `<p class="hint" style="margin:12px 2px">No ${recFilter === 'all' ? 'records' : C.TYPES[recFilter].toLowerCase() + ' records'} yet.</p>`}
    <div class="sub-h">Weight</div>
    ${w.length ? `<div class="card card-pad" style="padding:10px 8px 4px">${chart.svg}</div>
      <ul class="rows" style="margin-top:6px">${w.slice(0, 12).map((x, i) => { const prev = w[i + 1]; const diff = prev ? x.kg - prev.kg : null;
        return `<li><button type="button" class="row" data-wt="${esc(x.id)}" style="min-height:48px"><span class="row-main"><span class="nm">${esc(C.fmtKg(x.kg))}</span><span class="meta">${C.fmtDate(x.date)}</span></span>${diff != null && Math.abs(diff) >= 0.005 ? `<span class="row-right hint">${diff > 0 ? '+' : '−'}${esc(C.fmtNum(Math.abs(diff)))} kg</span>` : ''}</button></li>`; }).join('')}</ul>
      ${w.length > 12 ? `<p class="hint small">${w.length - 12} older entries are in the chart.</p>` : ''}` : '<p class="hint" style="margin:0 2px">No weight logged yet. Weigh regularly to spot changes early.</p>'}`;
  $('#pv-add-rec').onclick = () => openRecord({ petId: p.id, type: recFilter !== 'all' ? recFilter : undefined });
  $('#pv-add-wt').onclick = () => openWeight({ petId: p.id });
  $('#pv-filter').onclick = e => { const b = e.target.closest('[data-rf]'); if (b) { recFilter = b.dataset.rf; renderPetView(); hydrate($('#pv-body')); } };
}

/* ---------- Record editor ---------- */
let recEdit = null; // { id, type, photos: [{ id, blob?, url? }], removed: [] }
function openRecord({ id, petId, type } = {}) {
  if (!data.pets.length) return openPetForm();
  const r = id ? data.records.find(x => x.id === id) : null;
  recEdit = { id: r?.id || null, type: r?.type || type || 'vaccine', photos: (r?.photos || []).map(pid => ({ id: pid })), removed: [], everyTouched: false, nextTouched: !!r };
  $('#rec-dlg-h').textContent = r ? 'Edit record' : 'Add a record';
  const sel = $('#re-pet');
  sel.innerHTML = sortedPets().map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  sel.value = r?.petId || petId || sortedPets()[0].id;
  setVal('re-name', r?.name); setVal('re-date', r?.date || today()); setVal('re-next', r?.nextDue); setVal('re-end', r?.endDate);
  setVal('re-every-n', r?.every?.n || ''); setVal('re-every-u', r?.every?.unit || ''); setVal('re-kind', r?.kind || 'internal');
  setVal('re-batch', r?.batch); setVal('re-vet', r?.vet || petById(sel.value)?.vetName || ''); setVal('re-diag', r?.diagnosis);
  setVal('re-dose', r?.dose); setVal('re-sched', r?.schedule); setVal('re-cost', C.numField(r?.cost)); setVal('re-notes', r?.notes);
  $('#re-del').hidden = !r;
  for (const x of ['re-name-err', 're-cost-err']) err(x, false);
  paintRecType(); paintRecPhotos();
  openDlg('rec-dlg');
}
const NAME_LABEL = { vaccine: 'Vaccine', deworm: 'Product', visit: 'Reason for the visit', med: 'Medication' };
function paintRecType() {
  const t = recEdit.type;
  $$('#re-type [data-type]').forEach(b => b.setAttribute('aria-pressed', b.dataset.type === t));
  $$('#rec-form [data-for]').forEach(el => { el.hidden = !el.dataset.for.split(' ').includes(t); });
  $('#re-name-l').textContent = NAME_LABEL[t];
  $('#re-date-l').textContent = t === 'med' ? 'Start date' : 'Date';
  const pet = petById(val('re-pet'));
  const list = (t === 'vaccine' || t === 'deworm') ? (C.PRESETS[pet?.species || 'other'][t] || []) : [];
  $('#re-preset-g').hidden = !list.length || !!recEdit.id;
  $('#re-preset').innerHTML = '<option value="">Choose to pre-fill…</option>' + list.map((x, i) => `<option value="${i}">${esc(x.name)} · ${esc(C.everyLabel(x.every).toLowerCase())}</option>`).join('');
}
$('#re-type').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (!b) return; recEdit.type = b.dataset.type; paintRecType(); });
$('#re-pet').addEventListener('change', () => { if (!recEdit.id) paintRecType(); });
$('#re-preset').addEventListener('change', () => {
  const pet = petById(val('re-pet'));
  const x = (C.PRESETS[pet?.species || 'other'][recEdit.type] || [])[+val('re-preset')];
  if (!x) { $('#re-preset-note').textContent = 'Typical intervals, as general information only. Confirm with your vet: they depend on the product, age and risk.'; return; }
  setVal('re-name', x.name); setVal('re-every-n', x.every.n); setVal('re-every-u', x.every.unit); if (x.kind) setVal('re-kind', x.kind);
  recEdit.nextTouched = false; autoNext();
  $('#re-preset-note').textContent = (x.note ? x.note + ' ' : '') + 'General information: confirm the interval with your vet.';
});
function readEvery() { const n = parseInt(val('re-every-n'), 10); return C.normEvery({ n, unit: val('re-every-u') }); }
function autoNext() { const e = readEvery(); if (!recEdit.nextTouched && e && C.isValidISO(val('re-date'))) setVal('re-next', C.addEvery(val('re-date'), e)); }
for (const id of ['re-date', 're-every-n', 're-every-u']) $('#' + id).addEventListener('input', autoNext);
$('#re-every-u').addEventListener('change', () => { if (val('re-every-u') && !val('re-every-n')) setVal('re-every-n', 1); autoNext(); });
$('#re-next').addEventListener('input', () => { recEdit.nextTouched = true; });

async function paintRecPhotos() {
  const box = $('#re-photos');
  const parts = [];
  for (const [i, p] of recEdit.photos.entries()) {
    const u = p.url || await photoURL(p.id);
    parts.push(`<span class="thumb"><button type="button" class="thumb" style="border:0" data-view-photo="${esc(p.id)}" aria-label="View photo ${i + 1}"><img src="${esc(u)}" alt=""></button><button type="button" class="rm" data-rm="${i}" aria-label="Remove photo ${i + 1}">${icon('x')}</button></span>`);
  }
  parts.push(`<label class="add-photo" title="Add photos">${icon('camera')}<span class="sr-only">Add photos</span><input type="file" id="re-photo-in" accept="image/*" multiple></label>`);
  box.innerHTML = parts.join('');
}
$('#re-photos').addEventListener('click', e => {
  const rm = e.target.closest('[data-rm]');
  if (rm) { const [p] = recEdit.photos.splice(+rm.dataset.rm, 1); if (p.url) URL.revokeObjectURL(p.url); else recEdit.removed.push(p.id); paintRecPhotos(); e.preventDefault(); }
});
$('#re-photos').addEventListener('change', async e => {
  if (e.target.id !== 're-photo-in') return;
  const files = [...e.target.files];
  for (const f of files) {
    try { const { blob } = await compress(f, 1600, 0.82); recEdit.photos.push({ id: C.newId(), blob, url: URL.createObjectURL(blob) }); }
    catch (x) { toast(x.message || "Couldn't read that photo."); }
  }
  paintRecPhotos();
});
$('#rec-form').addEventListener('submit', async e => {
  e.preventDefault();
  const t = recEdit.type;
  const name = val('re-name').trim();
  const needName = t !== 'visit';
  const cost = C.parseNum(val('re-cost'));
  let bad = false;
  if (err('re-name-err', needName && !name)) bad = true;
  if (err('re-cost-err', Number.isNaN(cost) || cost < 0)) bad = true;
  if (!C.isValidISO(val('re-date'))) { $('#re-date').setAttribute('aria-invalid', 'true'); bad = true; } else $('#re-date').removeAttribute('aria-invalid');
  if (bad) return;
  const now = Date.now();
  const old = recEdit.id ? data.records.find(x => x.id === recEdit.id) : null;
  const add = recEdit.photos.filter(p => p.blob);
  await DB.write({ put: add.map(p => ({ id: p.id, blob: p.blob })), del: recEdit.removed });
  const sched = t === 'vaccine' || t === 'deworm';
  const r = C.normRecord({
    ...(old || { id: C.newId(), createdAt: now }), petId: val('re-pet'), type: t, name: name || (t === 'visit' ? 'Check-up' : ''), date: val('re-date'),
    nextDue: sched ? val('re-next') : '', every: sched ? readEvery() : null, snooze: old && old.nextDue === val('re-next') ? old.snooze : '',
    kind: t === 'deworm' ? val('re-kind') : '', batch: t === 'vaccine' ? val('re-batch').trim() : '', vet: t === 'vaccine' ? val('re-vet').trim() : (old?.vet || ''),
    diagnosis: t === 'visit' ? val('re-diag').trim() : '', cost: cost == null ? null : cost, photos: recEdit.photos.map(p => p.id),
    dose: t === 'med' ? val('re-dose').trim() : '', schedule: t === 'med' ? val('re-sched').trim() : '', endDate: t === 'med' ? val('re-end') : '',
    notes: val('re-notes'), updatedAt: now,
  });
  if (old) Object.assign(old, r); else data.records.push(r);
  for (const p of add) URL.revokeObjectURL(p.url);
  $('#rec-dlg').close();
  save();
  toast(old ? 'Saved.' : r.nextDue ? `Saved. Next due ${C.fmtDate(r.nextDue)}.` : 'Saved.');
});
$('#re-del').addEventListener('click', async () => {
  const r = data.records.find(x => x.id === recEdit.id); if (!r) return;
  $('#rec-dlg').close();
  await removeWithUndo('Record deleted.', () => { data.records = data.records.filter(x => x.id !== r.id); });
});

/* ---------- Weight ---------- */
let wtEdit = null;
function openWeight({ id, petId } = {}) {
  const w = id ? data.weights.find(x => x.id === id) : null;
  wtEdit = { id: w?.id || null, petId: w?.petId || petId };
  $('#wt-h').textContent = `${w ? 'Edit' : 'Log'} weight · ${petById(wtEdit.petId)?.name || ''}`;
  setVal('wt-date', w?.date || today()); setVal('wt-kg', C.numField(w?.kg)); $('#wt-date').max = today();
  $('#wt-del').hidden = !w; err('wt-err', false);
  openDlg('wt-dlg'); setTimeout(() => $('#wt-kg').focus(), 50);
}
$('#wt-form').addEventListener('submit', e => {
  e.preventDefault();
  const kg = C.parseNum(val('wt-kg'));
  if (err('wt-err', !(kg > 0 && kg < 1000) || !C.isValidISO(val('wt-date')))) return;
  const now = Date.now();
  const old = wtEdit.id ? data.weights.find(x => x.id === wtEdit.id) : null;
  const w = C.normWeight({ ...(old || { id: C.newId() }), petId: wtEdit.petId, date: val('wt-date'), kg: Math.round(kg * 1000) / 1000, updatedAt: now });
  if (old) Object.assign(old, w); else data.weights.push(w);
  $('#wt-dlg').close();
  save();
  toast(`${C.fmtKg(w.kg)} saved.`);
});
$('#wt-del').addEventListener('click', async () => {
  const id = wtEdit.id; $('#wt-dlg').close();
  await removeWithUndo('Weight deleted.', () => { data.weights = data.weights.filter(x => x.id !== id); });
});

/* ---------- Food ---------- */
let foodEditId = null;
function openFood(id) {
  if (!data.pets.length) return openPetForm();
  const f = id ? data.food.find(x => x.id === id) : null;
  foodEditId = f?.id || null;
  $('#fd-h').textContent = f ? 'Edit food' : 'Add food';
  setVal('fd-name', f?.name); setVal('fd-bag', C.numField(f?.bagKg)); setVal('fd-opened', f?.opened || today()); setVal('fd-lead', String(f?.leadDays ?? 5)); setVal('fd-notes', f?.notes);
  if (![...$('#fd-lead').options].some(o => o.value === String(f?.leadDays ?? 5))) setVal('fd-lead', '5');
  $('#fd-feeds').innerHTML = sortedPets().map(p => {
    const g = f ? f.feeds.find(x => x.petId === p.id)?.g : (data.pets.length === 1 ? '' : '');
    return `<div class="feed-row"><label for="fd-g-${esc(p.id)}">${avatar(p, 'sm')}<span>${esc(p.name)}</span></label><div class="unit-wrap"><input id="fd-g-${esc(p.id)}" data-feed="${esc(p.id)}" class="field" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(C.numField(g))}" placeholder="0"><span class="u">g</span></div></div>`;
  }).join('');
  $('#fd-del').hidden = !f;
  for (const x of ['fd-name-err', 'fd-bag-err', 'fd-feed-err']) err(x, false);
  openDlg('food-dlg'); hydrate($('#fd-feeds'));
}
$('#food-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = val('fd-name').trim(), bag = C.parseNum(val('fd-bag'));
  const feeds = $$('#fd-feeds [data-feed]').map(i => ({ petId: i.dataset.feed, g: C.parseNum(i.value) })).filter(x => x.g > 0);
  const badFeed = $$('#fd-feeds [data-feed]').some(i => Number.isNaN(C.parseNum(i.value)));
  let bad = err('fd-name-err', !name);
  if (err('fd-bag-err', !(bag > 0 && bag < 1000))) bad = true;
  if (err('fd-feed-err', !feeds.length || badFeed)) bad = true;
  if (bad) return;
  const old = foodEditId ? data.food.find(x => x.id === foodEditId) : null;
  const f = C.normFood({ ...(old || { id: C.newId(), bags: 1 }), name, bagKg: bag, opened: C.isValidISO(val('fd-opened')) ? val('fd-opened') : today(), feeds, leadDays: +val('fd-lead'), notes: val('fd-notes'), snooze: old?.opened === val('fd-opened') ? old.snooze : '', updatedAt: Date.now() });
  if (old) Object.assign(old, f); else data.food.push(f);
  $('#food-dlg').close();
  save();
  const st = C.foodStatus(f, today());
  toast(st.ok ? `About ${C.plural(st.daysLeft, 'day')} of food.` : 'Saved.');
});
$('#fd-del').addEventListener('click', async () => {
  const id = foodEditId; $('#food-dlg').close();
  await removeWithUndo('Food deleted.', () => { data.food = data.food.filter(x => x.id !== id); });
});
function logNewBag(id) {
  const f = data.food.find(x => x.id === id); if (!f) return;
  const prev = { opened: f.opened, snooze: f.snooze, bags: f.bags, updatedAt: f.updatedAt };
  C.newBag(f, today());
  save();
  const st = C.foodStatus(f, today());
  toast(`New bag logged: buy the next by ${C.fmtDate(st.buyBy)}.`, () => { Object.assign(f, prev, { updatedAt: Date.now() }); save(); });
}

/* ---------- Photo viewer ---------- */
async function viewPhoto(id) {
  const p = recEdit?.photos.find(x => x.id === id);
  const u = p?.url || await photoURL(id);
  if (!u) return;
  $('#ph-img').src = u;
  openDlg('photo-dlg');
}

/* ---------- Theme ---------- */
function isDark() { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
function paintThemeBtn() {
  const d = isDark(); const b = $('#theme-btn');
  b.setAttribute('aria-label', d ? 'Switch to light mode' : 'Switch to dark mode');
  b.querySelector('use').setAttribute('href', d ? '#i-sun' : '#i-moon');
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', d ? '#151016' : '#f7f3f7'));
}
$('#theme-btn').addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  paintThemeBtn();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', paintThemeBtn);

/* ---------- Downloads ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#ics-btn').addEventListener('click', () => {
  const petId = val('ics-pet');
  const n = C.dueItems(data, today(), petId || undefined).length;
  if (!n) return toast('Nothing scheduled yet: add a vaccine, deworming or food first.');
  const pet = petById(petId);
  download(`pet-care${pet ? '-' + pet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : ''}.ics`, C.toICS(data, today(), { petId: petId || undefined }), 'text/calendar;charset=utf-8');
  toast(`Calendar file with ${C.plural(n, 'event')}.`);
});

/* ---------- Backup ---------- */
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
async function dataURLToBlob(u) { return (await fetch(u)).blob(); }
export async function buildBackup() {
  const photos = {};
  const need = new Set(C.photoIdsOf(data));
  for (const p of await DB.all().catch(() => [])) if (need.has(p.id)) photos[p.id] = await blobToDataURL(p.blob);
  return JSON.stringify({ app: APP, version: 1, exportedAt: new Date().toISOString(), ...data, photos });
}
$('#export-btn').addEventListener('click', async () => {
  download(`pet-care-backup-${today()}.json`, await buildBackup(), 'application/json');
  ui.lastBackup = Date.now(); saveUI(); renderMore();
  toast('Backup downloaded.');
});
let pendingImport = null, importMode = 'merge';
$('#import-file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const res = C.parseBackup(await f.text());
  if (!res.ok) return toast(res.error);
  pendingImport = res;
  const pv = C.previewImport(data, res.data);
  const line = (k, one, many) => `<li>${C.plural(pv[k].total, one, many)}${pv[k].total ? ` <span class="hint">(${pv[k].added} new)</span>` : ''}</li>`;
  $('#im-body').innerHTML = `<p style="margin:0 0 6px">This backup has:</p><ul style="margin:0;padding-left:20px">${line('pets', 'pet')}${line('records', 'health record')}${line('weights', 'weight entry', 'weight entries')}${line('food', 'food')}<li>${C.plural(Object.keys(res.photos).length, 'photo')}</li></ul>`;
  importMode = 'merge'; paintImportMode();
  openDlg('import-dlg');
});
function paintImportMode() {
  $$('#im-mode [data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === importMode));
  $('#im-mode-hint').textContent = importMode === 'merge' ? 'Adds what is new. Where both have the same item, the most recently changed one wins.' : 'Deletes everything on this device first and keeps only the backup.';
  $('#im-go').textContent = importMode === 'merge' ? 'Merge' : 'Replace all';
}
$('#im-mode').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) { importMode = b.dataset.mode; paintImportMode(); } });
$('#im-go').addEventListener('click', async () => {
  if (!pendingImport) return;
  if (importMode === 'replace' && data.pets.length && !await confirmBox('Everything on this device will be replaced by the backup.', { title: 'Replace all data?', ok: 'Replace', danger: true })) return;
  const { data: inc, photos } = pendingImport;
  const put = [];
  for (const [id, u] of Object.entries(photos)) put.push({ id, blob: await dataURLToBlob(u) });
  const before = JSON.stringify(data);
  const had = await DB.all().catch(() => []);
  if (importMode === 'replace') { await DB.write({ replace: true, put }); data = C.normData(inc); }
  else { await DB.write({ put }); data = C.normData(C.mergeData(data, inc)); }
  resetPhotoCache();
  pendingImport = null;
  $('#import-dlg').close();
  save();
  toast('Backup imported.', async () => { await DB.write({ replace: true, put: had.map(p => ({ id: p.id, blob: p.blob })) }); resetPhotoCache(); data = C.normData(JSON.parse(before)); save(); });
});

/* ---------- Notifications ---------- */
function paintNotify() {
  const nt = $('#notify-toggle'), hint = $('#notify-hint');
  if (!('Notification' in window)) { nt.checked = false; nt.disabled = true; hint.textContent = "This browser doesn't support notifications. Use the calendar export instead."; }
  else if (Notification.permission === 'denied') { nt.checked = false; hint.textContent = 'Notifications are blocked for this site. Allow them in the browser settings to use this.'; }
  else { nt.checked = ui.notify && Notification.permission === 'granted'; hint.textContent = 'A notification when you open the app and something is overdue, at most once a day.'; }
}
$('#notify-toggle').addEventListener('change', async e => {
  if (!e.target.checked) { ui.notify = false; saveUI(); return paintNotify(); }
  try {
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    ui.notify = p === 'granted'; saveUI();
    toast(p === 'granted' ? "You'll get a notification when something is overdue." : 'Notifications were not allowed.');
  } catch (x) { ui.notify = false; saveUI(); }
  paintNotify();
});
async function maybeNotify() {
  try {
    if (!ui.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
    const t = today();
    if (ui.lastNotify === t) return;
    const over = C.buckets(C.dueItems(data, t), t).overdue;
    if (!over.length) return;
    ui.lastNotify = t; saveUI();
    const title = over.length === 1 ? `Overdue: ${over[0].title}` : `${over.length} pet care items are overdue`;
    const opts = { body: over.slice(0, 4).map(i => `${petById(i.petIds[0])?.name}: ${i.title}`).join('\n'), icon: 'icons/icon-192.png', tag: 'pet-care-overdue' };
    const reg = 'serviceWorker' in navigator ? await Promise.race([navigator.serviceWorker.getRegistration(), new Promise(r => setTimeout(r, 1500))]) : null;
    if (reg && reg.showNotification) await reg.showNotification(title, opts); else new Notification(title, opts);
  } catch (e) { /* notifications are optional */ }
}

$('#info-btn').addEventListener('click', () => openDlg('info-dlg'));

/* ---------- Storage ---------- */
async function storageInfo() {
  try {
    const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (installed && navigator.storage?.persist) await navigator.storage.persist();
    const persisted = await navigator.storage?.persisted?.();
    const n = (await DB.all()).length;
    $('#storage-hint').textContent = `${C.plural(n, 'photo')} stored. ${persisted ? 'Storage is protected from automatic clean-up.' : 'Install the app (Add to Home Screen) so the browser keeps its data safe.'}`;
  } catch (e) { /* not important */ }
}

/* ---------- Drive sync (Tuna Sync) ---------- */
function registerSync() {
  const ts = window.TunaSync;
  if (!ts || !ts.register) return; // the shared script is missing (offline first visit, blocked): the app works without it
  ts.register({
    app: APP, title: 'Pet Care', schemaVersion: 1,
    // Pets, records, weights and food, plus every referenced photo as a Blob (synced as separate, content-hashed files).
    // UI settings (notifications, filter) stay on the device.
    exportData: async () => {
      const photos = {};
      const need = new Set(C.photoIdsOf(data));
      for (const p of await DB.all()) if (need.has(p.id)) photos[p.id] = p.blob;
      return { ...JSON.parse(JSON.stringify(data)), photos };
    },
    importData: async d => {
      const next = d ? C.normData(d) : C.emptyData();
      const put = d && d.photos ? Object.entries(d.photos).filter(([, b]) => b instanceof Blob).map(([id, blob]) => ({ id, blob })) : [];
      await DB.write({ replace: true, put });
      data = next;
      persist();
      resetPhotoCache();
      clearTimeout(toastTimer); $('#toast').hidden = true;
      for (const id of ['pet-dlg', 'rec-dlg', 'done-dlg', 'item-dlg', 'wt-dlg', 'food-dlg', 'import-dlg', 'photo-dlg']) { const dl = $('#' + id); if (dl.open) dl.close(); }
      if (viewPetId && !petById(viewPetId)) $('#petview-dlg').close();
      render();
    },
    isEmpty: d => !d || !['pets', 'records', 'weights', 'food'].some(k => (d[k] || []).length),
    summarize: d => [C.plural((d.pets || []).length, 'pet'), C.plural((d.records || []).length, 'record'), C.plural(Object.keys(d.photos || {}).length, 'photo')].join(' · '),
  });
}

paintThemeBtn();
routeHash();
render();
registerSync();
maybeNotify();
storageInfo();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
