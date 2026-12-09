// Pet Care config for the Tuna Sync data-safety e2e: node run.mjs ./cfg-pet-care.mjs (Node 22, Chrome installed).
const w = 'await new Promise(r=>setTimeout(r,250));';
const W = (ms) => `await new Promise(r=>setTimeout(r,${ms}));`;
const setv = (id, v) => `{const e=document.getElementById('${id}'); e.value=${v}; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));}`;
const yes = `${w} if (document.getElementById('confirm-dlg').open) document.getElementById('cf-yes').click(); ${W(600)}`;
const closeAll = `document.querySelectorAll('dialog[open]').forEach(d=>d.close()); ${w}`;
const prelude = `
const img = (seed, w = 1200, h = 1600, q = 0.85, type = 'image/jpeg') => new Promise(r => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'hsl(' + (seed * 47 % 360) + ',40%,85%)'); gr.addColorStop(1, 'hsl(' + (seed * 91 % 360) + ',30%,60%)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  let s = seed * 9301 + 49297; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  g.fillStyle = '#222'; g.font = '28px monospace'; for (let y = 60; y < h; y += 44) g.fillText('Line ' + y + ' ' + rnd().toString(36).slice(2, 14), 40, y);
  for (let i = 0; i < 6000; i++) { g.fillStyle = 'rgba(0,0,0,' + rnd() * 0.08 + ')'; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
  c.toBlob(b => r(new File([b], 'p' + seed + (type === 'image/png' ? '.png' : '.jpg'), { type })), type, q); });
const files = (...fs) => { const dt = new DataTransfer(); fs.forEach(f => dt.items.add(f)); return dt.files; };
const openPet = async (name) => { ${closeAll} location.hash = 'pets'; ${w} const b = [...document.querySelectorAll('[data-pet]')].find(x => x.textContent.includes(name)); b.click(); ${w} };
const openRec = async (pet, name) => { await openPet(pet); const b = [...document.querySelectorAll('#pv-body [data-rec]')].find(x => x.textContent.includes(name)); b.click(); ${w} };
`;
const addPet = (name, photo) => `${closeAll} location.hash='pets'; ${w} document.getElementById('fab').click(); ${w} ${setv('pe-name', `'${name}'`)}
  ${photo ? `{const i=document.getElementById('pe-photo'); i.files = files(await img(${name.length}, 2400, 1800)); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(1500)}}` : ''}
  document.getElementById('pe-save').click(); ${W(600)} ${closeAll}`;
