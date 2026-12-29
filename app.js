const $ = id => document.getElementById(id);
const KEY = 'weighin-v1';
let data = { readings: [], goal: null, url: '', key: '' }, canSave = true;
try { const s = localStorage.getItem(KEY); if (s) data = Object.assign(data, JSON.parse(s)); }
catch (e) { canSave = false; }

const local = new Date();
const today = new Date(local - local.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const nice = s => new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function say(t) { $('msg').textContent = t; $('msg').hidden = false; clearTimeout(say.t); say.t = setTimeout(() => $('msg').hidden = true, 4000); }
function save() {
  if (!canSave) return say('Saved data could not be read, so nothing will be overwritten.');
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { say('Could not save on this device.'); }
}

async function ping(test) {
  if (!data.url) return;
  const last = data.readings.length ? data.readings[data.readings.length - 1].date : today;
  try {
    const res = await fetch(data.url, { method: 'POST', body: JSON.stringify({ key: data.key, last, test }) });
    const text = await res.text();
    if (text !== 'ok') throw 0;
    if (test) say('Test sent. Check your email.');
  } catch (e) { say('Reminder date was not updated. Check the address, secret and signal.'); }
}

function render() {
  const r = data.readings, last = r[r.length - 1], prev = r[r.length - 2];
  $('now').textContent = last ? fmt(last.w) : 'No readings yet';
  $('move').textContent = !last ? 'Add your first weigh-in below.' :
    nice(last.date) + (prev ? '. ' + change(last.w - prev.w) + ' since ' + nice(prev.date) : '. Your first reading.');

  const g = data.goal, box = $('status');
  const a = g && r.length ? assess(r, g) : null;
  box.className = a ? a.rag : '';
  if (!a) box.innerHTML = g ? 'Add a weigh-in dated on or after ' + nice(g.start) + ' to track your goal.' : 'No goal yet. Open Goal below to set one.';
  else {
    const word = { g: 'Green: on track', a: 'Amber: slightly behind', r: 'Red: behind plan' }[a.rag];
    const gap = Math.round(Math.abs(a.behind));
    box.innerHTML = `<b>${word}</b><br>${a.lost >= 0 ? 'Lost ' + fmt(Math.round(a.lost)) : 'Gained ' + fmt(Math.round(-a.lost))} of ${fmt(g.loss)}.
      ${gap ? fmt(gap) + (a.behind > 0 ? ' behind' : ' ahead of') + ' plan.' : 'Exactly on plan.'}
      <div class="soft">Target ${fmt(a.target)} by ${nice(a.end)}. Judged at your ${nice(a.date)} reading.</div>`;
  }

  $('hist').innerHTML = r.map((x, i) =>
    `<tr><td>${nice(x.date)}</td><td>${fmt(x.w)}</td><td>${i ? change(x.w - r[i - 1].w) : ''}</td>
     <td><button data-d="${x.date}" aria-label="Delete ${nice(x.date)}">✕</button></td></tr>`).reverse().join('');
  chart();
}
const change = d => d === 0 ? 'No change' : (d < 0 ? 'Down ' : 'Up ') + fmt(d);

function chart() {
  const r = data.readings, g = data.goal;
  if (!r.length) { $('chart').innerHTML = '<p class="soft">Your chart appears after the first weigh-in.</p>'; return; }
  const goalPts = [];
  if (g) {
    const base = baseline(r, g).w, a = day(g.start), b = day(addMonths(g.start, g.months));
    for (let d = a; d < b; d += 7) goalPts.push([d, plan(g, iso(d))]);
    goalPts.push([b, plan(g, iso(b))]);
    goalPts.forEach(p => p[1] = { y: base - p[1].loss, t: base - p[1].loss + p[1].tol });
  }
  const xs = r.map(x => day(x.date)).concat(goalPts.map(p => p[0]));
  const ys = r.map(x => x.w).concat(goalPts.flatMap(p => [p[1].y, p[1].t]));
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - 32, y1 = Math.max(...ys) + 32;
  if (x0 === x1) x1 = x0 + 7;
  const X = d => 62 + (d - x0) / (x1 - x0) * 286, Y = w => 10 + (y1 - w) / (y1 - y0) * 200;
  const path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  let s = '<svg viewBox="0 0 360 236" role="img" aria-label="Weight over time, with goal line">';
  for (let i = 0; i <= 4; i++) {
    const w = y0 + (y1 - y0) * i / 4, st = Math.floor(w / 448), lb = Math.round((w % 448) / 32);
    s += `<line x1="62" x2="348" y1="${Y(w)}" y2="${Y(w)}" stroke="var(--line)"/><text x="2" y="${Y(w) + 4}">${lb === 14 ? st + 1 : st}st ${lb === 14 ? 0 : lb}lb</text>`;
  }
  if (goalPts.length) {
    const top = goalPts.map(p => [p[0], p[1].t]), mid = goalPts.map(p => [p[0], p[1].y]);
    s += `<path d="${path(top.concat(mid.slice().reverse()))}Z" fill="var(--a)" opacity=".25"/><path d="${path(mid)}" fill="none" stroke="var(--g)" stroke-width="2" stroke-dasharray="5 4"/>`;
  }
  s += `<path d="${path(r.map(x => [day(x.date), x.w]))}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`;
  r.forEach(x => s += `<circle cx="${X(day(x.date))}" cy="${Y(x.w)}" r="3.5" fill="var(--accent)"/>`);
  s += `<text x="62" y="230">${nice(iso(x0))}</text><text x="348" y="230" text-anchor="end">${nice(iso(x1))}</text></svg>`;
  $('chart').innerHTML = s + (g ? '<div class="soft">Solid line: you. Dashed: plan. Shaded: amber zone.</div>' : '');
}

for (let i = 0; i < 14; i++) $('lb').add(new Option(i, i));
for (let i = 0; i < 32; i++) $('oz').add(new Option(i / 2, i / 2));
$('date').value = $('gs').value = today;
$('date').max = today;
$('url').value = data.url; $('key').value = data.key;
if (data.goal) {
  $('gst').value = Math.floor(data.goal.loss / 448); $('glb').value = (data.goal.loss % 448) / 32;
  $('gm').value = data.goal.months; $('gs').value = data.goal.start; $('basis').value = data.goal.basis;
}

$('add').onclick = () => {
  const date = $('date').value, st = Number($('st').value);
  if (!date || date > today) return say('Choose today or an earlier date.');
  if (!Number.isInteger(st) || st < 3 || st > 50) return say('Enter stone as a whole number from 3 to 50.');
  const w = units(st, +$('lb').value, +$('oz').value);
  if (data.readings.some(x => x.date === date) && !confirm('Replace the reading for ' + nice(date) + '?')) return;
  data.readings = data.readings.filter(x => x.date !== date).concat({ date, w }).sort((a, b) => a.date.localeCompare(b.date));
  save(); render(); say('Weigh-in saved.'); ping(false);
};
$('hist').onclick = e => {
  const d = e.target.dataset.d;
  if (!d || !confirm('Delete the reading for ' + nice(d) + '?')) return;
  data.readings = data.readings.filter(x => x.date !== d); save(); render(); ping(false);
};
$('setGoal').onclick = () => {
  const loss = units(+$('gst').value, +$('glb').value, 0), months = +$('gm').value, start = $('gs').value;
  if (loss <= 0 || !Number.isInteger(months) || months < 1 || !start) return say('Enter an amount, whole months and a start date.');
  data.goal = { loss, months, start, basis: $('basis').value }; save(); render(); say('Goal saved.');
};
$('saveRem').onclick = () => { data.url = $('url').value.trim(); data.key = $('key').value.trim(); save(); ping(true); };

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
$('exp').onclick = () => download('weighin-backup-' + today + '.json', JSON.stringify({ readings: data.readings, goal: data.goal }), 'application/json');
$('csv').onclick = () => download('weighin-' + today + '.csv', 'date,stone,pounds,ounces\n' +
  data.readings.map(x => [x.date, Math.floor(x.w / 448), Math.floor(x.w % 448 / 32), (x.w % 32) / 2].join()).join('\n'), 'text/csv');
$('imp').onchange = async e => {
  try {
    const b = JSON.parse(await e.target.files[0].text());
    if (!b.readings.every(x => /^\d{4}-\d\d-\d\d$/.test(x.date) && Number.isInteger(x.w))) throw 0;
    if (!confirm('Replace everything on this device with this backup?')) return;
    data.readings = b.readings.sort((a, c) => a.date.localeCompare(c.date)); data.goal = b.goal;
    canSave = true; save(); location.reload();
  } catch (err) { say('That file is not a Weigh-in backup.'); }
  e.target.value = '';
};

render();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