export default {
  app: 'pet-care', port: 8161, idb: 'pet-care', dataKeys: ['pet-care-data'], prelude,
  // Fast on purpose: the conflict test needs the marker saved well inside the 3 s upload debounce.
  addMarker: (m) => `document.querySelectorAll('dialog[open]').forEach(d=>d.close()); document.querySelector('.tabbar [data-tab="pets"]').click(); document.getElementById('fab').click();
    ${setv('pe-name', `'${m}'`)} document.getElementById('pe-save').click(); ${W(150)} document.querySelectorAll('dialog[open]').forEach(d=>d.close());`,
  rendered: (m) => `(location.hash='pets', new Promise(r=>setTimeout(()=>r(document.getElementById('pets-body').innerText.includes('${m}')),300)))`,
  renderedMarker: 'Bolinha',
  actions: [
    ['add pet with a photo', addPet('Bolinha', true)],
    ['edit pet text', `await openPet('Bolinha'); document.getElementById('pv-edit').click(); ${w} ${setv('pe-chip', "'941000024681357'")} ${setv('pe-vetphone', "'+351 210 000 000'")} document.getElementById('pe-save').click(); ${W(500)}`],
    ['add vaccine from preset with a photo', `await openPet('Bolinha'); document.getElementById('pv-add-rec').click(); ${w} ${setv('re-preset', "'0'")} ${setv('re-date', "'2025-12-01'")}
      {const i=document.getElementById('re-photo-in'); i.files = files(await img(41)); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(1500)}}
      document.getElementById('re-save').click(); ${W(500)}`],
    ['add vet visit with two photos', `await openPet('Bolinha'); document.getElementById('pv-add-rec').click(); ${w} document.querySelector('#re-type [data-type="visit"]').click(); ${setv('re-name', "'Limping'")} ${setv('re-cost', "'45,50'")}
      {const i=document.getElementById('re-photo-in'); i.files = files(await img(51), await img(52)); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(2500)}}
      document.getElementById('re-save').click(); ${W(500)}`],
    ['remove a photo from a record', `await openRec('Bolinha', 'Limping'); document.querySelector('#re-photos [data-rm]').click(); ${w} document.getElementById('re-save').click(); ${W(500)}`],
    ['mark done (logs record, next due)', `${closeAll} location.hash='due'; ${w} document.querySelector('[data-done^="vaccine:"]').click(); ${w} document.getElementById('dn-save').click(); ${W(500)}`],
    ['add deworming', `await openPet('Bolinha'); document.getElementById('pv-add-rec').click(); ${w} document.querySelector('#re-type [data-type="deworm"]').click(); ${setv('re-preset', "'0'")} ${setv('re-date', "'2026-09-20'")} document.getElementById('re-save').click(); ${W(500)}`],
    ['snooze', `${closeAll} location.hash='due'; ${w} document.querySelector('[data-item^="deworm:"]').click(); ${w} document.querySelector('#it-body [data-snooze="7"]').click(); ${W(500)}`],
    ['add medication', `await openPet('Bolinha'); document.getElementById('pv-add-rec').click(); ${w} document.querySelector('#re-type [data-type="med"]').click(); ${setv('re-name', "'Antibiotic'")} ${setv('re-dose', "'1 tablet'")} ${setv('re-end', "new Date(Date.now()+5*864e5).toISOString().slice(0,10)")} document.getElementById('re-save').click(); ${W(500)}`],
    ['log weight', `await openPet('Bolinha'); document.getElementById('pv-add-wt').click(); ${w} ${setv('wt-date', "'2026-11-01'")} ${setv('wt-kg', "'14,2'")} document.getElementById('wt-save').click(); ${W(500)}`],
    ['log second weight', `await openPet('Bolinha'); document.getElementById('pv-add-wt').click(); ${w} ${setv('wt-kg', "'14,6'")} document.getElementById('wt-save').click(); ${W(500)}`],
    ['edit weight', `await openPet('Bolinha'); document.querySelector('#pv-body [data-wt]').click(); ${w} ${setv('wt-kg', "'14,7'")} document.getElementById('wt-save').click(); ${W(500)}`],
    ['delete weight', `await openPet('Bolinha'); document.querySelector('#pv-body [data-wt]').click(); ${w} document.getElementById('wt-del').click(); ${W(500)}`],
    ['undo delete weight', `document.getElementById('toast-btn').click(); ${W(500)}`],
    ['add food', `${closeAll} location.hash='food'; ${w} document.getElementById('fab').click(); ${w} ${setv('fd-name', "'Dry food'")} ${setv('fd-bag', "'12'")} document.querySelector('#fd-feeds [data-feed]').value='300'; document.getElementById('fd-save').click(); ${W(500)}`],
    ['edit food', `${closeAll} location.hash='food'; ${w} document.querySelector('[data-food-edit]').click(); ${w} ${setv('fd-lead', "'7'")} document.getElementById('fd-save').click(); ${W(500)}`],
    ['opened a new bag', `${closeAll} location.hash='food'; ${w} document.querySelector('[data-newbag]').click(); ${W(500)}`],
    ['add second pet', addPet('Mia', false)],
    ['delete record', `await openRec('Bolinha', 'Antibiotic'); document.getElementById('re-del').click(); ${W(600)}`],
    ['undo delete record', `document.getElementById('toast-btn').click(); ${W(500)}`],
    ['delete pet', `await openPet('Mia'); document.getElementById('pv-edit').click(); ${w} document.getElementById('pe-del').click(); ${yes}`],
    ['undo delete pet', `document.getElementById('toast-btn').click(); ${W(500)}`],
    ['import backup JSON (merge)', `${closeAll} location.hash='more'; ${w}
      const ph = await new Promise(r => { const fr = new FileReader(); img(7, 300, 300).then(f => { fr.onload = () => r(fr.result); fr.readAsDataURL(f); }); });
      const j = JSON.stringify({ app: 'pet-care', version: 1, pets: [{ id: 'imp-1', name: 'ImportedPet', species: 'rabbit', photo: 'imp-ph' }], records: [], weights: [], food: [], photos: { 'imp-ph': ph } });
      const i=document.getElementById('import-file'); i.files = files(new File([j], 'b.json', { type: 'application/json' })); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(600)} document.getElementById('im-go').click(); ${W(1000)}`],
  ],
  extra: [
    { name: 'photo compression: big photo → ≤1600 px JPEG, smaller; small JPEG kept byte-identical', fn: async ({ A, run, assert }) => {
      const r = await run(A, `const { compress } = await import('/pet-care/img.js');
        const big = await img(3, 4000, 3000, 0.95); const a = await compress(big, 1600, 0.82); const bmp = await createImageBitmap(a.blob);
        const png = await img(4, 3000, 2000, 1, 'image/png'); const b = await compress(png, 900);
        const small = await img(5, 600, 400, 0.6); const c = await compress(small, 1600);
        const sb = new Uint8Array(await small.arrayBuffer()), cb = new Uint8Array(await c.blob.arrayBuffer());
        return { a: [a.w, a.h, bmp.width, bmp.height, a.blob.type, a.blob.size < big.size], b: [b.w, b.h, b.blob.type], c: [c.w, c.h, cb.length === sb.length && cb.every((x, i) => x === sb[i])] };`);
      assert.deepEqual(r.a, [1600, 1200, 1600, 1200, 'image/jpeg', true]);
      assert.deepEqual(r.b, [900, 600, 'image/jpeg']);
      assert.deepEqual(r.c, [600, 400, true]);
    } },
    { name: 'backup JSON round trip (export → import replace) keeps everything, photos byte for byte', fn: async ({ A, run, assert, sleep }) => {
      const s1 = await A.snap();
      await run(A, `const json = await (await import('/pet-care/app.js')).buildBackup(); ${closeAll} location.hash='more'; ${w}
        const i=document.getElementById('import-file'); i.files = files(new File([json], 'b.json', { type: 'application/json' })); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(500)}
        document.querySelector('#im-mode [data-mode="replace"]').click(); document.getElementById('im-go').click(); ${yes} ${W(800)}`);
      await sleep(300);
      assert.deepEqual(await A.snap(), s1);
    } },
    { name: 'reload keeps state (data + photos)', fn: async ({ A, assert }) => {
      const s1 = await A.snap(); await A.reload(); assert.deepEqual(await A.snap(), s1);
      assert.equal(await A.eval(`(location.hash='pets', new Promise(r=>setTimeout(()=>r(!!document.querySelector('#pets-body img[data-photo]')?.src),600)))`), true, 'pet photo shown after reload');
    } },
  ],
  seed: `const DB = await import('/pet-care/db.js');
    const d = { pets: [], records: [], weights: [], food: [] }; const put = [];
    for (let i = 0; i < 6; i++) { const pid = 'seed-p' + i; const ph = pid + '-photo'; put.push({ id: ph, blob: await img(200 + i, 900, 900, 0.82) });
      d.pets.push({ id: pid, name: 'Seed pet ' + i, species: i % 2 ? 'cat' : 'dog', photo: ph });
      for (let k = 0; k < 8; k++) { const rid = pid + '-r' + k; const photos = k < 3 ? [rid + '-a'] : []; for (const x of photos) put.push({ id: x, blob: await img(300 + i * 10 + k, 1200, 1600, 0.82) });
        d.records.push({ id: rid, petId: pid, type: k % 2 ? 'visit' : 'vaccine', name: 'Record ' + k, date: '2026-0' + (1 + k) + '-10', nextDue: k % 2 ? '' : '2027-0' + (1 + k) + '-10', photos, createdAt: k }); }
      for (let k = 0; k < 10; k++) d.weights.push({ id: pid + '-w' + k, petId: pid, date: '2026-0' + (1 + (k % 9)) + '-0' + (1 + (k % 8)), kg: 10 + k / 10 }); }
    await DB.write({ put }); localStorage.setItem('pet-care-data', JSON.stringify(d)); window.__seedBytes = 0;`,
  editText: `await openPet('Seed pet 3'); document.getElementById('pv-edit').click(); ${w} ${setv('pe-notes', "'loves the beach'")} document.getElementById('pe-save').click(); ${W(500)}`,
  addPhoto: `await openRec('Seed pet 4', 'Record 5'); {const i=document.getElementById('re-photo-in'); i.files = files(await img(999)); i.dispatchEvent(new Event('change',{bubbles:true})); ${W(1500)}} document.getElementById('re-save').click(); ${W(500)}`,
};
